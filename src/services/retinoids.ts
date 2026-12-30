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
  pregnancyCaution?: boolean | null;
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
  // Русские имена, которых нет в реестре: защита не должна зависеть от перевода.
  /ретин(?:ол|ал|ил|оев|оид|оат)|третиноин|адапален|тазаротен/i,
];

export const PREGNANCY_UNSAFE_PATTERNS: RegExp[] = [
  ...RETINOID_PATTERNS,
  /\bhydroquinone\b/i,
  /гидрохинон/i,
  // Pure D4 (octamethylcyclotetrasiloxane) is ECHA CMR Repr. 2 / Annex II #1388.
  /\bcyclotetrasiloxane\b/i,
  // Free acrylamide monomer is CMR / Annex II prohibited.
  /^acrylamide$/i,
];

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

/**
 * Компоненты, которые база помечает pregnancySafe:false, но клинически это
 * НЕ противопоказание: UV-фильтры и ароматические аллергены. Для них честный
 * статус — «осторожно/обсудить с врачом», а не «Стоп-лист»: иначе беременная
 * читательница откажется от санскрина или от всей линейки из-за отдушки.
 * Ретиноиды и гидрохинон остаются в unsafe — их трогать нельзя.
 */
export const PREGNANCY_CAUTION_OVERRIDES: RegExp[] = [
  /\bhomosalate\b/i,
  /\boxybenzone\b/i,
  /\bbenzophenone-3\b/i,
  /\bbenzophenone-4\b/i,
  /\boctocrylene\b/i,
  /\bbutyl methoxydibenzoylmethane\b/i,
  /\bavobenzone\b/i,
  /\bethylhexyl methoxycinnamate\b/i,
  /\boctinoxate\b/i,
  /\bbenzyl salicylate\b/i,
  /\bmethylisothiazolinone\b/i,
  /\bmethylchloroisothiazolinone\b/i,
  // Спирт в косметике сушит и раздражает, но не является тератогеном:
  // «Стоп-лист» на санскрине/лосьоне с alcohol denat — ложная тревога.
  // Честный статус — «осторожно, обсудить с врачом».
  /\balcohol denat\b/i,
  /\bsd alcohol\b/i,
  /\bisopropyl alcohol\b/i,
  // Cyclomethicone — зонтичное INCI-имя для D4/D5/D6: возможны следы D4,
  // но в современных кремах преобладают D5/D6 → «с осторожностью», не «Стоп-лист».
  /\bcyclomethicone\b/i,
];

/**
 * Косметические сополимеры акриламида и таурата под EU Annex III/66 (строгий лимит
 * остаточного мономера 0.1–0.5 mg/kg): в косметике ЕС безопасны и не должны попадать
 * ни в «Стоп-лист», ни в «Осторожно» из-за остаточного мономера в CosIng.
 * Свободный мономер `acrylamide` в это исключение не входит и остаётся заблокированным.
 */
export const PREGNANCY_SAFE_OVERRIDES: RegExp[] = [
  /\bacrylamide\s*\/\s*sodium acryloyldimethyltaurate copolymer\b/i,
  /\bacrylamide\s*\/\s*sodium acryloyldimethyltaurate\s*\/\s*acrylic acid copolymer\b/i,
  /\bsodium acrylate\s*\/\s*sodium acryloyldimethyl taurate\s*\/\s*acrylamide copolymer\b/i,
  /\bsodium acryloyldimethyl taurate\s*\/\s*acrylamide\s*\/\s*vp copolymer\b/i,
];

export function isPregnancySafeOverride(ingredientName: string): boolean {
  return PREGNANCY_SAFE_OVERRIDES.some((pattern) => pattern.test(ingredientName));
}

/**
 * Дешёвый префикс перед регулярками: этот predicate вызывается на каждый
 * ингредиент при разборе (в том числе по всему COSING-индексу), а из ~36 000
 * имён ретиноидов — десятки. Каждый паттерн ниже обязательно содержит одну из
 * этих подстрок, поэтому срез ничего не теряет.
 */
const RETINOID_HINTS = [
  'retin',
  'hpr',
  'tretinoin',
  'adapalene',
  'tazarotene',
  'isotretinoin',
  'ретин',
  'адапален',
  'тазаротен',
];

export function isRetinoidName(ingredientName: string): boolean {
  const lower = ingredientName.toLowerCase();
  if (!RETINOID_HINTS.some((hint) => lower.includes(hint))) {
    return false;
  }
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
  if (isPregnancySafeOverride(ingredientName)) {
    return false;
  }
  // Смягчаемые классы проверяются ДО db-флага: база может ставить false,
  // но «Стоп-лист» для санскрина/отдушки — неверная коммуникация.
  if (PREGNANCY_CAUTION_OVERRIDES.some((pattern) => pattern.test(ingredientName))) {
    return false;
  }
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
  if (isPregnancySafeOverride(ingredientName)) {
    return false;
  }
  if (PREGNANCY_CAUTION_OVERRIDES.some((pattern) => pattern.test(ingredientName))) {
    return true;
  }
  if (dbEntry?.pregnancySafe === false) {
    return false;
  }
  if (dbEntry?.pregnancyCaution === true && !isPregnancyUnsafeIngredient(ingredientName, dbEntry)) {
    return true;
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
  PREGNANCY_SAFE_OVERRIDES,
  isRetinoidName,
  isRetinoid,
  isPregnancySafeOverride,
  isPregnancyUnsafeIngredient,
  isPregnancyCautionIngredient,
  findRetinoids,
};

/** «Retinol Alternative», «Bio-Retinol», «без ретинола»: слово есть, ретиноида нет. */
const RETINOID_CLAIM =
  /(?:retin\w*|ретино\S*)[\s-]*(?:free|alternative|like)|(?:^|[^a-zа-яё])(?:non|no|phyto|plant|bio|без|био|фито)[\s-]*(?:retin\w*|ретино\S*)/gi;
const RETINOID_NAME =
  /retin(?:ol|al|oid|oate)|tretinoin|adapalene|\bretin-?a\b|\bvitamin a\b|ретино[лид]|ретинал|витамин\S* а(?![а-яё])/i;

/** «The Retinol 0.3 Cream», у которого в списке каталога ретинола нет. */
export const namesRetinoid = (title: string): boolean =>
  RETINOID_NAME.test(title.replace(RETINOID_CLAIM, ' '));
