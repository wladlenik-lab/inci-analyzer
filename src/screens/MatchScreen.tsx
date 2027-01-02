/**
 * MatchScreen — «Мэтч»: подбор средства и сборка рутины.
 *
 * Два режима, и оба начинаются с того, что человек умеет ответить сразу:
 *  - «Подобрать»: тип средства → бюджет → (по желанию) цель → выдача. Строка
 *    «опишите словами» живёт внутри выдачи как уточнение, а не как отдельный
 *    режим: это тот же движок (parseMatchQuery → searchProducts → refineQuery).
 *  - «Уход целиком»: до двух целей → лента средств на каждый шаг утра и вечера →
 *    выбранное уходит в набор косметички.
 *
 * Что было и сломалось (фидбек 05.10.2026): режимов было четыре, «Найти средство»
 * для лица перескакивало в «Подобрать за меня», а тот перебирал только 12
 * курастных позиций и отвечал пустотой, как только их цены выходили из
 * семидневного коридора. Один источник ранжирования закрывает обе проблемы:
 * пустой раздел — это больше не цена, которую мы не успели перепроверить.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Heart, Scale } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';
import { useTabReselect } from '../hooks/useTabReselect';
import { useAppStore } from '../store';
import { concernsToGoals } from '../store/appStore';
import { useShallow } from 'zustand/react/shallow';
import { useTranslation } from '../i18n';
import { loadProductDb, ALL_CATEGORIES, type MatchDb } from '../services/match/productDb';
import { matchProductType, phaseToTimeOfDay, toBagItem } from '../services/match/routineBuilder';
import { countMatches, recommendable } from '../services/match/query/searchProducts';
import { decodeSearchState } from '../services/match/query/queryCodec';
import { mergeTypedQuery } from '../services/match/query/refineQuery';
import { parseMatchQuery } from '../services/match/query/parseMatchQuery';
import type { ExplicitFacet, MatchQueryFacets } from '../services/match/query/parseMatchQuery';
import {
  readShoppingPreferences,
  readExplicitBudget,
  saveShoppingPreferences,
} from '../services/match/shoppingPreferences';
import { copyProductTitle } from '../services/match/clipboard';
import { priceClassFromBudget } from '../services/match/productsCompile';
import { formatRub } from '../services/match/priceGuide';
import { routineSession, type RoutinePicked } from '../hooks/useRoutineShelves';
import { SHELF_KINDS, type ExfoliantKind, type ShelfKind } from '../services/match/shelves';
import { useWishlistStore } from '../services/match/wishlistStore';
import { ALL_GOALS, MAX_GOALS_PER_CARD, validateGoalCombo } from '../data/goalSynergy';
import type { CosmeticGoal, ProductType } from '../types';
import type { HairSubCategory, MatchCategoryId } from '../services/match/productsCompile';
import type { MatchProduct, MatchProfileContext } from '../services/match/types';
import { profileGoalForCategory, toMatchProfileContext } from '../services/match/profileContext';
import type { GoalResult } from '../services/match/goalEngine';
import type { MatchGoalId } from '../services/match/faceTypes';
import { MatchFinder } from '../components/match/MatchFinder';
import { MatchSearch } from '../components/match/MatchSearch';
import { CompareTray } from '../components/match/CompareTray';
import { RoutinePicks } from '../components/match/RoutinePicks';
import { ForYou } from '../components/match/ForYou';
import { useInterest } from '../services/interest/interestStore';
import { noteTopics, queryTopics } from '../services/interest/topics';
import { catalogActives, personalOrder } from '../services/match/recommend';
import { interestSignals } from '../services/match/interestSignals';
import { IconButton, PrimaryButton, ScreenHeader, Segmented } from '../components/ui';
import { AnswerCard } from '../components/ui/AnswerCard';
import { AddToBagDestination, type BagDestination } from '../components/routine';
import { resolveCardDisplayName } from '../components/routine/planUtils';
import { reportUnmatchedSearch } from '../services/productQueueService';
import { flushEngagement, recordEngagement } from '../services/productEngagementService';
import { copyToClipboard } from '../services/telegram/miniApp';

type Mode = 'find' | 'routine';

/**
 * Что человек попросил положить в косметичку. Адресат (карточка и время суток)
 * он выбирает в шторке `AddToBagDestination`, а не получает молча активную
 * папку: «добавил крем и умывалку» означало, что они осели в той карточке,
 * которая была открыта в последний раз (фидбек 07.10.2026).
 */
type BagRequest =
  | {
      kind: 'product';
      /** Тип средства и фаза по умолчанию — из карточки результата или из шага. */
      product: MatchProduct;
      productType: ProductType;
      defaultTimeOfDay: 'am' | 'pm' | 'both';
    }
  /** Уход переносится целиком: время суток каждому шагу известно. */
  | { kind: 'routine'; picked: RoutinePicked[]; done: () => void };

const MAX_COMPARE = 3;
const MAX_ROUTINE_GOALS = MAX_GOALS_PER_CARD;

/** Цели из адреса: вернулись из карточки средства — ленты ухода на месте. */
const goalsFromUrl = (params: URLSearchParams): CosmeticGoal[] => {
  const asked = (params.get('routine') ?? '').split(',');
  const goals = ALL_GOALS.filter((goal) => asked.includes(goal)).slice(0, MAX_ROUTINE_GOALS);
  return validateGoalCombo(goals).valid ? goals : [];
};

export function MatchScreen() {
  const {
    profile,
    cosmeticBag,
    scenarios,
    activeScenarioId,
    isAuthenticated,
    addItemToCard,
    createScenario,
    setCardGoals,
    addToast,
  } = useAppStore(
    useShallow((s) => ({
      profile: s.profile,
      cosmeticBag: s.cosmeticBag,
      scenarios: s.scenarios,
      activeScenarioId: s.activeScenarioId,
      isAuthenticated: s.isAuthenticated,
      addItemToCard: s.addItemToCard,
      createScenario: s.createScenario,
      setCardGoals: s.setCardGoals,
      addToast: s.addToast,
    })),
  );
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const wishlist = useWishlistStore();
  const refreshWishlist = useWishlistStore((s) => s.refreshFromCatalog);

  const [db, setDb] = useState<MatchDb | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [mode, setMode] = useState<Mode>(() =>
    goalsFromUrl(searchParams).length > 0 ? 'routine' : 'find',
  );
  /**
   * Ссылка открывает готовую выдачу, а не шаг выбора: перезагрузка или
   * пересланная ссылка обязаны вернуть тот же ответ (это и есть обещание
   * кнопки «поделиться» в строке уточнения).
   */
  const [started, setStarted] = useState(() =>
    Boolean(decodeSearchState(searchParams, () => undefined)),
  );
  /** MatchSearch читает начальное состояние один раз при монтаже, поэтому
   *  каждый новый выбор должен монтировать его заново. */
  const [searchNonce, setSearchNonce] = useState(0);

  const [category, setCategory] = useState<MatchCategoryId | null>(null);
  /** Шаг ухода за волосами или вид отшелушивания внутри категории. */
  const [kind, setKind] = useState<ShelfKind | null>(null);
  /** Сколько рублей готовы потратить; `null` — не важно. */
  const [budget, setBudget] = useState<number | null>(() => readExplicitBudget() ?? null);
  const [goals, setGoals] = useState<MatchGoalId[]>([]);
  /** Фаза «опишите словами» на шаге выбора: необязательная, но равноправная. */
  const [phrase, setPhrase] = useState('');
  const [initialFacets, setInitialFacets] = useState<MatchQueryFacets | null>(null);

  const [compared, setCompared] = useState<GoalResult[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [routineGoals, setRoutineGoals] = useState<CosmeticGoal[]>(() => {
    const asked = goalsFromUrl(searchParams);
    if (asked.length > 0) return asked;
    const known = concernsToGoals(profile.concerns).slice(0, MAX_ROUTINE_GOALS);
    return validateGoalCombo(known).valid ? known : known.slice(0, 1);
  });
  const routineOpen = mode === 'routine' && goalsFromUrl(searchParams).length > 0;
  const scroller = useRef<HTMLDivElement>(null);
  /** Открытая шторка «Куда добавить?» — запрос человека, ещё не записанный. */
  const [bagRequest, setBagRequest] = useState<BagRequest | null>(null);

  // Снимок памяти на один заход: порядок не должен меняться, пока человек листает.
  const personal = useMemo(
    () =>
      db
        ? personalOrder(
            db,
            useInterest.getState().products,
            new Date(),
            interestSignals(catalogActives(db)),
          )
        : undefined,
    [db, searchNonce], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const matchProfile = useMemo<MatchProfileContext>(
    () => ({ ...toMatchProfileContext(profile), personal }),
    [profile, personal],
  );
  // «Уже есть» по ВСЕМ наборам: средство, положенное в «Волосы», не должно
  // предлагаться заново, когда открыт «Основной».
  const owned = useMemo(
    () => scenarios.flatMap((sc) => (sc.id === activeScenarioId ? cosmeticBag : sc.items)),
    [scenarios, activeScenarioId, cosmeticBag],
  );
  const bagIds = useMemo(
    () => new Set(owned.flatMap((item) => item.catalogProductId ?? [])),
    [owned],
  );

  useEffect(() => {
    let alive = true;
    loadProductDb()
      .then((loaded) => {
        if (alive) setDb(loaded);
      })
      .catch((err) => {
        if (import.meta.env.DEV) console.error('match: db load failed', err);
        if (alive) setLoadError(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Reconcile saved wishlist snapshots with the live catalog: refresh changed
  // versions and mark missing products stale instead of silently trusting them.
  useEffect(() => {
    if (db) refreshWishlist(db.products);
  }, [db, refreshWishlist]);

  /**
   * Счётчик отклика уходит на сервер, когда человек заходит в «Мэтч"
   * авторизованным. Место не случайно: `flushProductQueue` живёт в appStore,
   * а этот поток целиком порождается здесь — и гостевые события переживают
   * логин в localStorage ровно до первого визита.
   */
  useEffect(() => {
    if (!isAuthenticated) return;
    void flushEngagement();
  }, [isAuthenticated]);

  /** Сколько средств категории подбор реально может показать. */
  const counts = useMemo(() => {
    const out = {} as Record<MatchCategoryId, number>;
    if (!db) return out;
    for (const c of ALL_CATEGORIES) {
      // Обещание обязано совпадать с выдачей: считаем то, что подбор реально
      // может показать (без декоративки, ароматов и ниже порога качества), а не
      // всё, что лежит в категории.
      out[c] = recommendable(db.byCategory.get(c) ?? [], matchProfile).eligible.length;
    }
    return out;
  }, [db, matchProfile]);

  const selectCategory = useCallback(
    (next: MatchCategoryId, nextKind: ShelfKind | null = null) => {
      setCategory(next);
      setKind(nextKind);
      setGoals(profileGoalForCategory(profile, next));
    },
    [profile],
  );

  const toggleGoal = useCallback((goal: MatchGoalId) => {
    setGoals((prev) => (prev.includes(goal) ? [] : [goal]));
  }, []);

  /**
   * Выбор на первом экране → фасеты поиска. Явно выбранное помечается `explicit`,
   * чтобы лестница ослабления не снимала молча то, что человек выбрал руками.
   */
  const facetsFor = useCallback(
    (chosenKind: ShelfKind | null): MatchQueryFacets => {
      const explicit: ExplicitFacet[] = [];
      if (category) explicit.push('category');
      // «Не важно» (null) — не фильтр: помечать его явным нельзя, иначе лестница
      // ослабления обязана была бы отрапортовать о снятии того, что снимали не мы.
      if (budget !== null) explicit.push('priceClass');
      if (goals.length) explicit.push('goals');
      if (chosenKind) explicit.push(category === 'hair' ? 'hairSub' : 'exfoliant');
      return {
        raw: '',
        lang: profile.language === 'en' ? 'en' : 'ru',
        category: category ?? undefined,
        makeupRemover: false,
        eyeOnly: false,
        goals,
        traits: [],
        ingredients: [],
        textTerms: [],
        pregnancySafe: false,
        explicit,
        ...(chosenKind && category === 'hair' ? { hairSub: chosenKind as HairSubCategory } : {}),
        ...(chosenKind && category === 'exfoliant'
          ? { exfoliant: chosenKind as ExfoliantKind }
          : {}),
        ...(budget !== null
          ? { priceClass: priceClassFromBudget(budget), statedBudget: budget }
          : {}),
      };
    },
    [category, budget, goals, profile.language],
  );

  /** Числа на кнопке и подразделах считает тот же поиск, что и выдача. */
  const entryCounts = useMemo(() => {
    const kindCounts: Partial<Record<ShelfKind, number>> = {};
    if (!db || !category) return { found: 0, kindCounts };
    const shelf = db.byCategory.get(category) ?? [];
    const count = (id: ShelfKind | null) => countMatches(shelf, facetsFor(id), matchProfile);
    for (const id of SHELF_KINDS[category] ?? []) kindCounts[id] = count(id);
    return { found: count(kind), kindCounts };
  }, [db, category, kind, facetsFor, matchProfile]);

  const startFind = useCallback(() => {
    const typed = phrase.trim();
    if (!category && !typed) return;
    const chosen = { ...facetsFor(kind), raw: typed };
    // Фраза разбирается тем же движком, что и уточнение в выдаче, и только
    // потом дополняет то, что выбрано руками: «с ниацинамидом» не должно
    // превращать подборку кремов в список шампуней.
    const facets =
      typed && db ? mergeTypedQuery(parseMatchQuery(typed, db.products), chosen) : chosen;
    setInitialFacets(facets);
    noteTopics('search', queryTopics(facets));
    saveShoppingPreferences(
      budget === null ? null : priceClassFromBudget(budget),
      readShoppingPreferences().retailers,
      budget,
    );
    setSearchNonce((n) => n + 1);
    setStarted(true);
  }, [category, kind, budget, phrase, db, facetsFor]);

  /** Выдача → шаг выбора. Адрес чистим, иначе перезагрузка вернёт в выдачу. */
  const exitFind = useCallback(() => {
    setStarted(false);
    setInitialFacets(null);
    setSearchParams({}, { replace: true });
  }, [setSearchParams]);

  /**
   * Смена вкладки обязана быть предсказуемой: «Подобрать» — это всегда шаг
   * выбора (иначе возврат из рутины показывал бы пустую строку уточнения без
   * контекста), а уход в рутину чистит адрес, чтобы расшаренная ссылка не
   * «возвращала» выдачу, когда человек её уже закрыл.
   */
  const switchMode = useCallback(
    (next: Mode) => {
      setMode(next);
      setSearchParams({}, { replace: true });
      if (next === 'find') {
        setStarted(false);
        setInitialFacets(null);
      }
    },
    [setSearchParams],
  );

  const handleToggleWishlist = useCallback(
    (r: GoalResult) => {
      if (wishlist.hasInWishlist(r.product.i)) {
        wishlist.removeFromWishlist(r.product.i);
      } else {
        wishlist.addToWishlist(r.product);
        recordEngagement(r.product.i, 'wishlist', r.product.b);
      }
    },
    [wishlist],
  );

  const toggleCompare = useCallback((r: GoalResult) => {
    setCompared((prev) => {
      if (prev.some((x) => x.product.i === r.product.i))
        return prev.filter((x) => x.product.i !== r.product.i);
      if (prev.length >= MAX_COMPARE) return prev;
      recordEngagement(r.product.i, 'compare', r.product.b);
      return [...prev, r];
    });
  }, []);

  const comparePair = useCallback((anchor: GoalResult, other: GoalResult) => {
    setCompared([anchor, other]);
    setCompareOpen(true);
  }, []);

  /** Подробное сравнение — тот же экран и движок, что у Истории. */
  const openDeepCompare = useCallback(() => {
    if (compared.length !== 2) return;
    const q = new URLSearchParams({
      src: 'match',
      a: compared[0].product.i,
      b: compared[1].product.i,
    });
    navigate(`/compare?${q.toString()}`);
  }, [compared, navigate]);

  const handleShare = useCallback(
    async (url: string) => {
      const ok = await copyToClipboard(url);
      addToast(
        String(t(ok ? 'match.search.shareCopied' : 'match.search.shareFailed')),
        ok ? 'success' : 'error',
      );
    },
    [addToast, t],
  );

  /**
   * Кнопка «в косметичку» больше не пишет молча в открытую карточку: сначала
   * спрашиваем адресат (шторка `AddToBagDestination`), затем кладём именно туда.
   */
  const addProductToBag = useCallback(
    (product: MatchProduct, type: ProductType, timeOfDay?: 'am' | 'pm' | 'both') => {
      if (bagIds.has(product.i)) return;
      setBagRequest({
        kind: 'product',
        product,
        productType: type,
        defaultTimeOfDay: timeOfDay ?? (type === 'spf' ? 'am' : 'both'),
      });
    },
    [bagIds],
  );

  const handleAddToBag = useCallback(
    (r: GoalResult) => addProductToBag(r.product, matchProductType(r.product)),
    [addProductToBag],
  );

  /**
   * «Скопировать название» — единственная дорога к покупке, которая осталась
   * честной: ссылок и цен у 1413 карточек нет, а тост обязан сказать, что
   * именно уехало в буфер, иначе человек проверяет на глаз, та ли строка.
   */
  const handleCopyProduct = useCallback(
    async (product: MatchProduct) => {
      const { ok, text } = await copyProductTitle(product, profile.language);
      if (ok) recordEngagement(product.i, 'copy_name', product.b);
      addToast(
        String(t(ok ? 'match.search.copied' : 'match.search.copyFailed', { title: text })),
        ok ? 'success' : 'error',
      );
    },
    [profile.language, addToast, t],
  );

  // ── Routine ──
  const toggleRoutineGoal = useCallback((g: CosmeticGoal) => {
    setRoutineGoals((prev) => {
      if (prev.includes(g)) return prev.filter((x) => x !== g);
      if (prev.length >= MAX_ROUTINE_GOALS) return prev;
      return [...prev, g];
    });
  }, []);

  const startRoutine = useCallback(() => {
    routineSession.scroll = 0;
    setSearchParams({ routine: routineGoals.join(',') }, { replace: true });
  }, [routineGoals, setSearchParams]);

  /** Адресат: существующая карточка по id либо новая с выбранным именем.
   *  Имя возвращается вместе с id — тост обязан назвать ту карточку, куда
   *  средство реально легло, а не ту, что была открыта до клика. */
  const resolveTargetCard = useCallback(
    (dest: BagDestination, goalsOfNewCard: CosmeticGoal[]) => {
      if (dest.cardId) {
        const card = scenarios.find((s) => s.id === dest.cardId);
        return { id: dest.cardId, name: card ? resolveCardDisplayName(t, card.name) : '' };
      }
      const name = dest.newCardName.trim() || String(t('cosmeticBag.scenarios.untitledCard'));
      return { id: createScenario(name, goalsOfNewCard), name: resolveCardDisplayName(t, name) };
    },
    [scenarios, createScenario, t],
  );

  const handleDestinationConfirm = useCallback(
    (dest: BagDestination) => {
      if (!bagRequest) return;
      if (bagRequest.kind === 'product') {
        const card = resolveTargetCard(dest, []);
        addItemToCard(
          card.id,
          toBagItem(bagRequest.product, bagRequest.productType, dest.timeOfDay),
        );
        recordEngagement(bagRequest.product.i, 'add_bag', bagRequest.product.b);
        addToast(
          String(t('match.bag.addedTo', { name: bagRequest.product.n, card: card.name })),
          'success',
        );
      } else {
        // Уход переносится как уход: цели нового набора — цели подбора, время суток у
        // каждого шага своё.
        if (dest.cardId) {
          const existing = scenarios.find((scenario) => scenario.id === dest.cardId);
          if (existing) {
            setCardGoals(dest.cardId, [...new Set([...(existing.goals ?? []), ...routineGoals])]);
          }
        }
        const card = resolveTargetCard(dest, routineGoals);
        for (const { product, type, phases } of bagRequest.picked) {
          addItemToCard(card.id, toBagItem(product, type, phaseToTimeOfDay(phases)));
          // «Взяли в уход» — самый сильный из наблюдаемых сигналов: человек
          // обязался мазать это средство, а не просто посмотрел на него.
          recordEngagement(product.i, 'routine_pick', product.b);
        }
        bagRequest.done();
        addToast(String(t('match.routine.addedTo', { card: card.name })), 'success');
      }
      setBagRequest(null);
    },
    [
      bagRequest,
      routineGoals,
      resolveTargetCard,
      scenarios,
      setCardGoals,
      addItemToCard,
      addToast,
      t,
    ],
  );

  /**
   * «Запросить марку»: человек сам назвал бренд, которого в каталоге нет. Это
   * самый ценный сигнал пополнения (админ видит спрос именем, а не догадкой), и
   * он должен быть подписан человеком, а не собран молча в фоне.
   */
  const handleRequestBrand = useCallback(
    (brand: string) => {
      if (!brand.trim()) return;
      reportUnmatchedSearch(brand, brand);
      addToast(String(t('match.search.brandRequested', { brand })), 'success');
    },
    [addToast, t],
  );

  const wishlistIds = useMemo(() => new Set(wishlist.items.map((p) => p.i)), [wishlist.items]);
  const comparedIds = useMemo(() => new Set(compared.map((c) => c.product.i)), [compared]);

  const listProps = {
    wishlistIds,
    comparedIds,
    bagIds,
    onToggleWishlist: handleToggleWishlist,
    onToggleCompare: toggleCompare,
    onAddToBag: handleAddToBag,
    onCopyProduct: handleCopyProduct,
    onViewProduct: (p: MatchProduct) => recordEngagement(p.i, 'card_view', p.b),
    onOpenWishlist: () => navigate('/cosmeticbag?tab=wishlist'),
    wishlistCount: wishlist.items.length,
    language: profile.language,
    t,
  };

  // Готовая выдача и собранный уход занимают экран целиком: сверху только «назад».
  const inside = (mode === 'find' && started) || routineOpen;
  const leaveInside = () => (mode === 'find' ? exitFind() : setSearchParams({}, { replace: true }));
  useTabReselect('/match', () => {
    if (inside) leaveInside();
  });
  const openWishlist = () => navigate('/cosmeticbag?tab=wishlist');

  return (
    <div
      ref={scroller}
      onScroll={(event) => {
        if (routineOpen) routineSession.scroll = event.currentTarget.scrollTop;
      }}
      className="bg-background scroll-stable flex min-h-0 flex-1 flex-col overflow-y-auto pb-8 lg:pb-10"
    >
      <ScreenHeader
        title={t(
          mode === 'routine'
            ? 'match.routine.title'
            : started
              ? 'match.results.title'
              : 'match.title',
        )}
        onBack={inside ? leaveInside : undefined}
        backTestId="match-search-exit"
        actions={
          <>
            <IconButton
              icon={Heart}
              label={t('match.wishlist.title')}
              badge={wishlist.items.length}
              data-testid="match-wishlist-entry"
              onClick={openWishlist}
            />
          </>
        }
      >
        {db && !inside && (
          <Segmented
            className="mt-4"
            label={t('match.mode.label')}
            value={mode}
            onChange={switchMode}
            options={[
              { id: 'find', label: t('match.mode.findShort'), testId: 'match-mode-find' },
              { id: 'routine', label: t('match.mode.routineShort'), testId: 'match-mode-routine' },
            ]}
          />
        )}
      </ScreenHeader>

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col">
        {loadError ? (
          <p className="text-text-secondary m-auto px-6 text-center text-[15px]">
            {t('match.error')}
          </p>
        ) : !db ? (
          <p className="text-text-tertiary m-auto text-[15px]">{t('match.loading')}</p>
        ) : routineOpen ? (
          <RoutinePicks
            db={db}
            goals={routineGoals}
            owned={owned}
            scroller={scroller}
            onAdd={(picked, done) => setBagRequest({ kind: 'routine', picked, done })}
          />
        ) : mode === 'routine' ? (
          <RoutineGoalsPicker
            goals={routineGoals}
            onToggle={toggleRoutineGoal}
            onStart={startRoutine}
            budget={readExplicitBudget() ?? null}
            t={t}
          />
        ) : started ? (
          /**
           * Ссылка или перезагрузка: MatchSearch сам читает состояние из URL,
           * поэтому `initialFacets` здесь может и не быть — важное условие.
           * Требовать его значило бы, что расшаренный ответ открывает шаг
           * выбора, а не выдачу (именно так и было первой версией).
           */
          <MatchSearch
            key={`find:${searchNonce}`}
            products={db.products}
            matchProfile={matchProfile}
            listProps={listProps}
            onComparePair={comparePair}
            onShare={handleShare}
            onRequestBrand={handleRequestBrand}
            initialFacets={initialFacets}
          />
        ) : (
          <div className="px-5 pt-2">
            <MatchFinder
              counts={counts}
              category={category}
              onCategory={(next, nextKind) =>
                next ? selectCategory(next, nextKind) : setCategory(null)
              }
              kind={kind}
              onKind={setKind}
              kindCounts={entryCounts.kindCounts}
              budget={budget}
              onBudget={setBudget}
              found={entryCounts.found}
              goals={goals}
              onToggleGoal={toggleGoal}
              phrase={phrase}
              onPhrase={setPhrase}
              onStart={startFind}
              language={profile.language}
              t={t}
            >
              <ForYou />
            </MatchFinder>
          </div>
        )}
      </div>

      {/* Compare floating button */}
      {compared.length >= 2 && mode === 'find' && (
        <button
          data-testid="match-open-compare"
          onClick={() => setCompareOpen(true)}
          className="bg-primary text-text-on-primary fixed bottom-[calc(var(--tabbar-h)+12px)] left-1/2 z-[45] flex min-h-12 -translate-x-1/2 items-center gap-2 rounded-full px-5 text-[15px] font-semibold whitespace-nowrap shadow-lg"
        >
          <Scale size={17} aria-hidden />
          {t('match.compare.open', { count: compared.length })}
        </button>
      )}

      <CompareTray
        open={compareOpen}
        items={compared}
        language={profile.language}
        onRemove={(id) => setCompared((prev) => prev.filter((x) => x.product.i !== id))}
        onClose={() => setCompareOpen(false)}
        onCopyProduct={handleCopyProduct}
        onDeepCompare={openDeepCompare}
        t={t}
      />

      {/* «Куда добавить?»: карточка-адресат и время суток. Пока шторка открыта,
          ничего в косметичке не меняется — отмена обязана быть безопасной. */}
      {bagRequest && (
        <AddToBagDestination
          subject={
            bagRequest.kind === 'routine'
              ? String(t('match.bag.pick.subjectRoutine'))
              : bagRequest.product.n
          }
          askTimeOfDay={bagRequest.kind === 'product'}
          initialTimeOfDay={bagRequest.kind === 'product' ? bagRequest.defaultTimeOfDay : 'both'}
          defaultNewCardName={
            bagRequest.kind === 'routine' ? String(t('match.routine.cardName')) : ''
          }
          onClose={() => setBagRequest(null)}
          onConfirm={handleDestinationConfirm}
        />
      )}
    </div>
  );
}

/** Компактный выбор целей рутины (до двух, с проверкой сочетания). */
function RoutineGoalsPicker({
  goals,
  onToggle,
  onStart,
  budget,
  t,
}: {
  goals: CosmeticGoal[];
  onToggle: (g: CosmeticGoal) => void;
  onStart: () => void;
  /** Сумма, названная в подборе: показываем, что учтём и её. */
  budget: number | null;
  t: (key: string, params?: Record<string, unknown>) => string;
}) {
  const validation = validateGoalCombo(goals);
  return (
    <div className="space-y-5 px-5 pt-2" data-testid="match-routine-goals">
      <div>
        <h2 className="text-text-primary font-serif text-[24px] leading-tight font-bold">
          {t('match.routine.chooseGoals')}
        </h2>
        <p className="text-text-secondary mt-1.5 text-[15px] leading-snug" aria-live="polite">
          {goals.length > 0 && !validation.valid
            ? String(t(validation.reasonKey))
            : t('match.routine.goalsHint', { max: MAX_ROUTINE_GOALS })}
        </p>
      </div>
      <div className="grid gap-2.5 lg:grid-cols-2">
        {ALL_GOALS.map((g) => (
          <AnswerCard
            key={g}
            testId={`match-rgoal-${g}`}
            title={t(`cosmeticBag.goalCombos.goals.${g}.title`)}
            hint={t(`cosmeticBag.goalCombos.goals.${g}.benefits`)}
            selected={goals.includes(g)}
            multiple
            onClick={() => onToggle(g)}
          />
        ))}
      </div>
      {budget !== null && (
        <p className="text-text-secondary text-[14px]">
          {t('match.budget.perStep', { sum: formatRub(budget) })}
        </p>
      )}
      <div className="bg-background sticky bottom-0 -mx-5 px-5 py-3">
        <PrimaryButton
          data-testid="match-routine-start"
          onClick={onStart}
          disabled={!validation.valid}
        >
          {t('match.routine.start')}
        </PrimaryButton>
      </div>
    </div>
  );
}

export default MatchScreen;
