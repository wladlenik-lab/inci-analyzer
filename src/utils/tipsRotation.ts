/**
 * Seeded daily tip rotation.
 *
 * The rotation is deterministic per calendar day: the same day always yields
 * the same visible tips. Contextual pools (care goals / skin type) are mixed
 * into the daily selection when the user profile provides them.
 */

/** Fisher–Yates shuffle driven by a simple LCG so results are reproducible. */
export function seededShuffle<T>(array: T[], seed: number): T[] {
  const shuffled = [...array];
  let currentIndex = shuffled.length;
  let state = seed % 233280;

  const seededRandom = () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };

  while (currentIndex > 0) {
    const randomIndex = Math.floor(seededRandom() * currentIndex);
    currentIndex--;
    [shuffled[currentIndex], shuffled[randomIndex]] = [
      shuffled[randomIndex],
      shuffled[currentIndex],
    ];
  }

  return shuffled;
}

/** Day-of-year seed (stable within one calendar day, changes daily). */
export function getDaySeed(date: Date = new Date()): number {
  const startOfYear = new Date(date.getFullYear(), 0, 0).getTime();
  return Math.floor((date.getTime() - startOfYear) / 1000 / 60 / 60 / 24);
}

/** How many contextual tips are mixed into the daily carousel at most. */
export const MAX_CONTEXT_TIPS = 3;
/** Total tips shown per day in the home carousel. */
export const DAILY_TIP_LIMIT = 10;

/**
 * Picks up to `max` unique tips from the given contextual pools.
 * Deterministic for a given seed.
 */
export function pickContextTips(
  pools: string[][],
  seed: number,
  max: number = MAX_CONTEXT_TIPS,
): string[] {
  const flat = pools.flat().filter((tip) => typeof tip === "string" && tip.trim().length > 0);
  const unique = flat.filter((tip, index) => flat.indexOf(tip) === index);
  if (unique.length === 0) return [];
  return seededShuffle(unique, seed * 31 + 7).slice(0, max);
}

/** Fixed slots (0-based) where contextual tips are interleaved into the list. */
const CONTEXT_SLOTS = [1, 4, 7];

/**
 * Builds the daily tip selection:
 * - general tips are seeded-shuffled per day and sliced to fill the limit;
 * - up to `MAX_CONTEXT_TIPS` contextual tips are interleaved at fixed slots,
 *   never duplicating general tips.
 *
 * If the general pool is not larger than the limit, all tips are returned
 * without rotation (nothing to rotate).
 */
export function buildDailyTips(
  allTips: string[],
  contextPools: string[][] = [],
  daySeed: number = getDaySeed(),
  limit: number = DAILY_TIP_LIMIT,
): string[] {
  const validTips = allTips.filter((tip) => typeof tip === "string" && tip.trim().length > 0);
  if (validTips.length === 0) return [];
  if (validTips.length <= limit) return [...validTips];

  const contextTips = pickContextTips(contextPools, daySeed);
  const generalTips = seededShuffle(
    validTips.filter((tip) => !contextTips.includes(tip)),
    daySeed,
  ).slice(0, limit - contextTips.length);

  const result = [...generalTips];
  contextTips.forEach((tip, index) => {
    const slot = CONTEXT_SLOTS[index] ?? result.length;
    result.splice(Math.min(slot, result.length), 0, tip);
  });

  return result;
}
