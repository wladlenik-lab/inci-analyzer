import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, Heart, Pencil, Search } from 'lucide-react';
import { clsx } from 'clsx';
import { useNavigate } from 'react-router';
import type { CosmeticBagItem } from '../../types';
import type { WishlistEntry } from '../../services/match/wishlistStore';
import { evaluateShelfCompatibility } from '../../services/shelfCompatibility';
import { favoritesIn, useFavoriteActives } from '../../services/ingredients/favoriteActives';
import { canonicalBrandOf } from '../../services/match/brandCatalog';
import { matchProductType, phaseToTimeOfDay, toBagItem } from '../../services/match/routineBuilder';
import { EmptyState } from '../common';
import { CatalogLine, WishButton } from './CatalogLine';

type WishlistFilter = 'all' | 'compatible' | 'fragranceFree' | 'myActives';
type WishlistSort = 'rank' | 'score' | 'date' | 'compatible';

interface SteamWishlistViewProps {
  entries: WishlistEntry[];
  cosmeticBag: CosmeticBagItem[];
  lang: 'ru' | 'en';
  t: (key: string, params?: Record<string, unknown>) => string;
  onAddToBag: (item: CosmeticBagItem) => void;
  onRemove: (productId: string) => void;
  onSetNote: (productId: string, note: string) => void;
  onMoveItem: (productId: string, direction: 'up' | 'down') => void;
  onToast: (msg: string, type: 'success' | 'info' | 'warning' | 'error') => void;
}

export function SteamWishlistView({
  entries,
  cosmeticBag,
  lang,
  t,
  onAddToBag,
  onRemove,
  onSetNote,
  onMoveItem,
  onToast,
}: SteamWishlistViewProps) {
  const navigate = useNavigate();
  const favorites = useFavoriteActives((s) => s.list);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<WishlistFilter>('all');
  const [sortBy, setSortBy] = useState<WishlistSort>('rank');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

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
      };
    });
  }, [entries, cosmeticBag]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = enriched.filter((row) => {
      if (filter === 'compatible' && row.compat.status === 'conflict') return false;
      if (filter === 'fragranceFree' && !row.isFragranceFree) return false;
      if (filter === 'myActives' && favoritesIn(row.product, favorites).length === 0) return false;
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
  }, [enriched, query, filter, sortBy, favorites]);

  if (entries.length === 0) {
    return (
      <div data-testid="shelf-wishlist-tab">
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

  const filters: Array<[WishlistFilter, string]> = [
    ['all', 'shelf.wishlistFilterAll'],
    ['compatible', 'shelf.wishlistFilterCompat'],
    ['fragranceFree', 'shelf.wishlistFilterFragranceFree'],
    ...(favorites.length > 0
      ? ([['myActives', 'favoriteActives.filter']] as Array<[WishlistFilter, string]>)
      : []),
  ];
  const saveNote = (id: string) => {
    onSetNote(id, noteDraft.trim());
    setEditingNoteId(null);
  };

  return (
    <div className="space-y-4" data-testid="shelf-wishlist-tab">
      {/* Пока желаний мало, искать среди них нечего. */}
      {entries.length > 5 && (
        <label className="bg-surface border-border-main flex min-h-12 items-center gap-2.5 rounded-full border px-4">
          <Search size={18} aria-hidden className="text-text-tertiary shrink-0" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={String(t('shelf.wishlistSearchPlaceholder'))}
            aria-label={String(t('shelf.wishlistSearchPlaceholder'))}
            className="text-text-primary placeholder:text-text-tertiary min-w-0 flex-1 bg-transparent outline-none"
          />
        </label>
      )}
      {entries.length > 1 && (
        <div className="chip-scroll" role="group" data-testid="wishlist-toolbar">
          {filters.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className={clsx(
                'min-h-10 shrink-0 rounded-full border px-4 text-[14px] font-medium',
                filter === id
                  ? 'bg-primary border-primary text-text-on-primary'
                  : 'bg-surface border-border-main text-text-primary',
              )}
            >
              {t(label)}
            </button>
          ))}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as WishlistSort)}
            aria-label={String(t('brand.sortLabel'))}
            className="bg-surface border-border-main text-text-primary min-h-10 shrink-0 rounded-full border px-3 !text-[14px] font-medium outline-none"
          >
            <option value="rank">{t('shelf.wishlistSortRank')}</option>
            <option value="score">{t('shelf.wishlistSortScore')}</option>
            <option value="date">{t('shelf.wishlistSortDate')}</option>
            <option value="compatible">{t('shelf.wishlistSortCompat')}</option>
          </select>
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="text-text-secondary py-10 text-center text-[15px]">
          {t('shelf.wishlistNoMatches')}
        </p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
          {filtered.map(({ entry, product, rank, compat }) => {
            const editing = editingNoteId === product.i;
            const canReorder =
              sortBy === 'rank' && !query && filter === 'all' && entries.length > 1;
            const conflict = compat.status === 'conflict' ? compat.conflicts[0] : undefined;
            return (
              <CatalogLine
                key={product.i}
                product={product}
                testId="shelf-wishlist-row"
                onOpen={() => navigate(`/product/${encodeURIComponent(product.i)}`)}
                trailing={<WishButton product={product} on onToggle={() => onRemove(product.i)} />}
                note={
                  conflict ? (
                    <span data-testid="wishlist-conflict-reason" className="flex gap-2">
                      <AlertTriangle
                        size={16}
                        aria-hidden
                        className="text-status-warning mt-0.5 shrink-0"
                      />
                      <span>
                        {conflict.shelfItemName}:{' '}
                        {lang === 'en' ? conflict.adviceEn : conflict.adviceRu}
                      </span>
                    </span>
                  ) : compat.status === 'duplicate' ? (
                    t('shelf.alreadyOnShelf')
                  ) : undefined
                }
              >
                {editing ? (
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder={String(t('shelf.wishlistNotePlaceholder'))}
                      aria-label={String(t('shelf.wishlistNotePlaceholder'))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveNote(product.i);
                        if (e.key === 'Escape') setEditingNoteId(null);
                      }}
                      className="bg-surface-subtle border-border-main text-text-primary min-h-11 min-w-0 flex-1 rounded-full border px-4 outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => saveNote(product.i)}
                      className="bg-primary text-text-on-primary min-h-11 rounded-full px-4 text-[14px] font-semibold"
                    >
                      {t('shelf.wishlistSaveNote')}
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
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
                      className="bg-primary-soft text-primary min-h-11 rounded-full px-4 text-[14px] font-semibold"
                    >
                      {t('shelf.boughtMoveToShelf')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteId(product.i);
                        setNoteDraft(entry.note ?? '');
                      }}
                      className="text-text-secondary flex min-h-11 min-w-0 flex-1 items-center gap-1.5 px-1 text-left text-[14px]"
                    >
                      <Pencil size={15} aria-hidden className="shrink-0" />
                      <span className="truncate">{entry.note || t('shelf.wishlistAddNote')}</span>
                    </button>
                    {canReorder && (
                      <span className="flex shrink-0">
                        {(['up', 'down'] as const).map((dir) => {
                          const Arrow = dir === 'up' ? ArrowUp : ArrowDown;
                          return (
                            <button
                              key={dir}
                              type="button"
                              disabled={rank === (dir === 'up' ? 1 : entries.length)}
                              onClick={() => onMoveItem(product.i, dir)}
                              aria-label={String(
                                t(dir === 'up' ? 'shelf.wishlistMoveUp' : 'shelf.wishlistMoveDown'),
                              )}
                              className="text-text-tertiary flex h-11 w-9 items-center justify-center disabled:opacity-30"
                            >
                              <Arrow size={17} aria-hidden />
                            </button>
                          );
                        })}
                      </span>
                    )}
                  </div>
                )}
              </CatalogLine>
            );
          })}
        </div>
      )}
    </div>
  );
}
