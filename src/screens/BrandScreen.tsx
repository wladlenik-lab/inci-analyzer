import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  ExternalLink,
  FlaskConical,
  Heart,
  Layers,
  Loader2,
  Plus,
  Scale,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useNavigate, useParams } from 'react-router';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { loadProductDb, type MatchDb } from '../services/match/productDb';
import {
  buildBrandCatalog,
  extractBrandLines,
  findBrandBySlug,
  findSimilarBrands,
  isNotableActive,
  type BrandCategoryKey,
} from '../services/match/brandCatalog';
import { isFragranceFreeProduct } from '../services/match/productsCompile';
import { useWishlistStore } from '../services/match/wishlistStore';
import { analyzeProductLocally } from '../services/localAnalysisService';
import { matchProductType, phaseToTimeOfDay, toBagItem } from '../services/match/routineBuilder';
import { getCategoryTypeLabel } from '../utils/translationUtils';
import { ruCountForm } from '../utils/ruCount';
import { brandInitials } from '../components/match/brandInitials';
import { ProductImage } from '../components/match/ProductImage';
import { ProductDetailSheet } from '../components/match/ProductDetailSheet';
import {
  CountryBadge,
  CountryFlag,
  EmptyState,
  MetricPill,
  SectionHeader,
  SemanticBadge,
  SurfaceCard,
} from '../components/common';
import type { MatchProduct } from '../services/match/types';
import type { GoalResult } from '../services/match/goalEngine';
import { recordEngagement } from '../services/productEngagementService';

type BrandSort = 'score' | 'fragranceFree' | 'name';

const FOLLOWED_BRANDS_KEY = 'inci-followed-brands-v1';

function readFollowedBrands(): Set<string> {
  try {
    const raw = localStorage.getItem(FOLLOWED_BRANDS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveFollowedBrands(set: Set<string>): void {
  try {
    localStorage.setItem(FOLLOWED_BRANDS_KEY, JSON.stringify([...set]));
  } catch {
    // ignore storage quota
  }
}

function scoreTone(q: number): 'good' | 'warning' | 'danger' | 'neutral' {
  if (q >= 65) return 'good';
  if (q >= 45) return 'warning';
  if (q > 0) return 'danger';
  return 'neutral';
}

function sortBrandProducts(list: MatchProduct[], sortBy: BrandSort): MatchProduct[] {
  const out = [...list];
  if (sortBy === 'name') {
    out.sort((a, b) => a.n.localeCompare(b.n));
  } else if (sortBy === 'fragranceFree') {
    out.sort(
      (a, b) =>
        Number(isFragranceFreeProduct(b)) - Number(isFragranceFreeProduct(a)) ||
        (b.q ?? 0) - (a.q ?? 0),
    );
  } else {
    out.sort((a, b) => (b.q ?? 0) - (a.q ?? 0) || a.n.localeCompare(b.n));
  }
  return out;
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

export function BrandScreen() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { profile, setCurrentAnalysis, addToCosmeticBag, addToast } = useAppStore(
    useShallow((s) => ({
      profile: s.profile,
      setCurrentAnalysis: s.setCurrentAnalysis,
      addToCosmeticBag: s.addToCosmeticBag,
      addToast: s.addToast,
    })),
  );
  const { t } = useTranslation(profile.language);
  const lang = profile.language === 'en' ? 'en' : 'ru';

  const [db, setDb] = useState<MatchDb | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<'all' | BrandCategoryKey>('all');
  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [selectedActive, setSelectedActive] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<BrandSort>('score');
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [previewProduct, setPreviewProduct] = useState<MatchProduct | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [followedBrands, setFollowedBrands] = useState<Set<string>>(() => readFollowedBrands());

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const wishlistItems = useWishlistStore((s) => s.items);
  const addToWishlist = useWishlistStore((s) => s.addToWishlist);
  const removeFromWishlist = useWishlistStore((s) => s.removeFromWishlist);
  const wishlistIds = useMemo(() => new Set(wishlistItems.map((p) => p.i)), [wishlistItems]);

  useEffect(() => {
    let active = true;
    setActiveCategory('all');
    setActiveLineId(null);
    setSelectedActive(null);
    setSortBy('score');
    setPreviewProduct(null);
    setExpandedGroups({});
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
      scrollContainerRef.current.scrollTo?.({ top: 0, behavior: 'instant' });
    }
    if (typeof window !== 'undefined') {
      window.scrollTo?.(0, 0);
    }
    loadProductDb()
      .then((loaded) => {
        if (active) setDb(loaded);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const allBrands = useMemo(() => (db ? buildBrandCatalog(db.products) : []), [db]);
  const brand = useMemo(() => (db ? findBrandBySlug(db.products, slug) : null), [db, slug]);
  const brandLines = useMemo(() => (brand ? extractBrandLines(brand) : []), [brand]);
  const similarBrands = useMemo(
    () => (brand ? findSimilarBrands(allBrands, brand, 6) : []),
    [allBrands, brand],
  );

  // Spotify Top 5 Popular Hits (ranked by studio image availability + INCI score + demand)
  const topHits = useMemo(() => {
    if (!brand || brand.products.length < 4) return [];
    return [...brand.products]
      .sort(
        (a, b) =>
          (b.img ? 1 : 0) - (a.img ? 1 : 0) ||
          (b.q ?? 0) - (a.q ?? 0) ||
          (b.dem ?? b.pop ?? 0) - (a.dem ?? a.pop ?? 0),
      )
      .slice(0, 5);
  }, [brand]);

  const activeLineIds = useMemo(() => {
    if (!activeLineId) return null;
    const line = brandLines.find((l) => l.id === activeLineId);
    return line ? new Set(line.products.map((p) => p.i)) : null;
  }, [activeLineId, brandLines]);

  const visibleGroups = useMemo(() => {
    if (!brand) return [];
    const baseGroups =
      activeCategory === 'all'
        ? brand.categories
        : brand.categories.filter((g) => g.category === activeCategory);

    return baseGroups
      .map((g) => {
        const filtered = g.products.filter((p) => {
          if (activeLineIds && !activeLineIds.has(p.i)) return false;
          if (selectedActive) {
            const target = selectedActive.toLowerCase();
            if (!(p.ci ?? []).some((i) => i.toLowerCase().includes(target))) return false;
          }
          return true;
        });
        return { category: g.category, products: sortBrandProducts(filtered, sortBy) };
      })
      .filter((g) => g.products.length > 0);
  }, [brand, activeCategory, activeLineIds, selectedActive, sortBy]);

  const visibleCount = useMemo(
    () => visibleGroups.reduce((s, g) => s + g.products.length, 0),
    [visibleGroups],
  );

  const isFollowed = brand ? followedBrands.has(brand.slug) : false;
  const toggleFollow = () => {
    if (!brand) return;
    const next = new Set(followedBrands);
    if (next.has(brand.slug)) next.delete(brand.slug);
    else next.add(brand.slug);
    setFollowedBrands(next);
    saveFollowedBrands(next);
  };

  const handleAnalyzeProduct = async (product: MatchProduct) => {
    const rawInci = (product.face?.rawInci?.length ? product.face.rawInci : product.ci).join(', ');
    if (!rawInci) return;
    setAnalyzingId(product.i);
    try {
      const mappedType = matchProductType(product);
      const displayName = product.n.toLowerCase().includes(brand?.name.toLowerCase() ?? '')
        ? product.n
        : `${brand?.name ?? product.b} — ${product.n}`;
      const result = await analyzeProductLocally(
        rawInci,
        mappedType,
        getCategoryTypeLabel(t, mappedType),
        profile,
        displayName,
      );
      setCurrentAnalysis(result);
      recordEngagement(product.i, 'card_view');
      navigate('/result', {
        state: brand ? { brand: { name: brand.name, slug: brand.slug } } : undefined,
      });
    } catch {
      addToast(String(t('common.error')), 'error');
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleToggleWishlist = (product: MatchProduct) => {
    if (wishlistIds.has(product.i)) {
      removeFromWishlist(product.i);
    } else {
      addToWishlist(product);
      recordEngagement(product.i, 'wishlist');
      addToast(String(t('brand.inWishlist')), 'success');
    }
  };

  const hasActiveFilters = Boolean(selectedActive || activeLineId || activeCategory !== 'all');

  return (
    <div
      ref={scrollContainerRef}
      className="bg-background scroll-stable flex min-h-0 flex-1 flex-col overflow-y-auto pb-28 lg:pb-10"
      data-testid="brand-screen"
    >
      {/* Minimal sticky top bar */}
      <header className="bg-surface border-border-light pt-safe sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b px-4">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
          aria-label={String(t('brand.back'))}
          className="text-text-primary hover:bg-surface-secondary flex h-10 w-10 items-center justify-center rounded-xl"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-text-tertiary font-sans text-[10px] font-semibold tracking-[0.08em] uppercase">
            {t('brand.title')}
          </p>
          <h1 className="heading-ui text-text-primary truncate text-[16px] leading-tight">
            {brand?.name ?? decodeURIComponent(slug)}
          </h1>
        </div>
        {brand && (
          <button
            type="button"
            onClick={toggleFollow}
            aria-pressed={isFollowed}
            data-testid="brand-follow-btn"
            className={clsx(
              'flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 font-sans text-[12px] font-semibold',
              isFollowed
                ? 'border-primary bg-primary-soft text-primary'
                : 'border-border-light bg-surface-subtle text-text-primary hover:border-primary/40',
            )}
          >
            {isFollowed ? <Check size={14} /> : <Plus size={14} />}
            <span>{isFollowed ? t('brand.following') : t('brand.follow')}</span>
          </button>
        )}
      </header>

      <div className="mx-auto w-full max-w-5xl space-y-5 px-4 py-5 sm:px-6">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 size={24} className="text-primary animate-spin" />
          </div>
        ) : !brand ? (
          <EmptyState
            icon={Search}
            title={String(t('brand.notFound'))}
            actionLabel={String(t('brand.back'))}
            onAction={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
          />
        ) : (
          <>
            {/* Spotify-inspired Artist Hero Card with circular SVG flag & clickable top actives */}
            <SurfaceCard padded={false} className="overflow-hidden" data-testid="brand-hero">
              <div className="from-primary/10 via-primary/4 to-surface bg-gradient-to-b p-5">
                <div className="flex items-start gap-4">
                  <div className="bg-surface text-primary border-primary/20 flex h-18 w-18 shrink-0 items-center justify-center rounded-2xl border font-sans text-[24px] font-bold tracking-tight shadow-xs">
                    {brandInitials(brand.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="heading-editorial text-text-primary text-[26px] leading-tight">
                        {brand.name}
                      </h2>
                      {brand.countryCode && <CountryBadge code={brand.countryCode} lang={lang} />}
                    </div>
                    <p className="text-text-secondary mt-1 font-sans text-[13px]">
                      {(() => {
                        const productForms = t('brand.productsCountForms') as unknown as
                          | [string, string, string]
                          | string;
                        const productUnit =
                          Array.isArray(productForms) && productForms.length === 3
                            ? lang === 'en'
                              ? Math.abs(Math.trunc(brand.productCount)) === 1
                                ? productForms[0]
                                : productForms[2]
                              : ruCountForm(brand.productCount, productForms)
                            : '';
                        return t('brand.productsCount', {
                          count: brand.productCount,
                          unit: productUnit,
                        });
                      })()}
                      {brandLines.length > 0 &&
                        (() => {
                          const lineForms = t('brand.linesCountForms') as unknown as
                            | [string, string, string]
                            | string;
                          const lineUnit =
                            Array.isArray(lineForms) && lineForms.length === 3
                              ? lang === 'en'
                                ? Math.abs(Math.trunc(brandLines.length)) === 1
                                  ? lineForms[0]
                                  : lineForms[2]
                                : ruCountForm(brandLines.length, lineForms)
                              : '';
                          return ` · ${t('brand.linesCount', { count: brandLines.length, unit: lineUnit })}`;
                        })()}
                    </p>
                  </div>
                </div>

                {/* Honest formula stats row — flat inset cells + CLICKABLE Top Actives */}
                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <div className="surface-inset px-3 py-2.5">
                    <div className="text-text-tertiary font-sans text-[11px] font-medium">
                      {t('brand.avgInci')}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <MetricPill
                        value={`${brand.avgInciScore}/100`}
                        tone={scoreTone(brand.avgInciScore)}
                      />
                    </div>
                  </div>
                  <div className="surface-inset px-3 py-2.5">
                    <div className="text-text-tertiary font-sans text-[11px] font-medium">
                      {t('brand.fragranceFree')}
                    </div>
                    <div className="metric-value text-text-primary mt-1 font-sans text-[16px] font-bold">
                      {brand.fragranceFreePct}%
                    </div>
                  </div>
                  {brand.topActives.length > 0 && (
                    <div className="surface-inset col-span-2 px-3 py-2.5 sm:col-span-1">
                      <div className="text-text-tertiary flex items-center justify-between font-sans text-[11px] font-medium">
                        <span>{t('brand.topActives')}</span>
                      </div>
                      <div className="chip-row mt-1.5" data-testid="brand-top-actives">
                        {brand.topActives.slice(0, 4).map((act) => {
                          const isSelected = selectedActive === act;
                          return (
                            <button
                              key={act}
                              type="button"
                              aria-pressed={isSelected}
                              data-testid={`brand-active-chip-${act.replace(/\s+/g, '-')}`}
                              onClick={() =>
                                setSelectedActive((prev) => (prev === act ? null : act))
                              }
                              className={clsx(
                                'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-sans text-[11px] font-semibold',
                                isSelected
                                  ? 'border-primary bg-primary text-text-on-primary shadow-xs'
                                  : 'border-primary/25 bg-primary-soft text-primary hover:border-primary',
                              )}
                            >
                              <span>{act}</span>
                              {isSelected && <X size={10} />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </SurfaceCard>

            {/* Active ingredient filter banner (filter + direct jump to IngredientDetailScreen) */}
            {selectedActive && (
              <div
                data-testid="brand-active-filter-banner"
                className="bg-primary-soft border-primary/25 flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5"
              >
                <span className="text-primary font-sans text-[13px] font-semibold">
                  {t('brand.activeFilterBanner', {
                    active: selectedActive,
                    count: visibleCount,
                  })}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/ingredient/${encodeURIComponent(selectedActive)}`)}
                    className="bg-surface text-primary border-primary/25 inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 font-sans text-[12px] font-semibold"
                  >
                    <span>{t('brand.aboutIngredient')}</span>
                    <ExternalLink size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedActive(null)}
                    className="text-text-secondary hover:text-text-primary inline-flex items-center gap-1 rounded-xl px-2 py-1 font-sans text-[12px] font-medium"
                  >
                    <X size={13} />
                    <span>{t('brand.clearFilter')}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Spotify Top-5 Popular Hits (only when brand has >=4 products and no filter active) */}
            {topHits.length > 0 && !hasActiveFilters && (
              <section className="space-y-2.5" data-testid="brand-top-hits">
                <SectionHeader title={t('brand.topHits')} />
                <SurfaceCard
                  padded={false}
                  className="divide-border-light divide-y overflow-hidden"
                >
                  {topHits.map((product, idx) => {
                    const saved = wishlistIds.has(product.i);
                    const isBusy = analyzingId === product.i;
                    return (
                      <div
                        key={product.i}
                        className="hover:bg-surface-subtle/60 flex items-center gap-3 px-3.5 py-3 sm:px-4"
                      >
                        <span className="metric-value text-text-tertiary w-4 shrink-0 text-center font-sans text-[13px] font-bold">
                          {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPreviewProduct(product)}
                          className="border-border-light h-18 w-16 shrink-0 overflow-hidden rounded-xl border bg-white"
                          aria-label={product.n}
                        >
                          <ProductImage
                            src={product.img}
                            alt={product.n}
                            brand={brand.name}
                            photoCount={product.imgs?.length}
                          />
                        </button>
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => setPreviewProduct(product)}
                            className="text-text-primary hover:text-primary line-clamp-2 block w-full text-left font-sans text-[14px] leading-snug font-semibold break-words"
                          >
                            {product.n}
                          </button>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {typeof product.q === 'number' && product.q > 0 && (
                              <MetricPill
                                label="INCI"
                                value={product.q}
                                tone={scoreTone(product.q)}
                              />
                            )}
                            {product.spf != null && (
                              <SemanticBadge tone="warning">SPF {product.spf}</SemanticBadge>
                            )}
                            {(product.ci ?? [])
                              .filter((ing) => isNotableActive(ing))
                              .slice(0, 2)
                              .map((ing) => (
                                <SemanticBadge key={ing} tone="neutral">
                                  {ing}
                                </SemanticBadge>
                              ))}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleWishlist(product)}
                            aria-label={String(saved ? t('brand.inWishlist') : t('brand.wishlist'))}
                            aria-pressed={saved}
                            className={clsx(
                              'flex h-9 w-9 items-center justify-center rounded-xl border',
                              saved
                                ? 'border-primary/30 bg-primary-soft text-primary'
                                : 'border-border-light bg-surface text-text-tertiary hover:text-text-primary',
                            )}
                          >
                            <Heart size={16} className={saved ? 'fill-current' : undefined} />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleAnalyzeProduct(product)}
                            className="bg-primary-soft text-primary hover:bg-primary hover:text-text-on-primary flex h-9 items-center gap-1 rounded-xl px-3 font-sans text-[12px] font-semibold"
                          >
                            {isBusy ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <>
                                <FlaskConical size={13} />
                                <span className="hidden sm:inline">{t('brand.analyze')}</span>
                                <ChevronRight size={14} className="sm:hidden" />
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </SurfaceCard>
              </section>
            )}

            {/* Spotify-style Brand Lines ("Albums" / Discography) */}
            {brandLines.length > 0 && (
              <section className="space-y-2.5" data-testid="brand-lines">
                <SectionHeader
                  title={t('brand.linesTitle')}
                  action={
                    activeLineId ? (
                      <button
                        type="button"
                        onClick={() => setActiveLineId(null)}
                        className="text-primary font-sans text-[12px] font-semibold hover:underline"
                      >
                        {t('brand.allLines')}
                      </button>
                    ) : undefined
                  }
                />
                <div className="scrollbar-hide -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-4">
                  {brandLines.map((line) => {
                    const selected = activeLineId === line.id;
                    return (
                      <button
                        key={line.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          setActiveLineId((prev) => (prev === line.id ? null : line.id))
                        }
                        className={clsx(
                          'flex w-38 shrink-0 flex-col overflow-hidden rounded-2xl border text-left sm:w-auto',
                          selected
                            ? 'border-primary bg-primary-soft ring-primary/30 ring-2'
                            : 'border-border-light bg-surface hover:border-primary/40',
                        )}
                      >
                        <div className="border-border-light flex h-28 w-full items-center justify-center border-b bg-white">
                          <ProductImage src={line.coverImg} alt={line.title} brand={brand.name} />
                        </div>
                        <div className="p-2.5">
                          <div className="text-text-primary line-clamp-1 font-sans text-[13px] font-semibold">
                            {line.title}
                          </div>
                          <div className="text-text-tertiary mt-0.5 flex items-center justify-between font-sans text-[11px]">
                            <span className="inline-flex items-center gap-1">
                              <Layers size={10} />
                              {line.products.length}
                            </span>
                            {line.avgScore > 0 && (
                              <span className="metric-value font-semibold">
                                INCI {line.avgScore}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Category Filter Chips + Sort dropdown */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              {brand.categories.length > 1 ? (
                <div
                  className="chip-row"
                  role="tablist"
                  aria-label={String(t('brand.allCategories'))}
                  data-testid="brand-category-filters"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeCategory === 'all'}
                    onClick={() => setActiveCategory('all')}
                    className={clsx(
                      'min-h-9 rounded-full border px-3.5 py-1.5 font-sans text-[12px] font-semibold',
                      activeCategory === 'all'
                        ? 'border-primary bg-primary text-text-on-primary'
                        : 'border-border-light bg-surface text-text-secondary hover:text-text-primary',
                    )}
                  >
                    {t('brand.allCategories')}{' '}
                    <span className="metric-value opacity-80">({brand.productCount})</span>
                  </button>
                  {brand.categories.map((group) => {
                    const selected = activeCategory === group.category;
                    return (
                      <button
                        key={group.category}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        data-testid={`brand-cat-${group.category}`}
                        onClick={() => setActiveCategory(group.category)}
                        className={clsx(
                          'min-h-9 rounded-full border px-3.5 py-1.5 font-sans text-[12px] font-semibold',
                          selected
                            ? 'border-primary bg-primary text-text-on-primary'
                            : 'border-border-light bg-surface text-text-secondary hover:text-text-primary',
                        )}
                      >
                        {t(`brand.categories.${group.category}`)}{' '}
                        <span className="metric-value opacity-80">({group.products.length})</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div />
              )}

              {brand.productCount > 2 && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <SlidersHorizontal size={13} className="text-text-tertiary" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as BrandSort)}
                    aria-label={String(t('brand.sortLabel'))}
                    className="border-border-light bg-surface text-text-primary focus:border-primary rounded-xl border px-2.5 py-1.5 font-sans text-[12px] font-semibold outline-none"
                  >
                    <option value="score">{t('brand.sortScore')}</option>
                    <option value="fragranceFree">{t('brand.sortFragranceFree')}</option>
                    <option value="name">{t('brand.sortName')}</option>
                  </select>
                </div>
              )}
            </div>

            {/* Grouped Product Lists with large studio white-bg tiles */}
            <div className="space-y-5">
              {visibleGroups.map((group) => {
                const isExpanded = Boolean(expandedGroups[group.category]);
                const displayedProducts =
                  group.products.length > 24 && !isExpanded
                    ? group.products.slice(0, 24)
                    : group.products;
                const remainingCount = group.products.length - displayedProducts.length;
                return (
                  <section
                    key={group.category}
                    data-testid={`brand-group-${group.category}`}
                    className="space-y-2"
                  >
                    <SectionHeader
                      title={`${t(`brand.categories.${group.category}`)} · ${group.products.length}`}
                    />
                    <SurfaceCard
                      padded={false}
                      className="divide-border-light divide-y overflow-hidden"
                    >
                      {displayedProducts.map((product) => {
                        const saved = wishlistIds.has(product.i);
                        const isBusy = analyzingId === product.i;
                        return (
                          <div
                            key={product.i}
                            data-testid="brand-product-row"
                            className="hover:bg-surface-subtle/60 flex items-center gap-3.5 px-3.5 py-3.5 sm:px-4"
                          >
                            <button
                              type="button"
                              onClick={() => setPreviewProduct(product)}
                              aria-label={product.n}
                              className="border-border-light h-20 w-18 shrink-0 overflow-hidden rounded-2xl border bg-white sm:h-22 sm:w-20"
                            >
                              <ProductImage
                                src={product.img}
                                alt={product.n}
                                brand={brand.name}
                                photoCount={product.imgs?.length}
                              />
                            </button>

                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => setPreviewProduct(product)}
                                className="text-text-primary hover:text-primary line-clamp-2 block w-full text-left font-sans text-[14px] leading-snug font-semibold break-words"
                              >
                                {product.n}
                              </button>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                {typeof product.q === 'number' && product.q > 0 && (
                                  <MetricPill
                                    label="INCI"
                                    value={product.q}
                                    tone={scoreTone(product.q)}
                                  />
                                )}
                                {product.spf != null && (
                                  <SemanticBadge tone="warning">SPF {product.spf}</SemanticBadge>
                                )}
                                {(product.ci ?? [])
                                  .filter((ing) => isNotableActive(ing))
                                  .slice(0, 2)
                                  .map((ing) => (
                                    <button
                                      key={ing}
                                      type="button"
                                      onClick={() =>
                                        setSelectedActive((prev) => (prev === ing ? null : ing))
                                      }
                                      className="bg-badge-neutral-bg text-badge-neutral-text border-badge-neutral-border hover:border-primary/40 rounded-full border px-2 py-0.5 font-sans text-[11px] font-medium"
                                    >
                                      {ing}
                                    </button>
                                  ))}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleToggleWishlist(product)}
                                aria-label={String(
                                  saved ? t('brand.inWishlist') : t('brand.wishlist'),
                                )}
                                aria-pressed={saved}
                                className={clsx(
                                  'flex h-9 w-9 items-center justify-center rounded-xl border',
                                  saved
                                    ? 'border-primary/30 bg-primary-soft text-primary'
                                    : 'border-border-light bg-surface text-text-tertiary hover:text-text-primary',
                                )}
                              >
                                <Heart size={16} className={saved ? 'fill-current' : undefined} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  navigate('/compare', {
                                    state: { seedProduct: product },
                                  })
                                }
                                aria-label={String(t('brand.compare'))}
                                className="border-border-light bg-surface text-text-tertiary hover:text-text-primary hidden h-9 w-9 items-center justify-center rounded-xl border sm:flex"
                              >
                                <Scale size={15} />
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleAnalyzeProduct(product)}
                                className="bg-primary-soft text-primary hover:bg-primary hover:text-text-on-primary flex h-9 items-center gap-1 rounded-xl px-3 font-sans text-[12px] font-semibold"
                              >
                                {isBusy ? (
                                  <Loader2 size={14} className="animate-spin" />
                                ) : (
                                  <>
                                    <FlaskConical size={13} />
                                    <span className="hidden sm:inline">{t('brand.analyze')}</span>
                                    <ChevronRight size={14} className="sm:hidden" />
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </SurfaceCard>
                    {remainingCount > 0 && (
                      <button
                        type="button"
                        data-testid={`brand-show-more-${group.category}`}
                        onClick={() =>
                          setExpandedGroups((prev) => ({ ...prev, [group.category]: true }))
                        }
                        className="border-border-light bg-surface text-primary hover:border-primary/40 flex h-10 w-full items-center justify-center rounded-xl border font-sans text-[13px] font-semibold"
                      >
                        {t('brand.showMoreCount', { count: remainingCount })}
                      </button>
                    )}
                  </section>
                );
              })}
            </div>

            {/* Spotify-style "Fans Also Like" — Similar Brands */}
            {similarBrands.length > 0 && (
              <section className="space-y-2.5 pt-2" data-testid="brand-similar-brands">
                <SectionHeader title={t('brand.similarBrands')} />
                <div className="scrollbar-hide -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-6">
                  {similarBrands.map((sim) => (
                    <button
                      key={sim.slug}
                      type="button"
                      onClick={() => navigate(`/brand/${sim.slug}`)}
                      className="border-border-light bg-surface hover:border-primary/40 flex w-32 shrink-0 flex-col items-center rounded-2xl border p-3.5 text-center sm:w-auto"
                    >
                      <div className="relative mb-2">
                        <div className="bg-primary-soft text-primary flex h-14 w-14 items-center justify-center rounded-full font-sans text-[17px] font-bold">
                          {brandInitials(sim.name)}
                        </div>
                        {sim.countryCode && (
                          <span className="absolute -right-0.5 -bottom-0.5">
                            <CountryFlag code={sim.countryCode} size={18} />
                          </span>
                        )}
                      </div>
                      <div className="text-text-primary line-clamp-1 w-full font-sans text-[13px] font-semibold">
                        {sim.name}
                      </div>
                      <div className="text-text-tertiary mt-0.5 font-sans text-[11px]">
                        {sim.productCount} {lang === 'en' ? 'items' : 'ср.'}
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* Product Detail Sheet with multi-angle studio ProductGallery */}
      <ProductDetailSheet
        result={previewProduct ? toGoalResult(previewProduct) : null}
        inWishlist={previewProduct ? wishlistIds.has(previewProduct.i) : false}
        inBag={false}
        language={lang}
        onToggleWishlist={() => {
          if (previewProduct) handleToggleWishlist(previewProduct);
        }}
        onAddToBag={() => {
          if (!previewProduct) return;
          const type = matchProductType(previewProduct);
          const tod = phaseToTimeOfDay(type === 'spf' ? ['am'] : ['am', 'pm']);
          addToCosmeticBag(toBagItem(previewProduct, type, tod));
          addToast(String(t('shelf.movedToShelfToast', { name: previewProduct.n })), 'success');
          setPreviewProduct(null);
        }}
        onCopyProduct={() => {
          if (!previewProduct) return;
          navigator.clipboard?.writeText(`${brand?.name ?? previewProduct.b} ${previewProduct.n}`);
          addToast(String(t('common.copied')), 'success');
        }}
        onClose={() => setPreviewProduct(null)}
        t={t}
      />
    </div>
  );
}
