/**
 * goalEngine.ts — goal-driven scoring for «Мэтч» (plan Step 6).
 *
 * Signals come from the chosen goal + answered yes/no questions (hidden INCI
 * markers and trait boosts) + the user's saved concerns (product `cf` concern-fit
 * tags). Safety is applied from the profile — never user-toggled — so there is no
 * "free-from trap": pregnancy AND declared allergies are HARD exclusions, high
 * sensitivity favors calm formulas. A retail-availability boost makes top results
 * buyable at the target stores.
 */
import type { FaceAssessment } from './faceTypes';
import type { MatchDb } from './productDb';
import type { MatchProduct, MatchProfileContext } from './types';
import { isNonCareProduct, type BudgetTier, type MatchCategoryId } from './productsCompile';
import { getGoal, questionsFor, type QuestionDef } from '../../data/match-goals';

export interface GoalResult {
  product: MatchProduct;
  face?: FaceAssessment;
  score: number;
  /** Honest metric: % of considered signals matched by this product. */
  percent: number;
  matchedMarkers: number;
  totalSignals: number;
  /** Which signal markers matched (for INCI highlighting). */
  matched: string[];
  /** Calm-formula traits the product carries that we were boosting. */
  matchedTraits: string[];
  /** Concern-fit tags (product.cf) that align with the user's saved concerns. */
  matchedConcerns: string[];
}

export interface GoalFilters {
  category: MatchCategoryId;
  tier?: BudgetTier;
  /** When set, restricts to one hair sub-type (hc). Ignored for non-hair. */
  hairSub?: string;
}

/** Minimum quality score to be recommendable (plan Step 7).
 *  We never surface products that sit at the bottom of our own quality scale. */
export const QUALITY_GATE = 55;

/** Normalize an INCI/allergy string for loose comparison. */
function normToken(s: string): string {
  const base = s
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-zа-яё0-9]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Common INCI synonyms so a user typing "Fragrance" still matches the
  // canonical label "Parfum" (and vice-versa).
  const SYNONYMS: Record<string, string> = {
    fragrance: 'parfum',
    perfume: 'parfum',
    'vitamin e': 'tocopherol',
    'vitamin c': 'ascorbic acid',
  };
  return SYNONYMS[base] ?? base;
}

/**
 * Hard safety check: does the product contain any declared allergen? User
 * allergies are free text ("Fragrance", "Ланолин"), product INCI is canonical
 * lowercase. We exclude on a bidirectional substring overlap (min 3 chars) so
 * "parfum"↔"fragrance" style synonyms and inflections are caught. Safety-first:
 * over-excluding a product the user can still browse elsewhere is preferable to
 * recommending something they react to.
 */
export function allergyExcludes(p: MatchProduct, allergies: string[] | undefined): boolean {
  if (!allergies || allergies.length === 0) return false;
  const ciNorm = p.ci.map(normToken).filter((n) => n.length >= 3);
  for (const raw of allergies) {
    const a = normToken(raw);
    if (a.length < 3) continue;
    if (ciNorm.some((n) => n === a || n.includes(a) || a.includes(n))) return true;
  }
  return false;
}

/**
 * Map app concern keys (onboarding goals / profile.concerns) to the vocabulary
 * used by the knowledge overlay's `bestFor` tags (surfaced per-product in `cf`).
 * Heuristic but curated; unknown concerns simply contribute no tokens.
 */
const CONCERN_TO_CF: Record<string, string[]> = {
  acne: ['acne', 'blemish', 'breakout', 'oily'],
  oily: ['oily', 'shine', 'sebum'],
  pore_care: ['oily', 'large pores', 'pores', 'blackheads'],
  hydration: ['dry', 'dehydrated', 'very dry', 'normal'],
  dryness: ['dry', 'dehydrated', 'very dry'],
  barrier: ['damaged barrier', 'dry', 'eczema', 'barrier', 'very dry'],
  sensitive: ['sensitive', 'irritated', 'redness', 'rosacea', 'eczema'],
  redness: ['redness', 'sensitive', 'rosacea', 'irritated'],
  brightening: ['dull', 'dullness', 'pigmentation', 'dark spots', 'uneven tone', 'radiance'],
  even_tone: ['uneven tone', 'dark spots', 'pigmentation', 'dull'],
  post_acne: ['acne scars', 'dark spots', 'uneven tone', 'post-acne'],
  anti_aging: ['aging', 'wrinkles', 'firming', 'expression lines', 'mature', 'photodamage'],
  antiaging: ['aging', 'wrinkles', 'firming', 'expression lines', 'mature', 'photodamage'],
  wrinkles: ['wrinkles', 'aging', 'fine lines', 'mature'],
  firming: ['firming', 'sagging', 'lifting', 'aging'],
};

/** Concern-fit: how many of the user's concerns does this product's formula tag
 *  as good for? Returns the matched cf tokens (deduped). */
export function concernFit(p: MatchProduct, concerns: string[] | undefined): string[] {
  if (!concerns || concerns.length === 0 || !p.cf || p.cf.length === 0) return [];
  const wanted = new Set<string>();
  for (const c of concerns) for (const tok of CONCERN_TO_CF[c] ?? []) wanted.add(tok);
  if (wanted.size === 0) return [];
  const out = new Set<string>();
  for (const tag of p.cf) {
    const t = normToken(tag);
    for (const w of wanted) if (t === normToken(w) || t.includes(normToken(w))) out.add(tag);
  }
  return [...out];
}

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

/** Position at which an INCI entry is still "early" enough to signal a working
 *  amount (label order = descending concentration; preservatives/actives at the
 *  tail are real but not necessarily potent). */
const EARLY_POS = 7;

export function rankByGoal(
  db: MatchDb,
  filters: GoalFilters,
  goalId: string,
  answers: Record<string, boolean>,
  profile: MatchProfileContext,
  limit = Infinity,
): GoalResult[] {
  const { markers, traitBoosts } = collectSignals(goalId, answers, filters.category, profile);
  const dedupMarkers = [...new Set(markers)];

  const results: GoalResult[] = [];
  for (const p of db.products) {
    if (!p.c.includes(filters.category)) continue;
    // Декоративная косметика и ароматы попадают в уходовые категории каталога;
    // поиск «Мэтча» их уже отсеивает — анкета обязана давать тот же ответ
    // (`isNonCareProduct` общий для обеих поверхностей).
    if (isNonCareProduct(p)) continue;
    if (filters.tier !== undefined && p.t !== filters.tier) continue;
    if (filters.hairSub && p.hc !== filters.hairSub) continue;
    if (profile.pregnancy && p.p === 1) continue; // hard safety exclusion
    if (allergyExcludes(p, profile.allergies)) continue; // hard safety exclusion
    if ((p.q ?? 0) < QUALITY_GATE) continue; // quality gate (plan Step 7)

    // ci is label-ordered; index doubles as a rough concentration proxy.
    const positionOf = new Map<string, number>();
    p.ci.forEach((n, idx) => {
      if (!positionOf.has(n)) positionOf.set(n, idx);
    });
    let matchedMarkers = 0;
    let earlyMatches = 0;
    const matched: string[] = [];
    for (const m of dedupMarkers) {
      const pos = positionOf.get(m);
      if (pos !== undefined) {
        matchedMarkers++;
        matched.push(m);
        if (pos <= EARLY_POS) earlyMatches++;
      }
    }

    const matchedTraits = traitBoosts.filter((t) => p.tr.includes(t));
    const traitBoost = matchedTraits.length;

    let retailBoost = 0;
    if (p.rt && p.rt.length > 0) {
      retailBoost += 2;
      if (p.rt.includes('goldapple')) retailBoost += 1;
    }

    // Popularity proxy nudges buyable, well-known products up (plan Step 7).
    const popBoost = Math.round((p.pop ?? 0) / 25); // 0..4

    // Personalization: reward alignment with the user's saved concerns.
    const matchedConcerns = concernFit(p, profile.concerns);
    const concernBoost = Math.min(matchedConcerns.length, 4) * 2;

    const score =
      3 * matchedMarkers + earlyMatches + traitBoost + retailBoost + popBoost + concernBoost;
    const totalSignals = dedupMarkers.length;
    const percent = totalSignals > 0 ? Math.round((100 * matchedMarkers) / totalSignals) : 0;
    results.push({
      product: p,
      score,
      percent,
      matchedMarkers,
      totalSignals,
      matched,
      matchedTraits,
      matchedConcerns,
    });
  }

  // Order by how well the product serves the goal, then by our own quality and
  // buyability — NOT by INCI length (a long list is often a noisier scrape).
  results.sort(
    (a, b) =>
      b.score - a.score ||
      b.percent - a.percent ||
      (b.product.q ?? 0) - (a.product.q ?? 0) ||
      (b.product.pop ?? 0) - (a.product.pop ?? 0) ||
      a.product.ci.length - b.product.ci.length ||
      a.product.i.localeCompare(b.product.i),
  );
  // Возвращаем ПОЛНЫЙ отсортированный набор подходящих средств (limit=Infinity
  // по умолчанию). Обрезка до видимых N делается в UI ПОСЛЕ применения
  // пользовательских фильтров/сортировки, иначе фильтр не достал бы товары
  // ниже топ-20 (finding #6).
  return results.slice(0, limit);
}
