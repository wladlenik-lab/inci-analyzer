/**
 * Единый registry для ретиноидов и pregnancy-unsafe классов.
 *
 * WHY:
 * - раньше разные модули распознавали разные формы ретиноидов;
 * - часть логики смотрела только на DB-entry и пропускала unresolved ингредиенты;
 * - из-за этого warnings / next steps / routine analysis расходились между собой.
 */

type BasicDbEntry = {
  category?: string;
  functions?: string[];
  name?: string;
  pregnancySafe?: boolean | null;
};

export const RETINOID_KEYWORDS = [
  'retinol',
  'retinal',
  'retinaldehyde',
  'retinoic acid',
  'retinyl palmitate',
  'retinyl acetate',
  'retinyl linoleate',
  'retinyl propionate',
  'retinyl retinoate',
  'hydroxypinacolone retinoate',
  'hpr',
  'tretinoin',
  'adapalene',
  'tazarotene',
  'isotretinoin',
  'granactive retinoid',
];

export const RETINOID_PATTERNS: RegExp[] = [
  /\bretinol\b/i,
  /\bretinal(?:dehyde)?\b/i,
  /\bretinoic acid\b/i,
  /\bretinyl\b/i,
  /\bhydroxypinacolone retinoate\b/i,
  /\bgranactive retinoid\b/i,
  /\bhpr\b/i,
  /\btretinoin\b/i,
  /\badapalene\b/i,
  /\btazarotene\b/i,
  /\bisotretinoin\b/i,
];

export const PREGNANCY_UNSAFE_PATTERNS: RegExp[] = [...RETINOID_PATTERNS, /\bhydroquinone\b/i];

export const PREGNANCY_CAUTION_PATTERNS: RegExp[] = [
  /\bsalicylic acid\b/i,
  /\bbenzoyl peroxide\b/i,
  // AHA при беременности: безопасны в низких косметических дозах (консенсус derm/SCCS,
  // ≤10%), но высокие пилинги 20-30% не рекомендованы → «с осторожностью», не «избегать».
  // Данные pregnancySafe для них = null (не false), поэтому резолвер даёт caution.
  /\bglycolic acid\b/i,
  /\blactic acid\b/i,
  /\bmandelic acid\b/i,
];

export function isRetinoidName(ingredientName: string): boolean {
  return RETINOID_PATTERNS.some((pattern) => pattern.test(ingredientName));
}

export function isRetinoid(ingredientName: string, dbEntry?: BasicDbEntry): boolean {
  if (isRetinoidName(ingredientName)) {
    return true;
  }

  if (!dbEntry) {
    return false;
  }

  const dbLowerName = (dbEntry.name || '').toLowerCase();
  const hasAntiAgingFunction = (dbEntry.functions || []).some((fn) =>
    fn.toLowerCase().includes('anti_aging'),
  );

  return (
    dbEntry.category === 'active' &&
    hasAntiAgingFunction &&
    (isRetinoidName(dbLowerName) || dbLowerName.includes('retin') || dbLowerName.includes('hpr'))
  );
}

export function isPregnancyUnsafeIngredient(
  ingredientName: string,
  dbEntry?: BasicDbEntry,
): boolean {
  // WHY: если база не распознала ингредиент, safety fallback все равно должен
  // сработать по названию для известных pregnancy-unsafe классов.
  if (PREGNANCY_UNSAFE_PATTERNS.some((pattern) => pattern.test(ingredientName))) {
    return true;
  }

  if (dbEntry?.pregnancySafe === false) {
    return true;
  }

  return isRetinoid(ingredientName, dbEntry);
}

export function isPregnancyCautionIngredient(
  ingredientName: string,
  dbEntry?: BasicDbEntry,
): boolean {
  if (dbEntry?.pregnancySafe === false) {
    return false;
  }

  return PREGNANCY_CAUTION_PATTERNS.some((pattern) => pattern.test(ingredientName));
}

export function findRetinoids(
  ingredients: Array<{ name: string; position: number }>,
  dbMap: Map<string, BasicDbEntry>,
  cleanNameFn: (name: string) => string,
): Array<{ name: string; position: number }> {
  return ingredients.filter((ing) => {
    const dbEntry = dbMap.get(cleanNameFn(ing.name));
    return isRetinoid(ing.name, dbEntry);
  });
}

export default {
  RETINOID_KEYWORDS,
  RETINOID_PATTERNS,
  PREGNANCY_UNSAFE_PATTERNS,
  PREGNANCY_CAUTION_PATTERNS,
  isRetinoidName,
  isRetinoid,
  isPregnancyUnsafeIngredient,
  isPregnancyCautionIngredient,
  findRetinoids,
};
