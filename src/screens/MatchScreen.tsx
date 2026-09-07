/**
 * MatchScreen — «Мэтч» goal-driven product finder (plan Step 6).
 *
 * Flow: picker (category+budget) → goal (understandable outcomes) → questions
 * (yes/no) → results (ranked by goal coverage × retail availability).
 * Thin orchestrator over goalEngine (pure) + productDb + wishlist.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Heart } from 'lucide-react';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { loadProductDb, ALL_CATEGORIES, type MatchDb } from '../services/match/productDb';
import { rankByGoal, type GoalResult } from '../services/match/goalEngine';
import { decideNextQuestion } from '../services/match/questionSelector';
import type { QuestionDef } from '../data/match-goals';
import type { BudgetTier, MatchCategoryId } from '../services/match/productsCompile';
import type { MatchProfileContext } from '../services/match/types';
import { useWishlistStore } from '../services/match/wishlistStore';
import { CategoryPicker } from '../components/match/CategoryPicker';
import { GoalPicker } from '../components/match/GoalPicker';
import { QuestionStage } from '../components/match/QuestionStage';
import { ResultsList } from '../components/match/ResultsList';

type Stage = 'picker' | 'goal' | 'questions' | 'results';

export function MatchScreen() {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const wishlist = useWishlistStore();

  const [db, setDb] = useState<MatchDb | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [stage, setStage] = useState<Stage>('picker');
  const [category, setCategory] = useState<MatchCategoryId | null>(null);
  const [tier, setTier] = useState<BudgetTier | undefined>(undefined);
  const [goalId, setGoalId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [asked, setAsked] = useState<string[]>([]);
  const [currentQ, setCurrentQ] = useState<QuestionDef | null>(null);
  const [results, setResults] = useState<GoalResult[]>([]);
  const [showWishlist, setShowWishlist] = useState(false);

  const matchProfile = useMemo<MatchProfileContext>(
    () => ({
      pregnancy: profile.pregnancy,
      sensitivity: profile.sensitivity,
      strictMode: profile.strictMode,
      allergies: profile.allergies,
      concerns: profile.concerns,
    }),
    [profile],
  );
  const profileRef = useRef(matchProfile);
  profileRef.current = matchProfile;
  const dbRef = useRef(db);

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
      out[c] = db.byCategory.get(c)?.length ?? 0;
    }
    return out;
  }, [db]);

  const questions = useMemo(() => {
    // progress list = answered questions + the current one
    const answered = asked
      .map((id) => ({ id } as QuestionDef))
      .filter((q) => q.id !== currentQ?.id);
    return currentQ ? [...answered, currentQ] : answered;
  }, [asked, currentQ]);

  const computeResults = useCallback(
    (finalAnswers: Record<string, boolean>) => {
      if (!dbRef.current || !category || !goalId) return;
      setResults(
        rankByGoal(dbRef.current, { category, tier }, goalId, finalAnswers, profileRef.current),
      );
      setStage('results');
    },
    [category, goalId, tier],
  );

  const handleStart = useCallback(() => {
    if (!category) return;
    setGoalId(null);
    setAnswers({});
    setAsked([]);
    setCurrentQ(null);
    setResults([]);
    setStage('goal');
  }, [category]);

  const handleGoal = useCallback(
    (id: string) => {
      if (!category) return;
      setGoalId(id);
      setAnswers({});
      setAsked([]);
      const decision = decideNextQuestion(
        dbRef.current!,
        { category, tier },
        { category, goalId: id, answers: {}, asked: [] },
        profileRef.current,
      );
      setCurrentQ(decision.question);
      if (decision.stop) {
        setResults(rankByGoal(dbRef.current!, { category, tier }, id, {}, profileRef.current));
        setStage('results');
      } else {
        setStage('questions');
      }
    },
    [category, tier],
  );

  const applyAnswer = useCallback(
    (value: boolean | null) => {
      if (!category || !goalId || !currentQ) return;
      const nextAnswers =
        value === null ? answers : { ...answers, [currentQ.id]: value };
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
    setStage('picker');
    setCategory(null);
    setTier(undefined);
    setGoalId(null);
    setAnswers({});
    setAsked([]);
    setCurrentQ(null);
    setResults([]);
  }, []);

  const handleToggleWishlist = useCallback(
    (r: GoalResult) => {
      if (wishlist.hasInWishlist(r.product.i)) wishlist.removeFromWishlist(r.product.i);
      else wishlist.addToWishlist(r.product);
    },
    [wishlist],
  );

  const wishlistIds = useMemo(() => new Set(wishlist.items.map((p) => p.i)), [wishlist.items]);

  return (
    <div className="bg-background flex min-h-0 flex-1 flex-col pb-24">
      {/* Header */}
      <div className="border-border-light bg-surface flex items-center gap-3 border-b px-5 pt-4 pb-3">
        <div>
          <h1 className="text-text-primary font-serif text-[22px] font-bold">{t('match.title')}</h1>
          {stage === 'picker' && (
            <p className="text-text-secondary font-sans text-[13px]">{t('match.subtitle')}</p>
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
          <motion.div
            key="results"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <ResultsList
              results={results}
              wishlistIds={wishlistIds}
              onToggleWishlist={handleToggleWishlist}
              onNewSearch={handleNewSearch}
              onOpenWishlist={() => setShowWishlist(true)}
              wishlistCount={wishlist.items.length}
              t={t}
            />
          </motion.div>
        )}
      </AnimatePresence>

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
                    wishlist.items.map((p) => (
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

export default MatchScreen;
