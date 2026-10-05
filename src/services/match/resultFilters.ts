/**
 * resultFilters.ts — post-ranking filter + sort controls for «Мэтч» results
 * (plan Part B, Step B4). Pure functions over GoalResult[] so the UI stays thin
 * and the logic is unit-testable.
 *
 * IMPORTANT distinction (no "free-from trap"): these are the user's PREFERENCE
 * filters — things they actively want to avoid or seek. Automatic SAFETY
 * (pregnancy + declared allergies) is enforced earlier in goalEngine and is NOT
 * exposed here as a toggle. Preference filters are clearly labeled in the UI.
 */
import type { GoalResult } from './goalEngine';
import type { HairSubCategory } from './productsCompile';

export type SpfFilter = 'any' | 'mineral' | 'chemical';
export type MatchSortMode = 'match' | 'quality' | 'popularity' | 'budget-asc' | 'budget-desc';

export interface MatchResultFilters {
  /** Trait ids the user wants present (e.g. 'no-fragrance', 'vegan-friendly'). */
  freeFrom: string[];
  spf: SpfFilter;
  minSpf?: number;
  hairSub?: HairSubCategory;
  /** Retailer ids; keep products sold at ANY of them. */
  retailers: string[];
}

export const EMPTY_FILTERS: MatchResultFilters = {
  freeFrom: [],
  spf: 'any',
  retailers: [],
};

/** Does a product satisfy every active preference filter? */
export function passesFilters(r: GoalResult, f: MatchResultFilters): boolean {
  const p = r.product;
  for (const trait of f.freeFrom) if (!p.tr.includes(trait)) return false;

  if (f.spf === 'mineral' && !p.tr.includes('mineral-filters')) return false;
  if (f.spf === 'chemical' && !p.tr.includes('chemical-filters')) return false;

  if (f.minSpf != null && (p.spf ?? 0) < f.minSpf) return false;

  if (f.hairSub && p.hc !== f.hairSub) return false;

  if (f.retailers.length > 0) {
    const rt = p.rt ?? [];
    if (!f.retailers.some((id) => rt.includes(id))) return false;
  }
  return true;
}

export function applyFilters(results: GoalResult[], f: MatchResultFilters): GoalResult[] {
  return results.filter((r) => passesFilters(r, f));
}

/** Re-sort an already-ranked list. 'match' preserves the goal-engine order. */
export function sortResults(results: GoalResult[], mode: MatchSortMode): GoalResult[] {
  if (mode === 'match') return results;
  const out = [...results];
  switch (mode) {
    case 'quality':
      out.sort((a, b) => (b.product.q ?? 0) - (a.product.q ?? 0) || b.percent - a.percent);
      break;
    case 'popularity':
      out.sort((a, b) => (b.product.pop ?? 0) - (a.product.pop ?? 0) || b.percent - a.percent);
      break;
    case 'budget-asc':
      out.sort((a, b) => a.product.t - b.product.t || b.score - a.score);
      break;
    case 'budget-desc':
      out.sort((a, b) => b.product.t - a.product.t || b.score - a.score);
      break;
  }
  return out;
}
