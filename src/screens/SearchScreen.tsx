import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { clsx } from 'clsx';
import { ArrowRight, ChevronRight, Loader2, Search, X } from 'lucide-react';
import { useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router';
import { FavoriteActiveButton } from '../components/ingredients/FavoriteActiveButton';
import { RoleArt } from '../components/ingredients/RoleArt';
import { ProductImage } from '../components/match/ProductImage';
import { brandInitials } from '../components/match/brandInitials';
import { ScreenHeader, SectionTitle } from '../components/ui';
import { TILE, type Tile } from '../components/ui/tiles';
import { useGoBack } from '../hooks/useGoBack';
import { useTranslation } from '../i18n';
import { searchIngredientFuzzy } from '../services/ingredientDbService';
import { useFavoriteActives } from '../services/ingredients/favoriteActives';
import {
  ACTIVE_ROLES,
  CONCERN_GOALS,
  findCards,
  isActiveCard,
  isKeyActive,
  listIngredientCards,
} from '../services/ingredients/ingredientCards';
import { plainRole } from '../services/ingredients/plainRole';
import {
  CARE_GOALS,
  ROLES,
  type CareGoal,
  type IngredientCard,
  type Role,
} from '../services/ingredients/types';
import { chance } from '../services/interest/taste';
import { brandTopic, ingredientTopic, noteTopics } from '../services/interest/topics';
import { canonicalBrandOf, suggestBrands } from '../services/match/brandCatalog';
import { suggestCatalogProducts } from '../services/match/catalogAutocomplete';
import { loadProductDb, type MatchDb } from '../services/match/productDb';
import { parseMatchQuery } from '../services/match/query/parseMatchQuery';
import { encodeSearchState } from '../services/match/query/queryCodec';
import { recordEngagement } from '../services/productEngagementService';
import { getRuIngredientDisplayName } from '../services/ruIngredientNames';
import { useAppStore } from '../store';
import { countForm } from '../utils/ruCount';

const GOAL_TILE: Tile[] = ['sky', 'sage', 'peach', 'lilac', 'sand', 'rose'];
const GOALS_FIRST = 6;
const RAIL = 12;
const FOUND = 24;

/** Вернулись из карточки — раздел стоит там же. Зашли заново — с начала. */
let seen: { top: Record<string, number>; allGoals: boolean } = { top: {}, allGoals: false };

/** Строка списка: рисунок роли, имя и одна фраза; у активов ещё сердечко. */
function Line({
  art,
  title,
  text,
  onClick,
  testId,
  card,
}: {
  art: ReactNode;
  title: string;
  text?: string;
  onClick: () => void;
  testId?: string;
  card?: IngredientCard;
}) {
  const heart = card && isKeyActive(card);
  return (
    <div className="bg-surface border-border-main flex items-center rounded-3xl border">
      <button
        type="button"
        data-no-press
        data-testid={testId}
        onClick={onClick}
        className="flex min-w-0 flex-1 items-center gap-3.5 p-2.5 text-left"
      >
        {art}
        <span className="min-w-0 flex-1">
          <span className="text-text-primary line-clamp-2 text-[16px] leading-tight font-semibold [overflow-wrap:anywhere]">
            {title}
          </span>
          {text && (
            <span className="text-text-secondary mt-0.5 line-clamp-2 text-[14px] leading-snug">
              {text}
            </span>
          )}
        </span>
        {!heart && <ChevronRight size={18} className="text-text-tertiary shrink-0" aria-hidden />}
      </button>
      {heart && <FavoriteActiveButton card={card} className="mr-1.5" />}
    </div>
  );
}

/** Подбор, в котором уже включены избранные активы. */
const favoritesSearch = (cards: readonly IngredientCard[]): string => {
  const facets = {
    ...parseMatchQuery('', []),
    ingredients: cards.map(({ id }) => id),
    explicit: ['ingredients' as const],
  };
  return `/match?${new URLSearchParams(encodeSearchState(facets, 'relevance')).toString()}`;
};

const Art = ({ role }: { role: Role }) => <RoleArt role={role} className="h-16 w-16 rounded-2xl" />;

/** Ответ на запрос: наши карточки, реестр, марки и средства. */
function Found({ cards, query }: { cards: IngredientCard[]; query: string }) {
  const { t, lang } = useTranslation(useAppStore((s) => s.profile.language));
  const navigate = useNavigate();
  const [db, setDb] = useState<MatchDb | null>(null);
  const [dbFailed, setDbFailed] = useState(false);
  const [registry, setRegistry] = useState<{
    query: string;
    found: { name: string; role: Role }[];
  } | null>(null);

  useEffect(() => {
    let alive = true;
    loadProductDb()
      .then((loaded) => alive && setDb(loaded))
      .catch(() => alive && setDbFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    const done = (found: { name: string; role: Role }[]) => alive && setRegistry({ query, found });
    searchIngredientFuzzy(query, FOUND).then(
      (hits) => done(hits.map((hit) => ({ name: hit.name, role: plainRole(hit.name, hit) }))),
      () => done([]),
    );
    return () => {
      alive = false;
    };
  }, [query]);

  const own = useMemo(() => findCards(cards, query).slice(0, FOUND), [cards, query]);
  const rest = useMemo(() => {
    const known = new Set(own.flatMap(({ names }) => names));
    return (registry?.query === query ? registry.found : [])
      .filter(({ name }) => !known.has(name.toLowerCase()))
      .slice(0, FOUND - own.length);
  }, [own, registry, query]);
  const brands = useMemo(() => (db ? suggestBrands(db.products, query, 3) : []), [db, query]);
  const products = useMemo(
    () => (db ? suggestCatalogProducts(db.products, query, 4) : []),
    [db, query],
  );

  const open = (name: string) => {
    noteTopics('search', [ingredientTopic(name)]);
    navigate(`/ingredient/${encodeURIComponent(name)}`);
  };
  // Каталог грузится дольше реестра: до него «ничего не найдено» говорить рано.
  const searching = registry?.query !== query || (!db && !dbFailed);
  const nothing = !searching && own.length + rest.length + brands.length + products.length === 0;

  if (nothing)
    return (
      <div className="px-4 pt-12 text-center" data-testid="search-empty">
        <p className="text-text-primary text-[18px] font-bold">{t('common.nothingFound')}</p>
        <p className="text-text-secondary mt-1.5 text-[15px]">{t('search.emptyDesc')}</p>
      </div>
    );
  return (
    <div className="space-y-8">
      {own.length + rest.length > 0 && (
        <section className="space-y-2.5" data-testid="search-results">
          {own.map((card) => (
            <Line
              key={card.id}
              testId="ingredient-line"
              art={<Art role={card.role} />}
              title={card.name}
              text={card.what}
              card={card}
              onClick={() => open(card.id)}
            />
          ))}
          {rest.map(({ name, role }) => (
            <Line
              key={name}
              testId="ingredient-line"
              art={<Art role={role} />}
              title={(lang === 'ru' && getRuIngredientDisplayName(name.toLowerCase())) || name}
              text={String(t(`ingredientCard.role.${role}`))}
              onClick={() => open(name)}
            />
          ))}
        </section>
      )}
      {searching && own.length + rest.length === 0 && (
        <Loader2 size={24} className="text-primary mx-auto my-10 animate-spin" aria-hidden />
      )}
      {brands.length > 0 && (
        <section className="space-y-2.5" data-testid="search-brands-section">
          <SectionTitle>{t('home.brandsGroup')}</SectionTitle>
          {brands.map(({ brand }) => (
            <Line
              key={brand.slug}
              art={
                <span className="bg-primary-soft text-primary flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-[15px] font-bold">
                  {brandInitials(brand.name)}
                </span>
              }
              title={brand.name}
              onClick={() => {
                noteTopics('search', [brandTopic(brand.name)]);
                navigate(`/brand/${brand.slug}`);
              }}
            />
          ))}
        </section>
      )}
      {products.length > 0 && (
        <section className="space-y-2.5" data-testid="search-products-section">
          <SectionTitle>{t('home.productsGroup')}</SectionTitle>
          {products.map(({ product }) => (
            <Line
              key={product.i}
              art={
                <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white">
                  <ProductImage
                    src={product.img ?? ''}
                    alt=""
                    name={product.n}
                    brand={product.b}
                    category={product.c[0]}
                  />
                </span>
              }
              title={product.n}
              text={canonicalBrandOf(product)}
              onClick={() => {
                recordEngagement(product.i, 'card_view', product.b);
                navigate(`/product/${encodeURIComponent(product.i)}`);
              }}
            />
          ))}
        </section>
      )}
    </div>
  );
}

/** «Компоненты»: справочник, который можно листать, а не только искать по слову. */
export function SearchScreen() {
  const profile = useAppStore((s) => s.profile);
  const { t, lang } = useTranslation(profile.language);
  const navigate = useNavigate();
  const goBack = useGoBack();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  // Проверка косметички присылает запрос в состоянии, пересланные ссылки — в адресе.
  const given = (location.state as { query?: string } | null)?.query;
  const query = (params.get('q') ?? given ?? '').trim();
  const goal = CARE_GOALS.find((id) => id === params.get('goal'));
  const role = ROLES.find((id) => id === params.get('role'));
  const [text, setText] = useState(query);
  const screen = useRef<HTMLDivElement>(null);
  const navigationType = useNavigationType();
  useState(() => {
    if (navigationType !== 'POP') seen = { top: {}, allGoals: false };
  });
  const [allGoals, setAllGoals] = useState(seen.allGoals);

  const show = useCallback(
    (next: { q?: string; goal?: CareGoal; role?: Role }) =>
      setParams(
        Object.fromEntries(Object.entries(next).filter((entry) => entry[1])) as Record<
          string,
          string
        >,
        { replace: true, state: null },
      ),
    [setParams],
  );
  useEffect(() => {
    if (text.trim() === query) return;
    const timer = setTimeout(() => show({ q: text.trim() }), 200);
    return () => clearTimeout(timer);
  }, [text, query, show]);

  const [cards, setCards] = useState<IngredientCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    listIngredientCards(lang).then(
      (list) => alive && setCards(list),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [lang]);

  const list = goal ?? role ?? '';
  const ready = Boolean(cards);
  useLayoutEffect(() => {
    if (ready && screen.current) screen.current.scrollTop = seen.top[list] ?? 0;
  }, [list, ready]);
  const openList = (next: { goal?: CareGoal; role?: Role }) => {
    delete seen.top[next.goal ?? next.role ?? ''];
    show(next);
  };

  const actives = useMemo(() => (cards ?? []).filter(isActiveCard), [cards]);
  const chosenActives = useFavoriteActives((s) => s.list);
  const favorites = useMemo(
    () => chosenActives.flatMap(({ id }) => actives.find((card) => card.id === id) ?? []),
    [chosenActives, actives],
  );
  const mine = useMemo(
    () => new Set((profile.concerns ?? []).flatMap((concern) => CONCERN_GOALS[concern] ?? [])),
    [profile.concerns],
  );
  const goals = useMemo(
    () =>
      CARE_GOALS.map((id) => ({
        id,
        mine: mine.has(id),
        count: actives.filter((card) => card.goals.includes(id)).length,
      }))
        .filter(({ count }) => count > 0)
        .sort((a, b) => Number(b.mine) - Number(a.mine)),
    [actives, mine],
  );
  /** Каждый день другой, чаще из того, что нужно этой коже. */
  const ofDay = useMemo(() => {
    const day = new Date().toDateString();
    const rank = (card: IngredientCard) =>
      chance(day, card.id) + (card.goals.some((id) => mine.has(id)) ? 0.15 : 0);
    return [...actives].sort((a, b) => rank(b) - rank(a))[0];
  }, [actives, mine]);

  const open = (card: IngredientCard) => navigate(`/ingredient/${encodeURIComponent(card.id)}`);
  const unit = (count: number) =>
    `${count} ${countForm(count, t('search.countForms') as unknown as [string, string, string], lang)}`;

  const chosen = goal
    ? {
        title: t(`ingredientCard.goal.${goal}`),
        fits: (card: IngredientCard) => card.goals.includes(goal),
      }
    : role
      ? {
          title: t(`ingredientCard.group.${role}`),
          fits: (card: IngredientCard) => card.role === role,
        }
      : null;

  return (
    <div
      ref={screen}
      onScroll={(event) => {
        if (ready && query.length < 2) seen.top[list] = event.currentTarget.scrollTop;
      }}
      className="bg-background scroll-stable flex min-h-0 flex-1 flex-col overflow-y-auto pb-10"
      data-testid="components-screen"
    >
      <ScreenHeader
        title={t('search.title')}
        subtitle={t('search.subtitle')}
        onBack={chosen ? () => show({}) : goBack}
      >
        <div className="relative mt-4">
          <Search
            size={18}
            className="text-text-tertiary pointer-events-none absolute top-1/2 left-4 -translate-y-1/2"
            aria-hidden
          />
          <input
            type="text"
            inputMode="search"
            enterKeyHint="search"
            data-testid="components-search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={String(t('search.placeholder'))}
            aria-label={String(t('search.placeholder'))}
            className="bg-surface border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary h-12 w-full rounded-2xl border pr-11 pl-11 text-[16px] outline-none"
          />
          {text && (
            <button
              type="button"
              aria-label={String(t('common.clear'))}
              onClick={() => {
                setText('');
                show({});
              }}
              className="text-text-tertiary absolute top-1/2 right-0.5 flex h-11 w-11 -translate-y-1/2 items-center justify-center"
            >
              <X size={17} aria-hidden />
            </button>
          )}
        </div>
      </ScreenHeader>

      <div className="mx-auto w-full max-w-5xl px-5 pt-3">
        {query.length > 1 ? (
          <Found cards={cards ?? []} query={query} />
        ) : failed ? (
          <p className="text-text-secondary py-16 text-center text-[15px]">{t('match.error')}</p>
        ) : !cards ? (
          <div className="space-y-4" aria-busy>
            <div className="bg-surface-secondary h-32 animate-pulse rounded-3xl" />
            <div className="bg-surface-secondary h-56 animate-pulse rounded-3xl" />
          </div>
        ) : chosen ? (
          <section className="space-y-2.5" data-testid="components-list">
            <div className="bg-primary-soft border-primary mb-4 flex h-13 items-center rounded-2xl border pl-4">
              <p className="text-text-primary min-w-0 flex-1 truncate text-[15px] font-semibold">
                {chosen.title}
                <span className="text-text-secondary font-normal">
                  {' · '}
                  {unit(actives.filter(chosen.fits).length)}
                </span>
              </p>
              <button
                type="button"
                data-testid="components-reset"
                aria-label={String(t('search.reset'))}
                onClick={() => show({})}
                className="text-primary flex h-12 w-12 items-center justify-center"
              >
                <X size={18} aria-hidden />
              </button>
            </div>
            <div className="grid gap-2.5 lg:grid-cols-2">
              {actives.filter(chosen.fits).map((card) => (
                <Line
                  key={card.id}
                  testId="ingredient-line"
                  art={<Art role={card.role} />}
                  title={card.name}
                  text={card.what}
                  card={card}
                  onClick={() => open(card)}
                />
              ))}
            </div>
          </section>
        ) : (
          <div className="space-y-9">
            {ofDay && (
              <button
                type="button"
                data-testid="component-of-day"
                onClick={() => open(ofDay)}
                className="bg-surface border-border-light flex w-full items-stretch overflow-hidden rounded-[28px] border text-left"
              >
                <RoleArt role={ofDay.role} className="w-32" />
                <span className="min-w-0 flex-1 p-4">
                  <span className="text-text-secondary block text-[13px]">{t('search.day')}</span>
                  <span className="text-text-primary mt-0.5 line-clamp-2 font-serif text-[21px] leading-tight font-bold">
                    {ofDay.name}
                  </span>
                  <span className="text-text-secondary mt-1.5 line-clamp-3 text-[14px] leading-snug">
                    {ofDay.what}
                  </span>
                </span>
              </button>
            )}

            {favorites.length > 0 && (
              <section className="space-y-3" data-testid="components-favorites">
                <SectionTitle
                  action={t('favoriteActives.products')}
                  onAction={() => navigate(favoritesSearch(favorites))}
                  testId="components-favorites-products"
                >
                  {t('favoriteActives.title')}
                </SectionTitle>
                <div className="no-scrollbar -mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1">
                  {favorites.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      data-testid="component-favorite"
                      onClick={() => open(card)}
                      className="bg-tile-rose text-text-primary flex min-h-12 shrink-0 items-center gap-2 rounded-full pr-5 pl-1.5 text-[15px] font-semibold"
                    >
                      <RoleArt role={card.role} className="h-9 w-9 rounded-full" />
                      {card.name}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className="space-y-3">
              <SectionTitle>{t('search.byGoal')}</SectionTitle>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {(allGoals ? goals : goals.slice(0, GOALS_FIRST)).map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`components-goal-${item.id}`}
                    onClick={() => openList({ goal: item.id })}
                    className={clsx(
                      'flex min-h-21 flex-col justify-between rounded-3xl p-4 text-left',
                      TILE[GOAL_TILE[index % GOAL_TILE.length]],
                    )}
                  >
                    <span className="text-text-primary text-[16px] leading-tight font-semibold">
                      {t(`ingredientCard.goal.${item.id}`)}
                    </span>
                    <span className="text-text-secondary mt-2 text-[13px]">
                      {item.mine ? t('search.yourGoal') : unit(item.count)}
                    </span>
                  </button>
                ))}
              </div>
              {!allGoals && goals.length > GOALS_FIRST && (
                <button
                  type="button"
                  data-testid="components-more-goals"
                  onClick={() => {
                    seen.allGoals = true;
                    setAllGoals(true);
                  }}
                  className="text-primary flex min-h-11 items-center gap-1.5 text-[15px] font-semibold"
                >
                  {t('search.moreGoals')}
                  <ArrowRight size={16} aria-hidden />
                </button>
              )}
            </section>

            {ACTIVE_ROLES.map((id) => {
              const list = actives.filter((card) => card.role === id);
              if (list.length === 0) return null;
              const day = new Date().toDateString();
              const shown = [...list]
                .sort((a, b) => chance(day, a.id) - chance(day, b.id))
                .slice(0, RAIL);
              return (
                <section key={id} className="space-y-3" data-testid={`components-rail-${id}`}>
                  <SectionTitle
                    action={list.length > 3 ? t('search.all') : undefined}
                    onAction={() => openList({ role: id })}
                    testId={`components-all-${id}`}
                  >
                    {t(`ingredientCard.group.${id}`)}
                  </SectionTitle>
                  <div className="no-scrollbar -mx-5 flex items-stretch gap-3 overflow-x-auto px-5 pb-1">
                    {shown.map((card) => (
                      <button
                        key={card.id}
                        type="button"
                        data-testid="component-tile"
                        onClick={() => open(card)}
                        className="bg-surface border-border-main flex w-38 shrink-0 flex-col overflow-hidden rounded-3xl border text-left"
                      >
                        <RoleArt role={card.role} className="h-24 w-full" />
                        <span className="flex flex-1 flex-col p-3">
                          <span className="text-text-primary line-clamp-2 text-[15px] leading-tight font-semibold [overflow-wrap:anywhere] hyphens-auto">
                            {card.name}
                          </span>
                          <span className="text-text-secondary mt-1 line-clamp-2 text-[13px] leading-snug">
                            {card.goals
                              .slice(0, 2)
                              .map((item) => t(`ingredientCard.goal.${item}`))
                              .join(', ')}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
