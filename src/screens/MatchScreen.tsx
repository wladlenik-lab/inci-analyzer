/**
 * MatchScreen — «Мэтч»: подбор средства и сборка рутины.
 *
 * Два режима, и оба начинаются с того, что человек умеет ответить сразу:
 *  - «Подобрать»: тип средства → бюджет → (по желанию) цель → выдача. Строка
 *    «опишите словами» живёт внутри выдачи как уточнение, а не как отдельный
 *    режим: это тот же движок (parseMatchQuery → searchProducts → refineQuery).
 *  - «Собрать рутину»: до двух целей → по одному средству на обязательный шаг →
 *    карточка рутины в косметичке, где её ведает существующий наставник.
 *
 * Что было и сломалось (фидбек 05.10.2026): режимов было четыре, «Найти средство»
 * для лица перескакивало в «Подобрать за меня», а тот перебирал только 12
 * курастных позиций и отвечал пустотой, как только их цены выходили из
 * семидневного коридора. Один источник ранжирования закрывает обе проблемы:
 * пустой раздел — это больше не цена, которую мы не успели перепроверить.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, Heart, Layers, Trophy, Wand2, X } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAppStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { useDialogA11y } from '../hooks';
import { useTranslation } from '../i18n';
import { loadProductDb, ALL_CATEGORIES, type MatchDb } from '../services/match/productDb';
import { matchProductType, phaseToTimeOfDay, toBagItem } from '../services/match/routineBuilder';
import type { RoutineBuildResult } from '../services/match/routineBuilder';
import {
  applySwap,
  buildRoutineDraft,
  clearStepOverride,
  emptySelection,
  primeStepCache,
  rebuildSteps,
  resolveSteps,
  setStepQuery,
  toggleExcluded,
  type ResolvedStep,
  type RoutineSelection,
} from '../services/match/routineProducts';
import { recommendable } from '../services/match/query/searchProducts';
import { decodeSearchState } from '../services/match/query/queryCodec';
import { mergeTypedQuery } from '../services/match/query/refineQuery';
import { parseMatchQuery } from '../services/match/query/parseMatchQuery';
import type { ExplicitFacet, MatchQueryFacets } from '../services/match/query/parseMatchQuery';
import { faceIntentFromProfile } from '../services/match/faceRanking';
import {
  readShoppingPreferences,
  readExplicitPriceClass,
  saveShoppingPreferences,
} from '../services/match/shoppingPreferences';
import { copyProductTitle } from '../services/match/clipboard';
import { budgetCeilingForClass, priceClassLabelKey } from '../services/match/productsCompile';
import { useWishlistStore } from '../services/match/wishlistStore';
import { ALL_GOALS, MAX_GOALS_PER_CARD, validateGoalCombo } from '../data/goalSynergy';
import type { CosmeticGoal, ProductType } from '../types';
import type { BudgetTier } from '../services/match/productsCompile';
import type { MatchCategoryId } from '../services/match/productsCompile';
import type { MatchProduct, MatchProfileContext } from '../services/match/types';
import { profileGoalForCategory, toMatchProfileContext } from '../services/match/profileContext';
import type { GoalResult } from '../services/match/goalEngine';
import type { MatchGoalId } from '../services/match/faceTypes';
import { MatchFinder } from '../components/match/MatchFinder';
import { MatchSearch } from '../components/match/MatchSearch';
import { CompareTray } from '../components/match/CompareTray';
import { RoutineStage } from '../components/match/RoutineStage';
import { TopsAndHypeStage } from '../components/match/TopsAndHypeStage';
import { AddToBagDestination, type BagDestination } from '../components/routine';
import { resolveCardDisplayName } from '../components/routine/planUtils';
import { reportUnmatchedSearch } from '../services/productQueueService';
import { flushEngagement, recordEngagement } from '../services/productEngagementService';
import { copyToClipboard } from '../services/telegram/miniApp';

type Mode = 'find' | 'routine' | 'tops';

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
  /** Рутина переносится целиком: время суток каждому шагу даёт движок. */
  | { kind: 'routine' };

const MAX_COMPARE = 3;
const MAX_ROUTINE_GOALS = MAX_GOALS_PER_CARD;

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
  const [mode, setMode] = useState<Mode>('find');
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
  /** Класс цены вместо рубля: `undefined` — не выбирали, `null` — «любой». */
  const [priceClass, setPriceClass] = useState<BudgetTier | null | undefined>(
    () => readShoppingPreferences().priceClass,
  );
  const [goals, setGoals] = useState<MatchGoalId[]>([]);
  /** Фаза «опишите словами» на шаге выбора: необязательная, но равноправная. */
  const [phrase, setPhrase] = useState('');
  const [initialFacets, setInitialFacets] = useState<MatchQueryFacets | null>(null);

  const [compared, setCompared] = useState<GoalResult[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [showWishlist, setShowWishlist] = useState(false);
  const wishlistDialogRef = useDialogA11y<HTMLDivElement>(showWishlist, () =>
    setShowWishlist(false),
  );

  const [routineGoals, setRoutineGoals] = useState<CosmeticGoal[]>([]);
  const [routineBuild, setRoutineBuild] = useState<RoutineBuildResult | null>(null);
  /** Выбор человека поверх черновика: снятые галочки, замены, запросы по шагам. */
  const [routineSelection, setRoutineSelection] = useState<RoutineSelection>(emptySelection());
  const [includeOptional, setIncludeOptional] = useState(false);
  /** Открытая шторка «Куда добавить?» — запрос человека, ещё не записанный. */
  const [bagRequest, setBagRequest] = useState<BagRequest | null>(null);

  const matchProfile = useMemo<MatchProfileContext>(
    () => toMatchProfileContext(profile),
    [profile],
  );
  const profileRef = useRef(matchProfile);
  profileRef.current = matchProfile;
  const dbRef = useRef(db);

  /**
   * Профиль покупателя: класс цены и магазины переживают перезагрузку и влияют на
   * рутину. Выбор класса на шаге подбора сохраняется сюда же — иначе две
   * половины раздела спорили бы о том, сколько человек готов потратить.
   *
   * `FaceIntent.budget` остаётся в рублях ровно для одного потребителя —
   * курастного ранжировщика, где цена наблюдена. Для каталога рубль мёртв.
   */
  const faceIntent = useMemo(
    () => ({
      ...faceIntentFromProfile(profile),
      retailers: readShoppingPreferences().retailers,
      budget: budgetCeilingForClass(readShoppingPreferences().priceClass),
    }),
    [profile],
  );

  const bagIds = useMemo(() => {
    // «Уже в косметичке» по ВСЕМ карточкам: средство, положенное в «Волосы»,
    // не должно предлагаться заново, когда открыта «Основная».
    const ids = new Set<string>();
    for (const sc of scenarios) {
      const items = sc.id === activeScenarioId ? cosmeticBag : sc.items;
      for (const i of items) if (i.catalogProductId) ids.add(i.catalogProductId);
    }
    return ids;
  }, [scenarios, activeScenarioId, cosmeticBag]);

  useEffect(() => {
    let alive = true;
    loadProductDb()
      .then((loaded) => {
        if (alive) {
          dbRef.current = loaded;
          setDb(loaded);
        }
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
    (next: MatchCategoryId) => {
      setCategory(next);
      setGoals(profileGoalForCategory(profile, next));
    },
    [profile],
  );

  const toggleGoal = useCallback((goal: MatchGoalId) => {
    setGoals((prev) => (prev.includes(goal) ? [] : [goal]));
  }, []);

  /**
   * Шаг подбора → фасеты поиска. Явно выбранные фильтры помечаются `explicit`,
   * чтобы лестница ослабления не снимала молча то, что человек выбрал руками
   *(«бюджет 1500» не превращается в «вот вам люкс, просто дешевле»).
   */
  const startFind = useCallback(() => {
    const typed = phrase.trim();
    if (!category && !typed) return;
    const explicit: ExplicitFacet[] = [];
    if (category) explicit.push('category');
    // «Любой класс» (null) — не фильтр: помечать его явным нельзя, иначе лестница
    // ослабления обязана была бы отрапортовать о снятии того, что снимали не мы.
    if (priceClass != null) explicit.push('priceClass');
    if (goals.length) explicit.push('goals');
    const chosen: MatchQueryFacets = {
      raw: typed,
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
      ...(priceClass != null ? { priceClass } : {}),
    };
    // Фраза разбирается тем же движком, что и уточнение в выдаче, и только
    // потом дополняет то, что выбрано руками: «с ниацинамидом» не должно
    // превращать подборку кремов в список шампуней.
    setInitialFacets(
      typed && db ? mergeTypedQuery(parseMatchQuery(typed, db.products), chosen) : chosen,
    );
    if (priceClass != null)
      saveShoppingPreferences(priceClass, readShoppingPreferences().retailers);
    setSearchNonce((n) => n + 1);
    setStarted(true);
  }, [category, priceClass, goals, phrase, db, profile.language]);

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

  const routineOpts = useMemo(
    () => ({
      tier: undefined as BudgetTier | undefined,
      faceIntent,
      includeOptional,
      priceClass: readExplicitPriceClass() ?? undefined,
    }),
    [faceIntent, includeOptional],
  );

  const startRoutine = useCallback(() => {
    if (routineGoals.length === 0 || !validateGoalCombo(routineGoals).valid || !dbRef.current)
      return;
    // Класс цены шагам передаётся только если человек назвал его сам. Молча
    // подставлять средний класс — значит снова получать пустые шаги вместо
    // ответа на тот вопрос, который его не касался.
    const build = buildRoutineDraft(dbRef.current, routineGoals, profileRef.current, routineOpts);
    primeStepCache(build);
    setRoutineBuild(build);
    // Новый подбор — пустой выбор: чужие галочки и замены из прошлого набора
    // не должны переезжать на другие средства.
    setRoutineSelection(emptySelection());
  }, [routineGoals, routineOpts]);

  /** Шаги, которые видит экран и которые поедут в косметичку: черновик + выбор. */
  const routineSteps = useMemo<ResolvedStep[]>(() => {
    if (!routineBuild || !db) return [];
    return resolveSteps(
      routineBuild,
      routineSelection,
      db,
      routineGoals,
      matchProfile,
      routineOpts,
    );
  }, [routineBuild, routineSelection, db, routineGoals, matchProfile, routineOpts]);

  const selectedRoutineSteps = useMemo(
    () => routineSteps.filter((s) => s.included && s.product),
    [routineSteps],
  );

  const handleRebuildRoutine = useCallback(
    (keys: string[]) => {
      if (!routineBuild || !db) return;
      const next = rebuildSteps(
        db,
        routineGoals,
        matchProfile,
        routineOpts,
        routineBuild,
        routineSelection,
        keys,
      );
      setRoutineBuild(next.build);
      setRoutineSelection(next.selection);
    },
    [routineBuild, routineSelection, db, routineGoals, matchProfile, routineOpts],
  );

  /** Весь черновик пересобирается по одному клику «пересобрать всё». */
  const handleRebuildAll = useCallback(
    (keys: string[]) => handleRebuildRoutine(keys),
    [handleRebuildRoutine],
  );

  const handleRoutineWishlistAll = useCallback(() => {
    const items = selectedRoutineSteps.map((s) => s.product!);
    if (items.length === 0) {
      addToast(String(t('match.builder.nothingSelected')), 'info');
      return;
    }
    for (const p of items) {
      if (!wishlist.hasInWishlist(p.i)) {
        wishlist.addToWishlist(p);
        // Тот же сигнал, что и на одиночном «♥» карточки: опт массово — это
        // то же самое намерение, и молчать о нём значит недосчитывать спрос.
        recordEngagement(p.i, 'wishlist', p.b);
      }
    }
    addToast(String(t('match.builder.addedToWishlist', { count: items.length })), 'success');
  }, [selectedRoutineSteps, wishlist, addToast, t]);

  const addAllToBag = useCallback(() => {
    if (selectedRoutineSteps.length === 0) {
      addToast(String(t('match.builder.nothingSelected')), 'info');
      return;
    }
    setBagRequest({ kind: 'routine' });
  }, [selectedRoutineSteps, addToast, t]);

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
      } else if (routineBuild) {
        // Рутина переносится как рутина: цели новой карточки — цели рутины, а
        // время суток каждого шага берётся из фаз, которые решил движок.
        // Пишется ТОЛЬКО отмеченное человеком: снятая галочка обязана означать
        // «этого не будет в косметичке», а не «заблокировано в интерфейсе».
        const steps = selectedRoutineSteps;
        if (dest.cardId) {
          const existing = scenarios.find((scenario) => scenario.id === dest.cardId);
          if (existing) {
            setCardGoals(dest.cardId, [...new Set([...(existing.goals ?? []), ...routineGoals])]);
          }
        }
        const card = resolveTargetCard(dest, routineGoals);
        for (const step of steps) {
          addItemToCard(
            card.id,
            toBagItem(step.product!, step.pick.productType, phaseToTimeOfDay(step.pick.phases)),
          );
          // «Взяли в рутину» — самый сильный из наблюдаемых сигналов: человек
          // обязался мазать это средство, а не просто посмотрел на него.
          recordEngagement(step.product!.i, 'routine_pick', step.product!.b);
        }
        addToast(String(t('match.routine.addedTo', { card: card.name })), 'success');
      }
      setBagRequest(null);
    },
    [
      bagRequest,
      routineBuild,
      selectedRoutineSteps,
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
    onOpenWishlist: () => setShowWishlist(true),
    wishlistCount: wishlist.items.length,
    language: profile.language,
    t,
  };

  const headerTitle =
    mode === 'routine'
      ? t('match.routine.title')
      : mode === 'tops'
        ? t('match.tops.title')
        : t('match.title');

  return (
    <div className="bg-background flex min-h-0 flex-1 flex-col pb-24">
      {/* Header: выход из раздела обязана быть на каждой стадии, а не только на первой.
          Отступы узкие (pt-3 pb-2) намеренно: это одна строка высотой 60-70 px, и
          44 px кнопки в ней и так больше, чем подписи вокруг. */}
      <div className="border-border-light bg-surface pt-safe-3 flex items-center gap-2 border-b px-3 pb-2">
        <button
          type="button"
          data-testid="match-back"
          onClick={() => navigate('/')}
          aria-label={t('common.back')}
          className="text-text-primary -ml-1 flex h-11 w-11 shrink-0 items-center justify-center active:opacity-50"
        >
          <ChevronLeft size={24} />
        </button>
        <div className="min-w-0 flex-1">
          {/* Две строки вместо многоточия: «Рутина под ключ» — 167 px, а на
              заголовок в ряду с переключателем остаётся 131 px. С обрезкой
              раздел назывался «Рутина под …», то есть терял слово, ради которого
              всё и говорилось. Подзаголовка здесь больше нет, так что башни из
              переносов по слову не будет: самым длинным остаётся заголовок. */}
          <h1 className="text-text-primary line-clamp-2 font-serif text-[20px] leading-tight font-bold">
            {headerTitle}
          </h1>
        </div>
        {/* Два режима, и они видны всегда: прятать переключатель внутри выдачи —
           значит оставить человека в разделе без дверей. Отдельной полосой он
           больше не идёт (план E, спейс-инжиниринг): над первой карточкой
           стояло пять подряд непонятных рядов, и список начинался только на
           третьем экране.

           Подписи короткие, и порог — ширина шапки, а не «430 с лишним».
           Оболочка приложения ограничена 448 px (sm:max-w-md), поэтому ряд
           никогда не шире 424 px: на переключатель с полными фразами
           («Подобрать за меня» + «Собрать рутину» = 307 px) оставалось 29 px,
           и заголовок с подзаголовком рассыпались по слову в строку. С
           короткими подписями группа занимает 179 px, и она показывается с
           375 px — ниже этого на заголовок не оставалось бы и 53 px «Мэтча».
           Полные фразы не потеряны: они в aria-label и title. */}
        {db && (
          <div
            role="group"
            aria-label={t('match.mode.label')}
            className="bg-surface-secondary flex shrink-0 items-center gap-1 rounded-full p-1"
          >
            <button
              type="button"
              data-testid="match-mode-find"
              onClick={() => switchMode('find')}
              aria-label={t('match.quick.mode')}
              title={String(t('match.quick.mode'))}
              aria-pressed={mode === 'find'}
              className={
                mode === 'find'
                  ? 'bg-primary text-text-on-primary flex h-9 items-center justify-center gap-1 rounded-full px-2 font-sans text-[12px] font-semibold lg:px-3'
                  : 'text-text-secondary flex h-9 items-center justify-center gap-1 rounded-full px-2 font-sans text-[12px] lg:px-3'
              }
            >
              <Wand2 size={15} aria-hidden />
              <span className="hidden lg:inline">{t('match.mode.findShort')}</span>
            </button>
            <button
              type="button"
              data-testid="match-mode-routine"
              onClick={() => switchMode('routine')}
              aria-label={t('match.mode.routine')}
              title={String(t('match.mode.routine'))}
              aria-pressed={mode === 'routine'}
              className={
                mode === 'routine'
                  ? 'bg-primary text-text-on-primary flex h-9 items-center justify-center gap-1 rounded-full px-2 font-sans text-[12px] font-semibold lg:px-3'
                  : 'text-text-secondary flex h-9 items-center justify-center gap-1 rounded-full px-2 font-sans text-[12px] lg:px-3'
              }
            >
              <Layers size={15} aria-hidden />
              <span className="hidden lg:inline">{t('match.mode.routineShort')}</span>
            </button>
            <button
              type="button"
              data-testid="match-mode-tops"
              onClick={() => switchMode('tops')}
              aria-label={t('match.mode.tops')}
              title={String(t('match.mode.tops'))}
              aria-pressed={mode === 'tops'}
              className={
                mode === 'tops'
                  ? 'bg-primary text-text-on-primary flex h-9 items-center justify-center gap-1 rounded-full px-2 font-sans text-[12px] font-semibold lg:px-3'
                  : 'text-text-secondary flex h-9 items-center justify-center gap-1 rounded-full px-2 font-sans text-[12px] lg:px-3'
              }
            >
              <Trophy size={15} aria-hidden />
              <span className="hidden lg:inline">{t('match.mode.topsShort')}</span>
            </button>
          </div>
        )}
        <button
          onClick={() => setShowWishlist(true)}
          aria-label={t('match.wishlist.title')}
          className="bg-surface-secondary text-text-secondary relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
          data-testid="match-wishlist-entry"
        >
          <Heart size={19} />
          {wishlist.items.length > 0 && (
            <span className="bg-primary text-text-on-primary absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-sans text-[10px] font-bold">
              {wishlist.items.length}
            </span>
          )}
        </button>
      </div>

      <AnimatePresence mode="wait">
        {loadError ? (
          <motion.div
            key="error"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-text-secondary flex flex-1 items-center justify-center px-6 text-center font-sans text-[14px]"
          >
            {t('match.error')}
          </motion.div>
        ) : !db ? (
          <motion.div
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-text-tertiary flex flex-1 items-center justify-center font-sans text-[14px]"
          >
            {t('match.loading')}
          </motion.div>
        ) : mode === 'tops' ? (
          <motion.div key="tops" className="flex min-h-0 flex-1 flex-col">
            <TopsAndHypeStage
              products={db.products}
              matchProfile={matchProfile}
              wishlistIds={wishlistIds}
              bagIds={bagIds}
              onToggleWishlist={handleToggleWishlist}
              onAddToBag={handleAddToBag}
              onCopyProduct={handleCopyProduct}
              onViewProduct={(p) => recordEngagement(p.i, 'card_view', p.b)}
              language={profile.language}
              t={t}
            />
          </motion.div>
        ) : mode === 'routine' && routineBuild ? (
          <motion.div key="routine" className="flex min-h-0 flex-1 flex-col">
            <RoutineStage
              steps={routineSteps}
              goals={routineGoals}
              language={profile.language}
              bagIds={bagIds}
              variant="page"
              onToggleInclusion={(id) => setRoutineSelection((prev) => toggleExcluded(prev, id))}
              onSwap={(key, id) => setRoutineSelection((prev) => applySwap(prev, key, id))}
              onQuery={(key, query) =>
                setRoutineSelection((prev) => setStepQuery(prev, key, query))
              }
              onClearOverride={(key) => setRoutineSelection((prev) => clearStepOverride(prev, key))}
              onAddOne={(step) =>
                addProductToBag(
                  step.product!,
                  step.pick.productType,
                  phaseToTimeOfDay(step.pick.phases),
                )
              }
              onAddAll={addAllToBag}
              onWishlistAll={handleRoutineWishlistAll}
              onRebuild={handleRebuildAll}
              onBack={() => setRoutineBuild(null)}
              t={t}
            />
          </motion.div>
        ) : mode === 'routine' ? (
          <motion.div key="routine-intro" className="flex min-h-0 flex-1 flex-col">
            <RoutineGoalsPicker
              goals={routineGoals}
              onToggle={toggleRoutineGoal}
              onStart={startRoutine}
              priceClass={readExplicitPriceClass() ?? null}
              includeOptional={includeOptional}
              onIncludeOptional={setIncludeOptional}
              t={t}
            />
          </motion.div>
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
            onExit={exitFind}
          />
        ) : (
          <motion.div key="finder" className="flex min-h-0 flex-1 flex-col">
            <MatchFinder
              counts={counts}
              category={category}
              onCategory={selectCategory}
              priceClass={priceClass}
              onPriceClass={setPriceClass}
              goals={goals}
              onToggleGoal={toggleGoal}
              phrase={phrase}
              onPhrase={setPhrase}
              onStart={startFind}
              t={t}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compare floating button */}
      {compared.length >= 2 && mode === 'find' && (
        <button
          data-testid="match-open-compare"
          onClick={() => setCompareOpen(true)}
          className="bg-primary text-text-on-primary fixed bottom-24 left-1/2 z-[105] flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2.5 font-sans text-[13px] font-semibold shadow-lg"
        >
          <Wand2 size={16} />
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

      {/* Wishlist overlay */}
      <AnimatePresence>
        {showWishlist && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[110] bg-black/60"
              onClick={() => setShowWishlist(false)}
            />
            <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[120] flex max-h-[80dvh] justify-center">
              <motion.div
                ref={wishlistDialogRef}
                role="dialog"
                aria-modal="true"
                aria-label={String(t('match.wishlist.title'))}
                tabIndex={-1}
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                className="bg-surface pointer-events-auto flex w-full max-w-107 flex-col overflow-hidden rounded-t-3xl shadow-xl outline-none"
                data-testid="match-wishlist-sheet"
              >
                <div className="border-border-light flex shrink-0 items-center justify-between border-b px-5 py-4">
                  <h2 className="text-text-primary font-serif text-[18px] font-bold">
                    {t('match.wishlist.title')}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowWishlist(false)}
                    aria-label={String(t('common.close'))}
                    className="text-text-tertiary hover:text-text-primary -mr-1 flex h-10 w-10 items-center justify-center rounded-xl"
                  >
                    <X size={20} />
                  </button>
                </div>
                <div className="pb-safe-4 flex min-h-0 flex-1 flex-col gap-2 overflow-x-hidden overflow-y-auto px-5 pt-4">
                  {wishlist.items.length === 0 ? (
                    <p className="text-text-secondary py-6 text-center font-sans text-[14px]">
                      {t('match.wishlist.empty')}
                    </p>
                  ) : (
                    wishlist.items
                      .map((saved) => db?.products.find((p) => p.i === saved.i) ?? saved)
                      .map((p) => (
                        <div
                          key={p.i}
                          className="bg-surface-secondary flex items-center gap-3 rounded-xl p-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-text-tertiary truncate font-sans text-[11px] uppercase">
                              {p.b}
                            </p>
                            <p className="text-text-primary truncate font-sans text-[14px] font-medium">
                              {p.n}
                            </p>
                          </div>
                          <button
                            onClick={() => wishlist.removeFromWishlist(p.i)}
                            className="text-status-error font-sans text-[12px] font-medium"
                          >
                            {t('match.wishlist.remove')}
                          </button>
                        </div>
                      ))
                  )}
                </div>
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Компактный выбор целей рутины (до двух, с проверкой сочетания). */
function RoutineGoalsPicker({
  goals,
  onToggle,
  onStart,
  priceClass,
  includeOptional,
  onIncludeOptional,
  t,
}: {
  goals: CosmeticGoal[];
  onToggle: (g: CosmeticGoal) => void;
  onStart: () => void;
  /** Класс цены из профиля покупателя: показывается, но шагом не навязывается. */
  priceClass: BudgetTier | null;
  includeOptional: boolean;
  onIncludeOptional: (v: boolean) => void;
  t: (key: string, params?: Record<string, unknown>) => string;
}) {
  const validation = validateGoalCombo(goals);
  return (
    <div className="flex min-h-0 flex-1 flex-col px-5 py-5">
      {/* Одна строка о назначении раздела: без неё «Собрать рутину» выглядит
          как очередной список целей, а не как обещанный уход по шагам. */}
      <p className="text-text-secondary mb-3 text-[13px] leading-snug">
        {t('match.routine.purpose')}
      </p>
      <p className="text-text-tertiary mb-1 text-[12px]">
        {t('match.finder.priceClassTitle')}:{' '}
        {priceClass === null
          ? t('match.picker.tiers.any')
          : String(t(priceClassLabelKey(priceClass)))}
      </p>
      <label className="text-text-secondary mb-4 flex items-center gap-2 text-[12px]">
        <input
          type="checkbox"
          data-testid="match-routine-optional"
          checked={includeOptional}
          onChange={(e) => onIncludeOptional(e.target.checked)}
        />
        {t('match.quick.optional')}
      </label>
      <h2 className="text-text-primary mb-1 font-sans text-[15px] font-semibold">
        {t('match.routine.chooseGoals')}
      </h2>
      <p className="text-text-secondary mb-4 font-sans text-[13px]">
        {goals.length > 0 && !validation.valid
          ? String(t(validation.reasonKey))
          : t('match.routine.goalsHint', { max: MAX_ROUTINE_GOALS })}
      </p>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="grid grid-cols-2 gap-3">
          {ALL_GOALS.map((g) => {
            const active = goals.includes(g);
            return (
              <button
                key={g}
                data-testid={`match-rgoal-${g}`}
                onClick={() => onToggle(g)}
                className={
                  active
                    ? 'border-primary bg-primary-soft text-primary rounded-2xl border p-3 text-left font-sans text-[13px] font-semibold'
                    : 'border-border-light bg-surface text-text-primary rounded-2xl border p-3 text-left font-sans text-[13px] font-medium active:scale-95'
                }
              >
                {t(`cosmeticBag.goalCombos.goals.${g}.title`)}
              </button>
            );
          })}
        </div>
      </div>
      <button
        data-testid="match-routine-start"
        onClick={onStart}
        disabled={!validation.valid}
        className={
          validation.valid
            ? 'bg-primary text-text-on-primary active:bg-primary-dark mt-4 h-13 w-full shrink-0 rounded-2xl font-sans text-[16px] font-semibold shadow-lg'
            : 'bg-border-light text-text-tertiary mt-4 h-13 w-full shrink-0 rounded-2xl font-sans text-[16px] font-semibold'
        }
      >
        {t('match.routine.start')}
      </button>
    </div>
  );
}

export default MatchScreen;
