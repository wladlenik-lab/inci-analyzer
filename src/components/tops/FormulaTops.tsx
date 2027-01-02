import { useMemo, useState, type ReactNode } from 'react';
import { clsx } from 'clsx';
import { Check, LayoutGrid, Plus } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { useRankedTop } from '../../hooks/useRankedTop';
import { useTranslation } from '../../i18n';
import {
  useFavoriteActives,
  type FavoriteActive,
} from '../../services/ingredients/favoriteActives';
import { collectionsFor, type Collection } from '../../services/match/collections';
import {
  NO_CHOICE,
  TOP_ACTIVES,
  TOP_CATEGORIES,
  TOP_PROPERTIES,
  type FormulaTopsQuery,
  type TopCategoryFilter,
  type TopsChoice,
} from '../../services/match/formulaTops';
import { goalLabelKey } from '../../services/match/query/refineQuery';
import type { RankedEntry } from '../../services/match/rankedTops';
import type { MatchProduct } from '../../services/match/types';
import { useAppStore } from '../../store';
import { CatalogLine, CatalogTile, WishButton } from '../match/CatalogLine';
import { CategoryArt } from '../match/CategoryArt';
import { PrimaryButton, SectionTitle } from '../ui';
import { CATEGORY_TILE, TILE, type Tile } from '../ui/tiles';
import { Move } from './Move';
import { Podium } from './Podium';
import { TopsFilter } from './TopsFilter';

export interface TopsActions {
  wishlistIds: Set<string>;
  bagIds: Set<string>;
  onOpen: (product: MatchProduct) => void;
  onToggleWishlist: (product: MatchProduct) => void;
  onAddToBag: (product: MatchProduct) => void;
}

const WEEK_TOP = 10;
const RAIL = 10;
const PAGE = 20;
const FULL = 60;

const SET_TILE: Tile[] = ['sage', 'lilac', 'peach', 'sky', 'sand', 'rose'];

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
function useTopsChoice(): [TopsChoice, string | null, (choice: TopsChoice, set?: string) => void] {
  const [params, setParams] = useSearchParams();
  const asked = (params.get('only') ?? '').split(',');
  const choice: TopsChoice = {
    category: TOP_CATEGORIES.find((id) => id === params.get('cat')) ?? NO_CHOICE.category,
    properties: TOP_PROPERTIES.filter((id) => asked.includes(id)),
    active: TOP_ACTIVES.find((id) => id === params.get('active')) ?? NO_CHOICE.active,
    mine: (params.get('mine') ?? '').split(',').filter(Boolean),
  };
  const choose = ({ category, properties, active, mine }: TopsChoice, set?: string) =>
    setParams(
      {
        ...(category === 'all' ? {} : { cat: category }),
        ...(properties.length > 0 ? { only: properties.join(',') } : {}),
        ...(active === 'any' ? {} : { active }),
        ...(mine.length > 0 ? { mine: mine.join(',') } : {}),
        ...(set ? { set } : {}),
      },
      { replace: true },
    );
  return [choice, params.get('set'), choose];
}

const isPlain = ({ properties, active, mine }: TopsChoice): boolean =>
  properties.length === 0 && active === 'any' && mine.length === 0;

export function FormulaTops({ products, ...actions }: { products: MatchProduct[] } & TopsActions) {
  const profile = useAppStore((s) => s.profile);
  const { t } = useTranslation(profile.language);
  const [choice, setId, choose] = useTopsChoice();
  const favorites = useFavoriteActives((s) => s.list);
  const mine = favorites.filter(({ id }) => choice.mine.includes(id));
  const sets = useMemo(
    () => collectionsFor({ products, profile, favorites, now: new Date() }),
    [products, profile, favorites],
  );
  const opened = sets.find(({ id }) => id === setId);
  const query = { category: choice.category, properties: choice.properties, active: choice.active };

  return (
    <div className="space-y-6" data-testid="match-tops-formula-panel">
      <TopsFilter value={choice} onChange={choose} />
      <Categories
        value={choice.category}
        onChange={(category) => choose({ ...choice, category })}
      />

      {opened ? (
        <Chart
          key={opened.id}
          title={<SetTitle set={opened} />}
          onReset={() => choose(NO_CHOICE)}
          products={products}
          query={{ ...NO_CHOICE, mine: undefined, only: opened.fits }}
          set={opened.id}
          {...actions}
        />
      ) : choice.category === 'all' && isPlain(choice) ? (
        <>
          <WeekTop products={products} {...actions} />
          {sets.map((set, index) => (
            <SetRail
              key={set.id}
              set={set}
              tile={SET_TILE[index % SET_TILE.length]}
              products={products}
              onAll={() => choose(NO_CHOICE, set.id)}
              {...actions}
            />
          ))}
        </>
      ) : (
        <Chart
          key={`${choice.category}|${choice.properties.join()}|${choice.active}|${choice.mine.join()}`}
          products={products}
          query={{ ...query, mine }}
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

/** Категории одним касанием, без шторки. */
function Categories({
  value,
  onChange,
}: {
  value: TopCategoryFilter;
  onChange: (category: TopCategoryFilter) => void;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  return (
    <div
      role="group"
      aria-label={String(t('match.tops.categoryLabel'))}
      className="no-scrollbar -mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1"
    >
      {TOP_CATEGORIES.map((id) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          data-testid={`tops-cat-${id}`}
          onClick={() => onChange(id)}
          className="flex w-17 shrink-0 flex-col items-center gap-1.5"
        >
          <span
            className={clsx(
              'flex h-16 w-16 items-center justify-center rounded-full border-2',
              id === 'all' ? 'bg-surface' : TILE[CATEGORY_TILE[id]],
              value === id ? 'border-primary' : 'border-transparent',
            )}
          >
            {id === 'all' ? (
              <LayoutGrid size={24} className="text-primary" aria-hidden />
            ) : (
              <CategoryArt id={id} className="h-12 w-12" />
            )}
          </span>
          <span
            className={clsx(
              'text-center text-[12px] leading-tight',
              value === id ? 'text-primary font-semibold' : 'text-text-primary',
            )}
          >
            {t(`match.tops.categories.${id}`)}
          </span>
        </button>
      ))}
    </div>
  );
}

function SetTitle({ set }: { set: Collection }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  return (
    <>
      {t(`match.tops.sets.${set.id}.title`, {
        brand: set.brand ?? '',
        goal: set.goal ? String(t(goalLabelKey(set.goal))).toLowerCase() : '',
      })}
    </>
  );
}

const Skeleton = ({ count, look }: { count: number; look: string }) =>
  Array.from({ length: count }, (_, i) => (
    <span key={i} aria-hidden className={clsx('bg-surface-secondary animate-pulse', look)} />
  ));

type SectionProps = { products: MatchProduct[] } & TopsActions;

const hasPhoto = ({ img }: MatchProduct): boolean => Boolean(img);

/** Десятка недели по всем полкам: подиум и короткие строки. */
function WeekTop({ products, onOpen }: SectionProps) {
  const language = useAppStore((s) => s.profile.language);
  const { t } = useTranslation(language);
  const { ref, top } = useRankedTop(products, {
    category: 'all',
    properties: [],
    active: 'any',
    limit: WEEK_TOP,
    only: hasPhoto,
  });
  const today = new Date().toLocaleDateString(language === 'en' ? 'en-US' : 'ru-RU', {
    day: 'numeric',
    month: 'long',
  });
  return (
    <section ref={ref} className="space-y-4" data-testid="tops-week">
      <SectionTitle hint={String(t('match.tops.weekHint', { date: today }))}>
        {t('match.tops.week')}
      </SectionTitle>
      {!top ? (
        <div className="grid grid-cols-3 items-end gap-2 pt-4">
          <Skeleton count={3} look="h-48 rounded-3xl" />
        </div>
      ) : (
        <>
          <Podium entries={top.entries} onOpen={onOpen} />
          <ol className="bg-surface border-border-main divide-border-light divide-y overflow-hidden rounded-3xl border">
            {top.entries.slice(3).map((entry) => (
              <Short key={entry.product.i} entry={entry} onOpen={onOpen} />
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

function Short({
  entry: { product, rank, move },
  onOpen,
}: {
  entry: RankedEntry;
  onOpen: (product: MatchProduct) => void;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  return (
    <li>
      <button
        type="button"
        data-no-press
        data-testid={`tops-short-${rank}`}
        onClick={() => onOpen(product)}
        className="flex min-h-15 w-full items-center gap-3 px-4 py-2 text-left"
      >
        <span className="metric-value text-text-tertiary w-6 shrink-0 text-center text-[17px] font-bold">
          {rank}
        </span>
        <span className="min-w-0 flex-1">
          <span className="text-text-tertiary block truncate text-[13px]">{product.b}</span>
          <span className="text-text-primary block truncate text-[15px] font-semibold">
            {product.n}
          </span>
        </span>
        <Move value={move} label={String(t('match.tops.moveNew'))} className="shrink-0" />
      </button>
    </li>
  );
}

/** Подборка: цветная полоса с лентой. */
function SetRail({
  set,
  tile,
  products,
  onAll,
  wishlistIds,
  onOpen,
  onToggleWishlist,
}: SectionProps & { set: Collection; tile: Tile; onAll: () => void }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const { ref, top } = useRankedTop(
    products,
    { category: 'all', properties: [], active: 'any', limit: RAIL, only: set.rail },
    `${set.id}:${set.brand ?? set.goal ?? ''}`,
  );
  if (top && top.entries.length < 3) return null;
  const hint = String(t(`match.tops.sets.${set.id}.text`));
  return (
    <section
      ref={ref}
      data-testid={`tops-set-${set.id}`}
      className={clsx('-mx-5 space-y-3.5 py-5', TILE[tile])}
    >
      <div className="px-5">
        <SectionTitle
          hint={hint}
          action={t('match.tops.showAll')}
          onAction={onAll}
          testId={`tops-set-all-${set.id}`}
        >
          <SetTitle set={set} />
        </SectionTitle>
      </div>
      <div className="no-scrollbar flex gap-3 overflow-x-auto px-5 pb-1">
        {top ? (
          top.entries.map(({ product }) => (
            <CatalogTile
              key={product.i}
              product={product}
              testId={`tops-set-tile-${set.id}`}
              wished={wishlistIds.has(product.i)}
              onOpen={() => onOpen(product)}
              onToggleWish={() => onToggleWishlist(product)}
            />
          ))
        ) : (
          <Skeleton count={3} look="h-66 w-40 shrink-0 rounded-3xl" />
        )}
      </div>
    </section>
  );
}

/** Полный список: полка, фильтр или подборка. */
function Chart({
  title,
  onReset,
  products,
  query,
  set,
  wishlistIds,
  bagIds,
  onOpen,
  onToggleWishlist,
  onAddToBag,
}: SectionProps & {
  title?: ReactNode;
  onReset?: () => void;
  query: Omit<FormulaTopsQuery, 'mine'> & { mine?: readonly FavoriteActive[] };
  set?: string;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const [shown, setShown] = useState(PAGE);
  const { ref, top } = useRankedTop(products, { ...query, limit: FULL }, set);

  const why = ({ matchedActive, calmTraits }: RankedEntry): string =>
    [
      matchedActive && t('match.tops.whyActive', { active: matchedActive }),
      calmTraits.length === 3 ? t('match.tops.whyCalm') : null,
    ]
      .filter(Boolean)
      .join('. ');

  return (
    <section ref={ref} className="space-y-4" data-testid="tops-chart">
      {title && (
        <SectionTitle
          action={String(t('match.tops.back'))}
          onAction={onReset}
          testId="tops-set-close"
        >
          {title}
        </SectionTitle>
      )}
      {!top ? (
        <div className="space-y-3">
          <Skeleton count={5} look="block h-36 rounded-3xl" />
        </div>
      ) : top.entries.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-text-primary font-serif text-[21px] font-bold">
            {t('match.tops.emptyTitle')}
          </p>
          <p className="text-text-secondary mt-1.5 text-[15px]">{t('match.tops.emptyText')}</p>
        </div>
      ) : (
        <>
          <Podium entries={top.entries} onOpen={onOpen} />
          {top.hidden > 0 && (
            <p className="text-text-secondary text-[14px]" data-testid="tops-hidden">
              {t('match.tops.hiddenNote', { count: top.hidden })}
            </p>
          )}
          <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
            {top.entries.slice(top.entries.length < 3 ? 0 : 3, shown).map((entry) => {
              const { product, rank, move } = entry;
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
                    <Move value={move} label={String(t('match.tops.moveNew'))} className="ml-1" />
                    <p className="text-text-secondary min-w-0 flex-1 text-[14px] leading-snug">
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
          {top.entries.length > shown && (
            <PrimaryButton
              tone="soft"
              data-testid="tops-more"
              onClick={() => setShown((count) => count + PAGE)}
            >
              {t('match.tops.more')}
            </PrimaryButton>
          )}
        </>
      )}
    </section>
  );
}
