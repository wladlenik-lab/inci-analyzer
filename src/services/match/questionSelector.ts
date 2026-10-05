/**
 * questionSelector.ts — Akinator-style adaptive question picking (plan Step 7).
 *
 * At each step we pick the not-yet-asked question that best DISCRIMINATES the
 * current top candidates (a question everyone answers the same way adds no
 * information). We stop early when the ranking is confident (top product has a
 * high match % and a clear gap over #2), within [minQ, maxQ] questions.
 *
 * Pure & deterministic — unit-testable.
 */
import type { MatchDb } from './productDb';
import { rankByGoal, type GoalFilters } from './goalEngine';
import { questionsFor, type QuestionDef } from '../../data/match-goals';
import type { MatchProfileContext } from './types';

export const MIN_QUESTIONS = 4;
export const MAX_QUESTIONS = 15;
const CONF_PERCENT = 60; // top product match % considered confident
const CONF_GAP = 3; // score gap over #2 considered confident
const TOP_N = 10; // candidates used to measure discrimination

export interface SelectorState {
  category: GoalFilters['category'];
  goalId: string;
  answers: Record<string, boolean>;
  asked: string[];
}

export interface SelectorDecision {
  stop: boolean;
  question: QuestionDef | null;
  reason: 'confident' | 'exhausted' | 'max' | 'next';
}

function yesApplies(q: QuestionDef, ci: Set<string>, tr: string[]): boolean {
  const m = q.yes.boostMarkers ?? [];
  if (m.some((x) => ci.has(x))) return true;
  const t = q.yes.boostTraits ?? [];
  return t.some((x) => tr.includes(x));
}

/** How evenly a question splits the top candidates (higher = more informative). */
export function discrimination(
  q: QuestionDef,
  candidates: { ci: string[]; tr: string[] }[],
): number {
  if (candidates.length === 0) return 0;
  let yes = 0;
  for (const c of candidates) {
    if (yesApplies(q, new Set(c.ci), c.tr)) yes++;
  }
  return Math.min(yes, candidates.length - yes);
}

export function decideNextQuestion(
  db: MatchDb,
  filters: GoalFilters,
  state: SelectorState,
  profile: MatchProfileContext,
): SelectorDecision {
  const pool = questionsFor(state.category).filter((q) => !state.asked.includes(q.id));
  const candidates = rankByGoal(db, filters, state.goalId, state.answers, profile, TOP_N);

  const askedCount = state.asked.length;
  if (pool.length === 0) return { stop: true, question: null, reason: 'exhausted' };
  if (askedCount >= MAX_QUESTIONS) return { stop: true, question: null, reason: 'max' };

  // Early stop once confident (but never before MIN_QUESTIONS).
  if (askedCount >= MIN_QUESTIONS && candidates.length > 0) {
    const [top1, top2] = candidates;
    const gap = top1.score - (top2?.score ?? 0);
    if (top1.percent >= CONF_PERCENT && gap >= CONF_GAP) {
      return { stop: true, question: null, reason: 'confident' };
    }
  }

  // Pick the most discriminating remaining question.
  const cand = candidates.map((r) => ({ ci: r.product.ci, tr: r.product.tr }));
  let best: QuestionDef = pool[0];
  let bestScore = -1;
  for (const q of pool) {
    const d = discrimination(q, cand);
    if (d > bestScore) {
      bestScore = d;
      best = q;
    }
  }
  return { stop: false, question: best, reason: 'next' };
}
