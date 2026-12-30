import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  FlaskConical,
  Heart,
  Loader2,
  Pencil,
  Scale,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useNavigate } from 'react-router';
import type { CosmeticBagItem, UserProfile } from '../../types';
import type { MatchProduct } from '../../services/match/types';
import type { WishlistEntry } from '../../services/match/wishlistStore';
import { evaluateShelfCompatibility } from '../../services/shelfCompatibility';
import {
  brandSlugForProduct,
  canonicalBrandOf,
  isNotableActive,
  primaryBrandCategory,
} from '../../services/match/brandCatalog';
import { matchProductType, phaseToTimeOfDay, toBagItem } from '../../services/match/routineBuilder';
import { analyzeProductLocally } from '../../services/localAnalysisService';
import { getRuIngredientDisplayName } from '../../services/ruIngredientNames';
import { getCategoryTypeLabel } from '../../utils/translationUtils';
import { ProductImage } from './ProductImage';
import { ProductDetailSheet } from './ProductDetailSheet';
import { EmptyState, MetricPill, SemanticBadge, SurfaceCard } from '../common';
import type { GoalResult } from '../../services/match/goalEngine';

type WishlistFilter = 'all' | 'compatible' | 'fragranceFree';
type WishlistSort = 'rank' | 'score' | 'date' | 'compatible';

interface SteamWishlistViewProps {
  entries: WishlistEntry[];
  cosmeticBag: CosmeticBagItem[];
  profile: UserProfile;
  lang: 'ru' | 'en';
  t: (key: string, params?: Record<string, unknown>) => string;
  onAddToBag: (item: CosmeticBagItem) => void;
  onRemove: (productId: string) => void;
  onSetNote: (productId: string, note: string) => void;
  onMoveItem: (productId: string, direction: 'up' | 'down') => void;
  onOpenAnalysis: (
    analysis: import('../../types').AnalysisResult,
    brand?: { name: string; slug: string },
    catalogProductId?: string,
  ) => void;
  onToast: (msg: string, type: 'success' | 'info' | 'warning' | 'error') => void;
}

function formatAddedDate(iso: string, lang: 'ru' | 'en'): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString(lang === 'en' ? 'en-US' : 'ru-RU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function inciVerdict(
  score: number | undefined,
  t: (key: string) => string,
): { label: string; tone: 'good' | 'warning' | 'danger' | 'neutral' } {
  if (typeof score !== 'number' || score <= 0) return { label: '', tone: 'neutral' };
  if (score >= 82) return { label: String(t('shelf.wishlistVerdictGreat')), tone: 'good' };
  if (score >= 65) return { label: String(t('shelf.wishlistVerdictGood')), tone: 'warning' };
  return { label: String(t('shelf.wishlistVerdictMixed')), tone: 'danger' };
}

function toGoalResult(product: MatchProduct): GoalResult {
  return {
    product,
    percent: product.q ?? 80,
    matched: [],
    matchedConcerns: [],
    matchedMarkers: 0,
    matchedTraits: [],
    totalSignals: 0,
    score: product.q ?? 80,
  };
}

export function SteamWishlistView({
  entries,
  cosmeticBag,
  profile,
  lang,
  t,
  onAddToBag,
  onRemove,
  onSetNote,
  onMoveItem,
  onOpenAnalysis,
  onToast,
}: SteamWishlistViewProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<WishlistFilter>('all');
  const [sortBy, setSortBy] = useState<WishlistSort>('rank');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [previewProduct, setPreviewProduct] = useState<MatchProduct | null>(null);

  const enriched = useMemo(() => {
    return entries.map((entry, rankIdx) => {
      const product = entry.snapshot;
      const inci = product.face?.rawInci?.length ? product.face.rawInci : product.ci;
      const brandName = canonicalBrandOf(product);
      const compat = evaluateShelfCompatibility(inci, cosmeticBag, undefined, {
        catalogProductId: product.i,
        name: product.n,
        brand: brandName,
      });
      const isFragranceFree =
        !(product.tr ?? []).includes('fragrance') && !(product.tr ?? []).includes('essential_oil');
      return {
        entry,
        product,
        rank: rankIdx + 1,
        compat,
        isFragranceFree,
        brandName,
        brandSlug: brandSlugForProduct(product),
        category: primaryBrandCategory(product),
      };
    });
  }, [entries, cosmeticBag]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = enriched.filter((row) => {
      if (filter === 'compatible' && row.compat.status === 'conflict') return false;
      if (filter === 'fragranceFree' && !row.isFragranceFree) return false;
      if (!q) return true;
      return (
        row.product.n.toLowerCase().includes(q) ||
        row.brandName.toLowerCase().includes(q) ||
        (row.entry.note ?? '').toLowerCase().includes(q) ||
        (row.product.ci ?? []).some((i) => i.toLowerCase().includes(q))
      );
    });

    const sorted = [...list];
    if (sortBy === 'score') {
      sorted.sort((a, b) => (b.product.q ?? 0) - (a.product.q ?? 0));
    } else if (sortBy === 'date') {
      sorted.sort(
        (a, b) => new Date(b.entry.addedAt).getTime() - new Date(a.entry.addedAt).getTime(),
      );
    } else if (sortBy === 'compatible') {
      const rankCompat = (st: string) =>
        st === 'compatible'
          ? 0
          : st === 'empty' || st === 'empty_shelf'
            ? 1
            : st === 'duplicate'
              ? 2
              : 3;
      sorted.sort(
        (a, b) =>
          rankCompat(a.compat.status) - rankCompat(b.compat.status) ||
          (b.product.q ?? 0) - (a.product.q ?? 0),
      );
    }
    return sorted;
  }, [enriched, query, filter, sortBy]);

  const handleAnalyze = async (product: MatchProduct, brandName: string, brandSlug: string) => {
    const rawInci = (product.face?.rawInci?.length ? product.face.rawInci : product.ci).join(', ');
    if (!rawInci) return;
    setAnalyzingId(product.i);
    try {
      const mappedType = matchProductType(product);
      const displayName = product.n.toLowerCase().includes(brandName.toLowerCase())
        ? product.n
        : `${brandName} — ${product.n}`;
      const result = await analyzeProductLocally(
        rawInci,
        mappedType,
        getCategoryTypeLabel(t, mappedType),
        profile,
        displayName,
      );
      onOpenAnalysis(
        result,
        brandSlug ? { name: brandName, slug: brandSlug } : undefined,
        product.i,
      );
    } catch {
      onToast(String(t('common.error')), 'error');
    } finally {
      setAnalyzingId(null);
    }
  };

  if (entries.length === 0) {
    return (
      <div
        className="scroll-stable min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 pb-28 lg:pb-10"
        data-testid="shelf-wishlist-tab"
      >
        <EmptyState
          icon={Heart}
          title={String(t('shelf.wishlistEmpty'))}
          description={String(t('shelf.wishlistEmptyDesc'))}
          actionLabel={String(t('shelf.goToMatch'))}
          onAction={() => navigate('/match')}
        />
      </div>
    );
  }

  return (
    <div
      className="scroll-stable min-h-0 flex-1 space-y-3.5 overflow-y-auto px-4 py-4 pb-28 lg:pb-10"
      data-testid="shelf-wishlist-tab"
    >
      {/* Steam-style control bar: search + filter pills + sort selector */}
      <SurfaceCard className="space-y-2.5 p-3 sm:p-3.5" data-testid="wishlist-toolbar">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              size={15}
              className="text-text-tertiary pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={String(t('shelf.wishlistSearchPlaceholder'))}
              aria-label={String(t('shelf.wishlistSearchPlaceholder'))}
              className="bg-surface-subtle border-border-light text-text-primary placeholder:text-text-tertiary focus:border-primary w-full rounded-xl border py-2 pr-8 pl-9 font-sans text-[13px] outline-none placeholder:text-[12px] sm:placeholder:text-[13px]"
            />
            {query && (
              <button
                type="button"
                data-no-press
                onClick={() => setQuery('')}
                aria-label={String(t('common.close'))}
                className="text-text-tertiary absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as WishlistSort)}
            aria-label={String(t('brand.sortLabel'))}
            className="border-border-light bg-surface-subtle text-text-primary focus:border-primary rounded-xl border px-3 py-2 font-sans text-[12px] font-semibold outline-none"
          >
            <option value="rank">{t('shelf.wishlistSortRank')}</option>
            <option value="score">{t('shelf.wishlistSortScore')}</option>
            <option value="date">{t('shelf.wishlistSortDate')}</option>
            <option value="compatible">{t('shelf.wishlistSortCompat')}</option>
          </select>
        </div>

        <div className="chip-row">
          {(
            [
              { id: 'all', label: t('shelf.wishlistFilterAll') },
              { id: 'compatible', label: t('shelf.wishlistFilterCompat') },
              { id: 'fragranceFree', label: t('shelf.wishlistFilterFragranceFree') },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={clsx(
                'rounded-full border px-3 py-1 font-sans text-[11px] font-semibold',
                filter === f.id
                  ? 'border-primary bg-primary text-text-on-primary'
                  : 'border-border-light bg-surface text-text-secondary hover:text-text-primary',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </SurfaceCard>

      {filtered.length === 0 ? (
        <SurfaceCard className="py-10 text-center">
          <p className="text-text-secondary font-sans text-[13px]">
            {t('shelf.wishlistNoMatches')}
          </p>
        </SurfaceCard>
      ) : (
        <div className="space-y-3">
          {filtered.map((row) => {
            const {
              entry,
              product,
              rank,
              compat,
              isFragranceFree,
              brandName,
              brandSlug,
              category,
            } = row;
            const verdict = inciVerdict(product.q, t);
            const addedStr = formatAddedDate(entry.addedAt, lang);
            const notableActives = (product.ci ?? [])
              .filter((ing) => isNotableActive(ing))
              .slice(0, 3);
            const isBusy = analyzingId === product.i;
            const isEditingNote = editingNoteId === product.i;
            const canReorder =
              sortBy === 'rank' && !query && filter === 'all' && entries.length > 1;

            return (
              <SurfaceCard
                key={product.i}
                data-testid="shelf-wishlist-row"
                className="overflow-hidden p-3.5 sm:p-4"
              >
                <div className="flex gap-3.5 sm:gap-4">
                  {/* Large studio product tile (Golden Apple / Steam cover) */}
                  <button
                    type="button"
                    onClick={() => setPreviewProduct(product)}
                    aria-label={product.n}
                    className="border-border-light relative h-28 w-24 shrink-0 overflow-hidden rounded-2xl border bg-white sm:h-32 sm:w-28"
                  >
                    <ProductImage
                      src={product.img}
                      alt={product.n}
                      brand={brandName}
                      photoCount={product.imgs?.length}
                    />
                  </button>

                  {/* Right metadata block */}
                  <div className="flex min-w-0 flex-1 flex-col">
                    {/* Top meta row: Rank + Brand + Added Date */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="metric-value bg-surface-subtle border-border-light text-text-secondary inline-flex items-center rounded-md border px-1.5 py-0.5 font-sans text-[10px] font-bold">
                          #{rank}
                        </span>
                        {canReorder && (
                          <span className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={rank === 1}
                              onClick={() => onMoveItem(product.i, 'up')}
                              aria-label={String(t('shelf.wishlistMoveUp'))}
                              className="text-text-tertiary hover:text-text-primary flex h-6 w-6 items-center justify-center rounded-md disabled:opacity-30"
                            >
                              <ArrowUp size={12} />
                            </button>
                            <button
                              type="button"
                              disabled={rank === entries.length}
                              onClick={() => onMoveItem(product.i, 'down')}
                              aria-label={String(t('shelf.wishlistMoveDown'))}
                              className="text-text-tertiary hover:text-text-primary flex h-6 w-6 items-center justify-center rounded-md disabled:opacity-30"
                            >
                              <ArrowDown size={12} />
                            </button>
                          </span>
                        )}
                        {brandSlug && (
                          <button
                            type="button"
                            onClick={() => navigate(`/brand/${brandSlug}`)}
                            className="text-primary truncate font-sans text-[11px] font-bold tracking-wide uppercase hover:underline"
                          >
                            {brandName}
                          </button>
                        )}
                      </div>
                      {addedStr && (
                        <span className="text-text-tertiary font-sans text-[11px]">
                          {t('shelf.wishlistAddedOn', { date: addedStr })}
                        </span>
                      )}
                    </div>

                    {/* Product title */}
                    <button
                      type="button"
                      onClick={() => setPreviewProduct(product)}
                      className="heading-ui text-text-primary hover:text-primary mt-1 text-left text-[15px] leading-snug sm:text-[16px]"
                    >
                      {product.n}
                    </button>

                    {/* Steam-reviews-style INCI verdict + Shelf compatibility */}
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {typeof product.q === 'number' && product.q > 0 && (
                        <MetricPill
                          label="INCI"
                          value={`${product.q}/100${verdict.label ? ` · ${verdict.label}` : ''}`}
                          tone={verdict.tone}
                        />
                      )}
                      {compat.status === 'duplicate' && (
                        <SemanticBadge tone="neutral">
                          <Check size={11} />
                          {t('shelf.alreadyOnShelf')}
                        </SemanticBadge>
                      )}
                      {compat.status === 'conflict' && (
                        <SemanticBadge tone="warning">
                          <AlertTriangle size={11} />
                          {t('shelf.compatWithShelfWarn')}
                        </SemanticBadge>
                      )}
                      {compat.status === 'compatible' && (
                        <SemanticBadge tone="good">
                          <ShieldCheck size={11} />
                          {t('shelf.compatWithShelfOk')}
                        </SemanticBadge>
                      )}
                    </div>

                    {compat.status === 'conflict' && compat.conflicts[0] && (
                      <p
                        data-testid="wishlist-conflict-reason"
                        className="text-status-warning mt-1.5 font-sans text-[12px] leading-snug"
                      >
                        {`${compat.conflicts[0].shelfItemName}: ${
                          lang === 'en'
                            ? compat.conflicts[0].adviceEn
                            : compat.conflicts[0].adviceRu
                        }`}
                      </p>
                    )}

                    {/* Steam-style TAGS: category + notable actives + fragrance-free + SPF */}
                    <div className="chip-row mt-2">
                      <SemanticBadge tone="neutral">
                        {t(`brand.categories.${category}`)}
                      </SemanticBadge>
                      {product.spf != null && (
                        <SemanticBadge tone="warning">SPF {product.spf}</SemanticBadge>
                      )}
                      {isFragranceFree && (
                        <SemanticBadge tone="good">{t('brand.fragranceFree')}</SemanticBadge>
                      )}
                      {notableActives.map((act) => (
                        <SemanticBadge key={act} tone="neutral">
                          {lang === 'ru' ? (getRuIngredientDisplayName(act) ?? act) : act}
                        </SemanticBadge>
                      ))}
                    </div>

                    {/* Personal Note (inline editable) */}
                    {isEditingNote ? (
                      <div className="mt-2.5 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          placeholder={String(t('shelf.wishlistNotePlaceholder'))}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              onSetNote(product.i, noteDraft);
                              setEditingNoteId(null);
                            } else if (e.key === 'Escape') {
                              setEditingNoteId(null);
                            }
                          }}
                          className="bg-surface-subtle border-primary text-text-primary flex-1 rounded-lg border px-2.5 py-1.5 font-sans text-[12px] outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onSetNote(product.i, noteDraft);
                            setEditingNoteId(null);
                          }}
                          className="bg-primary text-text-on-primary rounded-lg px-2.5 py-1.5 font-sans text-[11px] font-semibold"
                        >
                          {t('shelf.wishlistSaveNote')}
                        </button>
                      </div>
                    ) : entry.note ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(product.i);
                          setNoteDraft(entry.note ?? '');
                        }}
                        className="bg-surface-subtle text-text-secondary hover:text-text-primary mt-2 inline-flex max-w-full items-center gap-1.5 self-start rounded-lg px-2.5 py-1 font-sans text-[11px]"
                      >
                        <Pencil size={10} className="shrink-0" />
                        <span className="truncate">{entry.note}</span>
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Clean 4-action footer bar */}
                <div className="border-border-light mt-3 flex flex-wrap items-center gap-2 border-t pt-3">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleAnalyze(product, brandName, brandSlug)}
                    className="border-border-light bg-surface-subtle text-text-primary hover:border-primary/40 flex h-9 items-center gap-1.5 rounded-xl border px-3 font-sans text-[12px] font-semibold"
                  >
                    {isBusy ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <FlaskConical size={13} className="text-primary" />
                    )}
                    <span>{t('shelf.wishlistAnalyze')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate('/compare', { state: { seedProduct: product } })}
                    className="border-border-light bg-surface-subtle text-text-secondary hover:text-text-primary flex h-9 items-center gap-1.5 rounded-xl border px-3 font-sans text-[12px] font-semibold"
                  >
                    <Scale size={13} />
                    <span>{t('shelf.wishlistCompare')}</span>
                  </button>

                  {!entry.note && !isEditingNote && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteId(product.i);
                        setNoteDraft('');
                      }}
                      className="border-border-light bg-surface text-text-tertiary hover:text-text-primary inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 font-sans text-[11px] font-medium"
                    >
                      <Pencil size={11} />
                      <span>{t('shelf.wishlistAddNote')}</span>
                    </button>
                  )}

                  <div className="flex w-full items-center gap-1.5 sm:ml-auto sm:w-auto">
                    <button
                      type="button"
                      data-testid={`wishlist-move-to-shelf-${product.i}`}
                      onClick={() => {
                        const type = matchProductType(product);
                        const tod = phaseToTimeOfDay(type === 'spf' ? ['am'] : ['am', 'pm']);
                        onAddToBag(toBagItem(product, type, tod));
                        onRemove(product.i);
                        onToast(
                          String(t('shelf.movedToShelfToast', { name: product.n })),
                          'success',
                        );
                      }}
                      className="bg-primary text-text-on-primary hover:bg-primary-dark flex h-9 min-w-[140px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 font-sans text-[12px] font-semibold sm:flex-initial"
                    >
                      <span>{t('shelf.boughtMoveToShelf')}</span>
                      <ArrowRight size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(product.i)}
                      aria-label={String(t('common.delete'))}
                      className="border-border-light bg-surface text-text-tertiary hover:text-status-danger flex h-9 w-9 items-center justify-center rounded-xl border"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </SurfaceCard>
            );
          })}
        </div>
      )}

      <ProductDetailSheet
        result={previewProduct ? toGoalResult(previewProduct) : null}
        inWishlist={previewProduct ? entries.some((e) => e.productId === previewProduct.i) : false}
        inBag={false}
        language={lang}
        onToggleWishlist={() => {
          if (previewProduct) {
            onRemove(previewProduct.i);
            setPreviewProduct(null);
          }
        }}
        onAddToBag={() => {
          if (!previewProduct) return;
          const type = matchProductType(previewProduct);
          const tod = phaseToTimeOfDay(type === 'spf' ? ['am'] : ['am', 'pm']);
          onAddToBag(toBagItem(previewProduct, type, tod));
          onRemove(previewProduct.i);
          onToast(String(t('shelf.movedToShelfToast', { name: previewProduct.n })), 'success');
          setPreviewProduct(null);
        }}
        onCopyProduct={() => {
          if (!previewProduct) return;
          navigator.clipboard?.writeText(`${canonicalBrandOf(previewProduct)} ${previewProduct.n}`);
          onToast(String(t('common.copied')), 'success');
        }}
        onClose={() => setPreviewProduct(null)}
        t={t}
      />
    </div>
  );
}
