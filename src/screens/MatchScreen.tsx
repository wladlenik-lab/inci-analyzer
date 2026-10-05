/**
 * MatchScreen — «Мэтч» product finder + routine builder (plan Part B).
 *
 * Two modes:
 *  - Discovery: picker (category+budget) → goal → questions → ranked results
 *    with preference filters, sorting, compare and add-to-bag.
 *  - Routine: pick up to two goals → one catalog product per required step →
 *    add all to the Cosmetic Bag, where the existing mentor engine takes over.
 *
 * Thin orchestrator over goalEngine / resultFilters / routineBuilder (all pure).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Heart, Search, Wand2 } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { loadProductDb, ALL_CATEGORIES, type MatchDb } from '../services/match/productDb';
import { rankByGoal, type GoalResult } from '../services/match/goalEngine';
import { decideNextQuestion } from '../services/match/questionSelector';
import {
  applyFilters,
  sortResults,
  EMPTY_FILTERS,
  type MatchResultFilters,
  type MatchSortMode,
} from '../services/match/resultFilters';
import {
  buildRoutinePicks,
  matchProductType,
  phaseToTimeOfDay,
  toBagItem,
  type RoutineBuildResult,
} from '../services/match/routineBuilder';
import { startingGoalFor, autoAnswers, type QuestionDef } from '../data/match-goals';
import type { BudgetTier, MatchCategoryId } from '../services/match/productsCompile';
import type { MatchProfileContext } from '../services/match/types';
import { recommendable } from '../services/match/query/searchProducts';
import { useWishlistStore } from '../services/match/wishlistStore';
import { ALL_GOALS, MAX_GOALS_PER_CARD, validateGoalCombo } from '../data/goalSynergy';
import type { CosmeticGoal, ProductType } from '../types';
import type { MatchProduct } from '../services/match/types';
import type { HairSubCategory } from '../services/match/productsCompile';
import { CategoryPicker } from '../components/match/CategoryPicker';
import { GoalPicker } from '../components/match/GoalPicker';
import { QuestionStage } from '../components/match/QuestionStage';
import { ResultsList } from '../components/match/ResultsList';
import { ResultsControls } from '../components/match/ResultsControls';
import { CompareTray } from '../components/match/CompareTray';
import { RoutineStage } from '../components/match/RoutineStage';
import { FaceQuickStart } from '../components/match/FaceQuickStart';
import { MatchSearch } from '../components/match/MatchSearch';
import { faceIntentFromProfile } from '../services/match/faceRanking';
import { decodeSearchState } from '../services/match/query/queryCodec';
import { readShoppingPreferences } from '../services/match/shoppingPreferences';
import { copyToClipboard } from '../services/telegram/miniApp';

type Stage = 'picker' | 'goal' | 'questions' | 'results' | 'routine-goals' | 'routine';
type Mode = 'quick' | 'discovery' | 'routine' | 'search';

const MAX_COMPARE = 3;
const MAX_ROUTINE_GOALS = MAX_GOALS_PER_CARD;
/** Сколько карточек рендерим за раз. Фильтры/сортировка применяются к ПОЛНОМУ
 *  набору до этой обрезки, поэтому любой подходящий товар достижим фильтром. */
const RESULTS_DISPLAY_LIMIT = 30;

export function MatchScreen() {
  const { profile, cosmeticBag, addToCosmeticBag, addToast, createScenario } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const wishlist = useWishlistStore();

  const [db, setDb] = useState<MatchDb | null>(null);
  const [loadError, setLoadError] = useState(false);
  // Ссылка открывает результат поиска, а не витрину режимов. Решает НЕ наличие
  // текста `q`: состояние без фразы (ссылка, где остались только чипы — бюджет,
  // цель, подтип волос, снятый текст) тоже состояние, и раньше оно молча
  // открывало «быстрый подбор», игнорируя то, что человек скопировал.
  const [mode, setMode] = useState<Mode>(() =>
    // Бренд здесь ещё не резолвится (БД грузится асинхронно) — это не важно:
    // сам факт неизвестного бренда состояние тоже создаёт, а имена фасетов
    // разбирает уже MatchSearch, когда products на руках.
    decodeSearchState(searchParams, () => undefined) ? 'search' : 'quick',
  );
  const [stage, setStage] = useState<Stage>('picker');
  const [category, setCategory] = useState<MatchCategoryId | null>(null);
  const [tier, setTier] = useState<BudgetTier | undefined>(undefined);
  const [goalId, setGoalId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [asked, setAsked] = useState<string[]>([]);
  const [currentQ, setCurrentQ] = useState<QuestionDef | null>(null);
  const [results, setResults] = useState<GoalResult[]>([]);
  const [showWishlist, setShowWishlist] = useState(false);

  const [filters, setFilters] = useState<MatchResultFilters>(EMPTY_FILTERS);
  const [sort, setSort] = useState<MatchSortMode>('match');
  const [compared, setCompared] = useState<GoalResult[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const [faceIntent, setFaceIntent] = useState(() => ({
    ...faceIntentFromProfile(profile),
    ...readShoppingPreferences(),
  }));
  const [includeOptional, setIncludeOptional] = useState(false);
  const [routineGoals, setRoutineGoals] = useState<CosmeticGoal[]>([]);
  const [routineBuild, setRoutineBuild] = useState<RoutineBuildResult | null>(null);

  const matchProfile = useMemo<MatchProfileContext>(
    () => ({
      pregnancy: profile.pregnancy,
      sensitivity: profile.sensitivity,
      strictMode: profile.strictMode,
      allergies: profile.allergies,
      concerns: profile.concerns,
      hairConcerns: profile.hairConcerns,
      colorTreated: profile.colorTreated,
    }),
    [profile],
  );
  const profileRef = useRef(matchProfile);
  profileRef.current = matchProfile;
  const dbRef = useRef(db);

  const bagIds = useMemo(
    () => new Set((cosmeticBag ?? []).map((i) => i.catalogProductId).filter(Boolean) as string[]),
    [cosmeticBag],
  );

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

  const counts = useMemo(() => {
    const out = {} as Record<MatchCategoryId, number>;
    if (!db) return out;
    for (const c of ALL_CATEGORIES) {
      // Обещание обязано совпадать с выдачей: считаем то, что подбор
      // действительно может показать, а не всё, что лежит в каталоге.
      // `recommendable` отбрасывает декоративку, ароматы и записи ниже порога
      // качества — ровно то же, что делают и анкета, и текстовый поиск. Замер до
      // правки: «Крем 416 средств», а рекомендовать можно 237 (−42%), «Уход за
      // волосами 325» против 205.
      out[c] = recommendable(db.byCategory.get(c) ?? [], matchProfile).eligible.length;
    }
    return out;
  }, [db, matchProfile]);

  const questions = useMemo(() => {
    const answered = asked
      .map((id) => ({ id }) as QuestionDef)
      .filter((q) => q.id !== currentQ?.id);
    return currentQ ? [...answered, currentQ] : answered;
  }, [asked, currentQ]);

  // Фильтры/сортировка применяются к ПОЛНОМУ подходящему набору (results), и
  // только потом обрезается до видимых N — иначе фильтр не достал бы товары ниже
  // топ-20 (finding #6). Безопасность уже применена выше в rankByGoal.
  const filteredResults = useMemo(
    () => sortResults(applyFilters(results, filters), sort),
    [results, filters, sort],
  );
  const visibleResults = useMemo(
    () => filteredResults.slice(0, RESULTS_DISPLAY_LIMIT),
    [filteredResults],
  );
  const availableRetailers = useMemo(() => {
    const s = new Set<string>();
    for (const r of results) for (const id of r.product.rt ?? []) s.add(id);
    return [...s];
  }, [results]);
  /** Шаги, которыми текущая выдача действительно может ответить. */
  const availableHairSubs = useMemo(() => {
    const s = new Set<HairSubCategory>();
    for (const r of results) if (r.product.hc) s.add(r.product.hc);
    return [...s];
  }, [results]);

  /**
   * Смена режима: уходим из поиска — убираем и его параметры, иначе перезагрузка
   * вернула бы человека в поиск, который он явно закрыл.
   */
  const switchMode = useCallback(
    (next: Mode) => {
      if (next !== 'search') setSearchParams({}, { replace: true });
      setMode(next);
    },
    [setSearchParams],
  );

  const resetDiscovery = useCallback(() => {
    setCategory(null);
    setTier(undefined);
    setGoalId(null);
    setAnswers({});
    setAsked([]);
    setCurrentQ(null);
    setResults([]);
    setFilters(EMPTY_FILTERS);
    setSort('match');
    setCompared([]);
    setCompareOpen(false);
  }, []);

  const beginGoal = useCallback(
    (id: string) => {
      if (!category) return;
      setGoalId(id);
      const auto = autoAnswers(category, profileRef.current);
      const seedAnswers = { ...auto };
      const seedAsked = Object.keys(auto);
      setAnswers(seedAnswers);
      setAsked(seedAsked);
      const decision = decideNextQuestion(
        dbRef.current!,
        { category, tier },
        { category, goalId: id, answers: seedAnswers, asked: seedAsked },
        profileRef.current,
      );
      setCurrentQ(decision.question);
      if (decision.stop) {
        setResults(
          rankByGoal(dbRef.current!, { category, tier }, id, seedAnswers, profileRef.current),
        );
        setStage('results');
      } else {
        setStage('questions');
      }
    },
    [category, tier],
  );

  const handleStart = useCallback(() => {
    if (!category) return;
    if (category !== 'hair') {
      setMode('quick');
      return;
    }
    setGoalId(null);
    setResults([]);
    const seeded = startingGoalFor(
      category,
      profileRef.current.concerns,
      profileRef.current.hairConcerns,
    );
    if (seeded) {
      beginGoal(seeded);
    } else {
      setAnswers({});
      setAsked([]);
      setCurrentQ(null);
      setStage('goal');
    }
  }, [category, beginGoal]);

  const handleGoal = useCallback((id: string) => beginGoal(id), [beginGoal]);

  const applyAnswer = useCallback(
    (value: boolean | null) => {
      if (!category || !goalId || !currentQ) return;
      const nextAnswers = value === null ? answers : { ...answers, [currentQ.id]: value };
      const nextAsked = [...asked, currentQ.id];
      setAnswers(nextAnswers);
      setAsked(nextAsked);
      const decision = decideNextQuestion(
        dbRef.current!,
        { category, tier },
        { category, goalId, answers: nextAnswers, asked: nextAsked },
        profileRef.current,
      );
      if (decision.stop) {
        setResults(
          rankByGoal(dbRef.current!, { category, tier }, goalId, nextAnswers, profileRef.current),
        );
        setStage('results');
      } else {
        setCurrentQ(decision.question);
      }
    },
    [category, goalId, tier, answers, asked, currentQ],
  );

  const handleAnswer = useCallback((v: boolean) => applyAnswer(v), [applyAnswer]);
  const handleSkip = useCallback(() => applyAnswer(null), [applyAnswer]);

  const handleUndo = useCallback(() => {
    if (asked.length === 0) return;
    const lastId = asked[asked.length - 1];
    const nextAsked = asked.slice(0, -1);
    const nextAnswers = { ...answers };
    delete nextAnswers[lastId];
    setAsked(nextAsked);
    setAnswers(nextAnswers);
    setCurrentQ({ id: lastId } as QuestionDef);
  }, [asked, answers]);

  const handleNewSearch = useCallback(() => {
    resetDiscovery();
    setStage('picker');
  }, [resetDiscovery]);

  const handleToggleWishlist = useCallback(
    (r: GoalResult) => {
      if (wishlist.hasInWishlist(r.product.i)) wishlist.removeFromWishlist(r.product.i);
      else wishlist.addToWishlist(r.product);
    },
    [wishlist],
  );

  const toggleCompare = useCallback((r: GoalResult) => {
    setCompared((prev) => {
      if (prev.some((x) => x.product.i === r.product.i))
        return prev.filter((x) => x.product.i !== r.product.i);
      if (prev.length >= MAX_COMPARE) return prev; // tray caps selection
      return [...prev, r];
    });
  }, []);

  /** Кнопка «сравнить с этим» в выдаче поиска: анкер и аналог кладутся сразу. */
  const comparePair = useCallback((anchor: GoalResult, other: GoalResult) => {
    setCompared([anchor, other]);
    setCompareOpen(true);
  }, []);

  /**
   * Подробное сравнение — тот же экран и тот же движок, что у Истории
   * (/compare?src=match): MATCH-карточки пересобираются в анализ по INCI.
   */
  const openDeepCompare = useCallback(() => {
    if (compared.length !== 2) return;
    const q = new URLSearchParams({
      src: 'match',
      a: compared[0].product.i,
      b: compared[1].product.i,
    });
    navigate(`/compare?${q.toString()}`);
  }, [compared, navigate]);

  /**
   * Копирование ссылки на ответ. Кликаем сюда, а не в navigator.share: ссылка
   * воспроизводит ровно тот же экран, включая уточнения и сортировку — это и есть
   * обещание, которое мы даем тостом.
   */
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

  const addProductToBag = useCallback(
    (product: MatchProduct, type: ProductType, timeOfDay?: 'am' | 'pm' | 'both') => {
      if (bagIds.has(product.i)) return;
      // По умолчанию SPF — утренний шаг; для пиков рутины передают их фазу явно.
      const tod = timeOfDay ?? (type === 'spf' ? 'am' : 'both');
      addToCosmeticBag(toBagItem(product, type, tod));
      addToast(String(t('match.bag.added', { name: product.n })), 'success');
    },
    [bagIds, addToCosmeticBag, addToast, t],
  );

  const handleAddToBag = useCallback(
    (r: GoalResult) => addProductToBag(r.product, matchProductType(r.product)),
    [addProductToBag],
  );

  // ── Routine mode ──
  const toggleRoutineGoal = useCallback((g: CosmeticGoal) => {
    setRoutineGoals((prev) => {
      if (prev.includes(g)) return prev.filter((x) => x !== g);
      if (prev.length >= MAX_ROUTINE_GOALS) return prev;
      return [...prev, g];
    });
  }, []);

  const startRoutine = useCallback(() => {
    if (routineGoals.length === 0 || !validateGoalCombo(routineGoals).valid || !dbRef.current)
      return;
    const build = buildRoutinePicks(dbRef.current, routineGoals, profileRef.current, {
      tier,
      faceIntent,
      includeOptional,
    });
    setRoutineBuild(build);
    setStage('routine');
  }, [routineGoals, tier, faceIntent, includeOptional]);

  const addAllToBag = useCallback(() => {
    if (!routineBuild) return;
    const picks = routineBuild.picks.filter((p) => p.product);
    if (picks.length === 0) {
      addToast(String(t('match.routine.nothing')), 'info');
      return;
    }
    // Переносим рутину КАК рутину (finding #8): отдельная карточка с теми же
    // целями и с сохранением фаз каждого пика, а не «все продукты в оба приёма».
    createScenario(String(t('match.routine.cardName')), routineGoals);
    for (const pick of picks) {
      addToCosmeticBag(toBagItem(pick.product!, pick.productType, phaseToTimeOfDay(pick.phases)));
    }
    addToast(String(t('match.routine.createdCard')), 'success');
  }, [routineBuild, routineGoals, createScenario, addToCosmeticBag, addToast, t]);

  const wishlistIds = useMemo(() => new Set(wishlist.items.map((p) => p.i)), [wishlist.items]);
  const comparedIds = useMemo(() => new Set(compared.map((c) => c.product.i)), [compared]);

  /**
   * Один набор пропсов карточки результата на quick-подбор, discovery и поиск:
   * избранное, сравнение и «в косметичку» работают одинаково во всех режимах.
   */
  const listProps = {
    wishlistIds,
    comparedIds,
    bagIds,
    onToggleWishlist: handleToggleWishlist,
    onToggleCompare: toggleCompare,
    onAddToBag: handleAddToBag,
    onOpenWishlist: () => setShowWishlist(true),
    wishlistCount: wishlist.items.length,
    language: profile.language,
    t,
  };

  const headerTitle = mode === 'routine' ? t('match.routine.title') : t('match.title');

  return (
    <div className="bg-background flex min-h-0 flex-1 flex-col pb-24">
      {/* Header */}
      <div className="border-border-light bg-surface flex items-center gap-3 border-b px-5 pt-4 pb-3">
        <div>
          <h1 className="text-text-primary font-serif text-[22px] font-bold">{headerTitle}</h1>
          {stage === 'picker' && (
            <p className="text-text-secondary font-sans text-[13px]">
              {t(mode === 'quick' ? 'match.quick.subtitle' : 'match.subtitle')}
            </p>
          )}
        </div>
        <button
          onClick={() => setShowWishlist(true)}
          aria-label={t('match.wishlist.title')}
          className="bg-surface-secondary text-text-secondary relative ml-auto flex h-10 w-10 items-center justify-center rounded-full"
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

      {/* Строка «опишите одной фразой» — всегда сверху, пока мы не в поиске. */}
      {db && mode !== 'search' && (
        <button
          type="button"
          data-testid="match-search-entry"
          onClick={() => switchMode('search')}
          className="border-border-light bg-surface flex items-center gap-2 border-b px-5 py-3 text-left"
        >
          <Search size={16} className="text-text-tertiary shrink-0" aria-hidden />
          <span className="text-text-tertiary truncate font-sans text-[13px]">
            {t('match.search.placeholder')}
          </span>
        </button>
      )}

      {/* Mode toggle — виден и в режиме поиска, чтобы из него можно было выйти */}
      {(stage === 'picker' || mode === 'search') && db && (
        <div className="border-border-light bg-surface flex gap-2 border-b px-5 py-2">
          <button
            data-testid="match-mode-search"
            onClick={() => switchMode('search')}
            className={
              mode === 'search'
                ? 'bg-primary text-text-on-primary flex-1 rounded-full py-1.5 font-sans text-[13px] font-semibold'
                : 'bg-surface-secondary text-text-secondary flex-1 rounded-full py-1.5 font-sans text-[13px]'
            }
          >
            {t('match.mode.search')}
          </button>
          <button
            data-testid="match-mode-quick"
            onClick={() => {
              setCategory(null);
              switchMode('quick');
            }}
            className={
              mode === 'quick'
                ? 'bg-primary text-text-on-primary flex-1 rounded-full py-2 text-[12px] font-semibold'
                : 'bg-surface-secondary text-text-secondary flex-1 rounded-full py-2 text-[12px]'
            }
          >
            {t('match.quick.mode')}
          </button>
          <button
            data-testid="match-mode-discovery"
            onClick={() => switchMode('discovery')}
            className={
              mode === 'discovery'
                ? 'bg-primary text-text-on-primary flex-1 rounded-full py-1.5 font-sans text-[13px] font-semibold'
                : 'bg-surface-secondary text-text-secondary flex-1 rounded-full py-1.5 font-sans text-[13px]'
            }
          >
            {t('match.mode.discovery')}
          </button>
          <button
            data-testid="match-mode-routine"
            onClick={() => switchMode('routine')}
            className={
              mode === 'routine'
                ? 'bg-primary text-text-on-primary flex-1 rounded-full py-1.5 font-sans text-[13px] font-semibold'
                : 'bg-surface-secondary text-text-secondary flex-1 rounded-full py-1.5 font-sans text-[13px]'
            }
          >
            {t('match.mode.routine')}
          </button>
        </div>
      )}

      {/* Stage body */}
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
        ) : mode === 'search' ? (
          <MatchSearch
            key="search"
            products={db.products}
            matchProfile={matchProfile}
            listProps={listProps}
            onComparePair={comparePair}
            onShare={handleShare}
          />
        ) : mode === 'quick' ? (
          <FaceQuickStart
            key={`quick:${category ?? 'any'}`}
            products={db.products}
            profile={profile}
            matchProfile={matchProfile}
            category={category === 'hair' ? undefined : (category ?? undefined)}
            onIntentChange={setFaceIntent}
            listProps={listProps}
          />
        ) : mode === 'routine' && stage === 'picker' ? (
          <motion.div key="routine-intro" className="flex min-h-0 flex-1 flex-col">
            <p className="text-text-secondary px-5 pt-3 text-[12px]">
              {t('match.quick.budget')}:{' '}
              {faceIntent.budget === null ? t('match.quick.unlimited') : `${faceIntent.budget} ₽`}
            </p>
            <label className="text-text-secondary flex items-center gap-2 px-5 pt-3 text-[12px]">
              <input
                type="checkbox"
                checked={includeOptional}
                onChange={(e) => setIncludeOptional(e.target.checked)}
              />
              {t('match.quick.optional')}
            </label>
            <RoutineGoalsPicker
              goals={routineGoals}
              onToggle={toggleRoutineGoal}
              onStart={startRoutine}
              t={t}
            />
          </motion.div>
        ) : mode === 'routine' && stage === 'routine' && routineBuild ? (
          <motion.div key="routine" className="flex min-h-0 flex-1 flex-col">
            <RoutineStage
              build={routineBuild}
              addedIds={bagIds}
              onAddProduct={addProductToBag}
              onAddAll={addAllToBag}
              onNewRoutine={() => setStage('picker')}
              language={profile.language}
              t={t}
            />
          </motion.div>
        ) : stage === 'picker' ? (
          <motion.div
            key="picker"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <CategoryPicker
              counts={counts}
              category={category}
              tier={tier}
              onCategory={setCategory}
              onTier={setTier}
              onStart={handleStart}
              t={t}
            />
          </motion.div>
        ) : stage === 'goal' && category ? (
          <motion.div
            key="goal"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <GoalPicker category={category} selected={goalId} onSelect={handleGoal} t={t} />
          </motion.div>
        ) : stage === 'questions' ? (
          <motion.div
            key="questions"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <QuestionStage
              questions={questions}
              cursor={asked.length}
              canUndo={asked.length > 0}
              onAnswer={handleAnswer}
              onSkip={handleSkip}
              onUndo={handleUndo}
              t={t}
            />
          </motion.div>
        ) : (
          <motion.div key="results" className="flex min-h-0 flex-1 flex-col">
            {results.length > 0 && (
              <ResultsControls
                filters={filters}
                onChange={setFilters}
                sort={sort}
                onSort={setSort}
                availableRetailers={availableRetailers}
                availableHairSubs={availableHairSubs}
                isHair={category === 'hair'}
                hasSpf={category === 'spf'}
                resultCount={filteredResults.length}
                t={t}
              />
            )}
            <ResultsList
              results={visibleResults}
              wishlistIds={wishlistIds}
              comparedIds={comparedIds}
              bagIds={bagIds}
              onToggleWishlist={handleToggleWishlist}
              onToggleCompare={toggleCompare}
              onAddToBag={handleAddToBag}
              onNewSearch={handleNewSearch}
              onOpenWishlist={() => setShowWishlist(true)}
              wishlistCount={wishlist.items.length}
              language={profile.language}
              t={t}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compare floating button */}
      {compared.length >= 2 && (stage === 'results' || mode === 'quick' || mode === 'search') && (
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
        onDeepCompare={openDeepCompare}
        t={t}
      />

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
            <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[120] flex max-h-[70vh] justify-center">
              <motion.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                className="bg-surface pointer-events-auto w-full max-w-107 overflow-y-auto rounded-t-3xl shadow-xl"
                data-testid="match-wishlist-sheet"
              >
                <div className="border-border-light flex items-center justify-between border-b px-5 py-4">
                  <h2 className="text-text-primary font-serif text-[18px] font-bold">
                    {t('match.wishlist.title')}
                  </h2>
                  <button
                    onClick={() => setShowWishlist(false)}
                    className="text-text-tertiary font-sans text-[13px]"
                  >
                    ✕
                  </button>
                </div>
                <div className="flex flex-col gap-2 px-5 py-4">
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

/** Compact face-goal multi-select for routine building (max 2, validated). */
function RoutineGoalsPicker({
  goals,
  onToggle,
  onStart,
  t,
}: {
  goals: CosmeticGoal[];
  onToggle: (g: CosmeticGoal) => void;
  onStart: () => void;
  t: (key: string, params?: Record<string, unknown>) => string;
}) {
  const validation = validateGoalCombo(goals);
  return (
    <div className="flex min-h-0 flex-1 flex-col px-5 py-6">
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
