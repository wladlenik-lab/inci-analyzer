import { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { Check, Plus } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import {
  NO_CHOICE,
  TOP_ACTIVES,
  TOP_CATEGORIES,
  TOP_PROPERTIES,
  type FormulaTopsQuery,
  type TopFormulaEntry,
  type TopsChoice,
} from '../../services/match/formulaTops';
import { rankedTop, type RankedTop } from '../../services/match/rankedTops';
import { glanceProfileKey } from '../../services/productGlance';
import type { MatchProduct } from '../../services/match/types';
import { scrollParent } from '../../utils/scrollParent';
import { CatalogLine, CatalogTile, WishButton } from '../match/CatalogLine';
import { SectionTitle } from '../ui';
import { TopsFilter } from './TopsFilter';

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
      { root: scrollParent(node), rootMargin: '300px' },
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

/** Выбор живёт в адресе: вернулись из карточки — рейтинг тот же. */
function useTopsChoice(): [TopsChoice, (choice: TopsChoice) => void] {
  const [params, setParams] = useSearchParams();
  const asked = (params.get('only') ?? '').split(',');
  const choice: TopsChoice = {
    category: TOP_CATEGORIES.find((id) => id === params.get('cat')) ?? NO_CHOICE.category,
    properties: TOP_PROPERTIES.filter((id) => asked.includes(id)),
    active: TOP_ACTIVES.find((id) => id === params.get('active')) ?? NO_CHOICE.active,
  };
  const choose = ({ category, properties, active }: TopsChoice) =>
    setParams(
      {
        ...(category === 'all' ? {} : { cat: category }),
        ...(properties.length > 0 ? { only: properties.join(',') } : {}),
        ...(active === 'any' ? {} : { active }),
      },
      { replace: true },
    );
  return [choice, choose];
}

export function FormulaTops({ products, ...actions }: { products: MatchProduct[] } & TopsActions) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const [choice, choose] = useTopsChoice();
  const { category, properties, active } = choice;

  return (
    <div className="space-y-5" data-testid="match-tops-formula-panel">
      <TopsFilter value={choice} onChange={choose} />

      {category === 'all' ? (
        <div className="space-y-8">
          {TOP_CATEGORIES.filter((id) => id !== 'all').map((id) => (
            <TopRail
              key={id}
              products={products}
              query={{ category: id, properties, active, limit: RAIL }}
              onAll={() => choose({ ...choice, category: id })}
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
