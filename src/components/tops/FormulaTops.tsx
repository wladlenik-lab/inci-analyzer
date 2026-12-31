import { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { Check, Plus } from 'lucide-react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import {
  TOP_ACTIVES,
  TOP_CATEGORIES,
  TOP_PROPERTIES,
  type FormulaTopsQuery,
  type TopActiveFilter,
  type TopCategoryFilter,
  type TopFormulaEntry,
  type TopPropertyFilter,
} from '../../services/match/formulaTops';
import { rankedTop, type RankedTop } from '../../services/match/rankedTops';
import { glanceProfileKey } from '../../services/productGlance';
import type { MatchProduct } from '../../services/match/types';
import { CatalogLine, CatalogTile, WishButton } from '../match/CatalogLine';
import { SectionTitle } from '../ui';

export interface TopsActions {
  wishlistIds: Set<string>;
  bagIds: Set<string>;
  onOpen: (product: MatchProduct) => void;
  onToggleWishlist: (product: MatchProduct) => void;
  onAddToBag: (product: MatchProduct) => void;
}

const RAIL = 8;
const FULL = 25;

/** Считает топ, когда секция подошла к экрану: семь категорий разом телефону тяжело. */
function useRankedTop(products: MatchProduct[], query: FormulaTopsQuery) {
  const profile = useAppStore((s) => s.profile);
  const ref = useRef<HTMLElement>(null);
  const key = JSON.stringify([query, glanceProfileKey(profile)]);
  const [ready, setReady] = useState<{ key: string; top: RankedTop } | null>(null);

  useEffect(() => {
    let alive = true;
    const run = () =>
      void rankedTop(products, query, profile, () => alive).then(
        (top) => alive && top && setReady({ key, top }),
      );
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      run();
      return () => {
        alive = false;
      };
    }
    const watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        watcher.disconnect();
        run();
      },
      { rootMargin: '300px' },
    );
    watcher.observe(node);
    return () => {
      alive = false;
      watcher.disconnect();
    };
  }, [products, key]); // eslint-disable-line react-hooks/exhaustive-deps

  return { ref, top: ready?.key === key ? ready.top : null };
}

const Rank = ({ value, tile = false }: { value: number; tile?: boolean }) => (
  <span
    className={clsx(
      'metric-value absolute flex h-7 min-w-7 items-center justify-center rounded-full border-2 px-1 text-[13px] font-bold',
      tile ? 'top-1.5 left-1.5' : '-top-1.5 -left-1.5',
      value <= 3
        ? 'bg-primary border-surface text-text-on-primary'
        : 'bg-surface-secondary border-surface text-text-primary',
    )}
  >
    {value}
  </span>
);

export function FormulaTops({ products, ...actions }: { products: MatchProduct[] } & TopsActions) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const [category, setCategory] = useState<TopCategoryFilter>('all');
  const [properties, setProperties] = useState<TopPropertyFilter[]>([]);
  const [active, setActive] = useState<TopActiveFilter>('any');

  const chip = (on: boolean, strong = false) =>
    clsx(
      'min-h-10 shrink-0 rounded-full border px-4 text-[14px] font-medium',
      on
        ? strong
          ? 'bg-primary border-primary text-text-on-primary'
          : 'bg-primary-soft border-primary text-primary'
        : 'bg-surface border-border-main text-text-primary',
    );

  return (
    <div className="space-y-5" data-testid="match-tops-formula-panel">
      <div className="space-y-2">
        <div className="chip-scroll" role="group" aria-label={t('match.tops.categoryLabel')}>
          {TOP_CATEGORIES.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={category === id}
              data-testid={`match-tops-cat-${id}`}
              onClick={() => setCategory(id)}
              className={chip(category === id, true)}
            >
              {t(`match.tops.categories.${id}`)}
            </button>
          ))}
        </div>
        <div className="chip-scroll" role="group" aria-label={t('match.tops.filtersLabel')}>
          {TOP_PROPERTIES.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={properties.includes(id)}
              data-testid={`match-tops-prop-${id}`}
              onClick={() =>
                setProperties((prev) =>
                  prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
                )
              }
              className={chip(properties.includes(id))}
            >
              {t(`match.tops.properties.${id}`)}
            </button>
          ))}
          {/* Актив один: второй раз по нему — снять. */}
          {TOP_ACTIVES.filter((id) => id !== 'any').map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={active === id}
              data-testid={`match-tops-active-${id}`}
              onClick={() => setActive((prev) => (prev === id ? 'any' : id))}
              className={chip(active === id)}
            >
              {t(`match.tops.actives.${id}`)}
            </button>
          ))}
        </div>
      </div>

      {category === 'all' ? (
        <div className="space-y-8">
          {TOP_CATEGORIES.filter((id) => id !== 'all').map((id) => (
            <TopRail
              key={id}
              products={products}
              query={{ category: id, properties, active, limit: RAIL }}
              onAll={() => setCategory(id)}
              {...actions}
            />
          ))}
        </div>
      ) : (
        <TopList
          products={products}
          query={{ category, properties, active, limit: FULL }}
          {...actions}
        />
      )}

      <p
        className="text-text-tertiary text-[13px] leading-snug"
        data-testid="match-tops-honesty-note"
      >
        {t('match.tops.honestyNote')}
      </p>
    </div>
  );
}

type SectionProps = { products: MatchProduct[]; query: FormulaTopsQuery } & TopsActions;

function TopRail({
  products,
  query,
  onAll,
  wishlistIds,
  onOpen,
  onToggleWishlist,
}: SectionProps & { onAll: () => void }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const { ref, top } = useRankedTop(products, query);
  if (top?.entries.length === 0) return null;
  return (
    <section ref={ref} className="space-y-3" data-testid={`tops-rail-${query.category}`}>
      <SectionTitle
        action={t('match.tops.showAll')}
        onAction={onAll}
        testId={`tops-all-${query.category}`}
      >
        {t(`match.tops.categories.${query.category}`)}
      </SectionTitle>
      <div className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5 pb-1">
        {top
          ? top.entries.map(({ product, rank }) => (
              <CatalogTile
                key={product.i}
                product={product}
                testId={`tops-tile-${query.category}-${rank}`}
                lead={<Rank value={rank} tile />}
                wished={wishlistIds.has(product.i)}
                onOpen={() => onOpen(product)}
                onToggleWish={() => onToggleWishlist(product)}
              />
            ))
          : Array.from({ length: 3 }, (_, i) => (
              <span
                key={i}
                aria-hidden
                className="bg-surface-secondary h-62 w-40 shrink-0 animate-pulse rounded-3xl"
              />
            ))}
      </div>
    </section>
  );
}

function TopList({
  products,
  query,
  wishlistIds,
  bagIds,
  onOpen,
  onToggleWishlist,
  onAddToBag,
}: SectionProps) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const { ref, top } = useRankedTop(products, query);

  const why = ({ matchedActive, calmTraits, verified }: TopFormulaEntry): string =>
    [
      matchedActive && t('match.tops.whyActive', { active: matchedActive }),
      calmTraits.length === 3 ? t('match.tops.whyCalm') : null,
      verified ? t('match.tops.whyVerified') : null,
    ]
      .filter(Boolean)
      .join('. ');

  return (
    <section ref={ref} className="space-y-3">
      {!top ? (
        Array.from({ length: 5 }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className="bg-surface-secondary block h-36 animate-pulse rounded-3xl"
          />
        ))
      ) : top.entries.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-text-primary font-serif text-[21px] font-bold">
            {t('match.tops.emptyTitle')}
          </p>
          <p className="text-text-secondary mt-1.5 text-[15px]">{t('match.tops.emptyText')}</p>
        </div>
      ) : (
        <>
          {top.hidden > 0 && (
            <p className="text-text-secondary text-[14px]" data-testid="tops-hidden">
              {t('match.tops.hiddenNote', { count: top.hidden })}
            </p>
          )}
          <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
            {top.entries.map((entry) => {
              const { product, rank } = entry;
              const owned = bagIds.has(product.i);
              return (
                <CatalogLine
                  key={product.i}
                  product={product}
                  testId={`match-top-card-${rank}`}
                  lead={<Rank value={rank} />}
                  onOpen={() => onOpen(product)}
                  trailing={
                    <WishButton
                      product={product}
                      on={wishlistIds.has(product.i)}
                      onToggle={() => onToggleWishlist(product)}
                    />
                  }
                >
                  <div className="mt-2 flex items-center gap-3">
                    <p className="text-text-secondary min-w-0 flex-1 px-1 text-[14px] leading-snug">
                      {why(entry)}
                    </p>
                    <button
                      type="button"
                      disabled={owned}
                      data-testid={`tops-add-${rank}`}
                      aria-label={`${t(owned ? 'match.quick.owned' : 'match.results.addBag')}: ${product.n}`}
                      onClick={() => onAddToBag(product)}
                      className={clsx(
                        'flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold',
                        owned ? 'text-status-good' : 'bg-primary-soft text-primary',
                      )}
                    >
                      {owned ? <Check size={17} aria-hidden /> : <Plus size={17} aria-hidden />}
                      {t(owned ? 'match.tops.owned' : 'match.results.addBag')}
                    </button>
                  </div>
                </CatalogLine>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
