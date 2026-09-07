/**
 * goalEngine.ts — goal-driven scoring for «Мэтч» (plan Step 6).
 *
 * Signals come from the chosen goal + answered yes/no questions (hidden INCI
 * markers and trait boosts). Safety (pregnancy, high sensitivity) is applied
 * from the profile — never user-toggled — so there is no "free-from trap".
 * A retail-availability boost makes top results buyable at the target stores.
 */
import type { MatchDb } from './productDb';
import type { MatchProduct, MatchProfileContext } from './types';
import type { BudgetTier, MatchCategoryId } from './productsCompile';
import { getGoal, questionsFor, type QuestionDef } from '../../data/match-goals';

export interface GoalResult {
  product: MatchProduct;
  score: number;
  /** Honest metric: % of considered signals matched by this product. */
  percent: number;
  matchedMarkers: number;
  totalSignals: number;
  /** Which signal markers matched (for INCI highlighting). */
  matched: string[];
}

export interface GoalFilters {
  category: MatchCategoryId;
  tier?: BudgetTier;
}

/** Minimum quality score to be recommendable (plan Step 7).
 *  We never surface products that sit at the bottom of our own quality scale. */
export const QUALITY_GATE = 55;

/** Collect the ordered signal markers + trait boosts for a session. */
export function collectSignals(
  goalId: string,
  answers: Record<string, boolean>,
  category: MatchCategoryId,
  profile: MatchProfileContext,
): { markers: string[]; traitBoosts: string[] } {
  const goal = getGoal(goalId);
  const markers: string[] = [...(goal?.markers ?? [])];
  const traitBoosts: string[] = [];

  const pushEffect = (q: QuestionDef, side: 'yes' | 'no') => {
    const eff = q[side];
    if (eff.boostMarkers) markers.push(...eff.boostMarkers);
    if (eff.boostTraits) traitBoosts.push(...eff.boostTraits);
  };

  for (const q of questionsFor(category)) {
    const a = answers[q.id];
    if (a === true) pushEffect(q, 'yes');
    else if (a === false) pushEffect(q, 'no');
  }

  // Safety from profile (not user-toggled): high sensitivity favors calm formulas.
  if (profile.sensitivity === 'high' && profile.strictMode) {
    traitBoosts.push('no-fragrance', 'no-essential-oils', 'no-alcohol');
  }

  return { markers, traitBoosts };
}

export function rankByGoal(
  db: MatchDb,
  filters: GoalFilters,
  goalId: string,
  answers: Record<string, boolean>,
  profile: MatchProfileContext,
  limit = 20,
): GoalResult[] {
  const { markers, traitBoosts } = collectSignals(goalId, answers, filters.category, profile);
  const dedupMarkers = [...new Set(markers)];

  const results: GoalResult[] = [];
  for (const p of db.products) {
    if (!p.c.includes(filters.category)) continue;
    if (filters.tier !== undefined && p.t !== filters.tier) continue;
    if (profile.pregnancy && p.p === 1) continue; // hard safety exclusion
    if ((p.q ?? 0) < QUALITY_GATE) continue; // quality gate (plan Step 7)

    const ciSet = new Set(p.ci);
    let matchedMarkers = 0;
    const matched: string[] = [];
    for (const m of dedupMarkers)
      if (ciSet.has(m)) {
        matchedMarkers++;
        matched.push(m);
      }

    let traitBoost = 0;
    for (const t of traitBoosts) if (p.tr.includes(t)) traitBoost++;

    let retailBoost = 0;
    if (p.rt && p.rt.length > 0) {
      retailBoost += 2;
      if (p.rt.includes('goldapple')) retailBoost += 1;
    }

    // Popularity proxy nudges buyable, well-known products up (plan Step 7).
    const popBoost = Math.round((p.pop ?? 0) / 25); // 0..4

    const score = 3 * matchedMarkers + traitBoost + retailBoost + popBoost;
    const totalSignals = dedupMarkers.length;
    const percent = totalSignals > 0 ? Math.round((100 * matchedMarkers) / totalSignals) : 0;
    results.push({ product: p, score, percent, matchedMarkers, totalSignals, matched });
  }

  results.sort(
    (a, b) =>
      b.score - a.score ||
      b.percent - a.percent ||
      (b.product.rt?.length ?? 0) - (a.product.rt?.length ?? 0) ||
      b.product.ci.length - a.product.ci.length,
  );
  return results.slice(0, limit);
}
