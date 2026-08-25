/**
 * Canonical Ingest Registry
 *
 * Centralized normalization for:
 * 1. Ingredient functions (anti aging -> anti_aging)
 * 2. Product categories (face-wash -> cleanser)
 * 3. Synergy/Conflict keys
 *
 * Rules:
 * - NO raw strings in analyzers or routing logic.
 * - ALL data entering the system must pass through these normalizers.
 */

// ═══════════════════════════════════════════════════════════════
//  1. FUNCTION NORMALIZATION
// ═══════════════════════════════════════════════════════════════

const FUNCTION_ALIASES: Record<string, string> = {
  'anti aging': 'anti_aging',
  'anti-aging': 'anti_aging',
  antiage: 'anti_aging',
  'anti acne': 'anti_acne',
  'anti-acne': 'anti_acne',
  'acne control': 'anti_acne',
  'anti inflammatory': 'anti_inflammatory',
  'anti-inflammatory': 'anti_inflammatory',
  'barrier repair': 'barrier_repair',
  'barrier-repair': 'barrier_repair',
  'skin barrier repair': 'barrier_repair',
  'uv protection': 'uv_protection',
  'uv-protection': 'uv_protection',
  'sun protection': 'uv_protection',
  sunscreen: 'uv_protection',
  'pore minimizing': 'pore_care',
  'pore minimising': 'pore_care',
  'pore care': 'pore_care',
  'sebum regulation': 'sebum_control',
  'oil control': 'sebum_control',
  'penetration enhancer': 'penetration_enhancer',
  'penetration-enhancer': 'penetration_enhancer',
  exfoliating: 'exfoliation',
  exfoliant: 'exfoliation',
  'film forming': 'film_forming',
  'film-forming': 'film_forming',
  'scalp soothing': 'scalp_soothing',
  'dandruff control': 'dandruff_control',
  'growth stimulation': 'growth_stimulation',
  'heat protection': 'heat_protection',
  'frizz control': 'frizz_control',
  'bond repair': 'bond_repair',
  'hair conditioning': 'conditioning',
  'ph adjusting': 'ph_adjuster',
  'p h adjusting': 'ph_adjuster',
};

function normalizeFunctionToken(raw: string): string {
  const compact = raw
    .trim()
    .toLowerCase()
    .replace(/[./]+/g, ' ')
    .replace(/[\s-]+/g, ' ')
    .replace(/[^a-z0-9_ ]+/g, '')
    .trim();

  if (!compact) return '';
  return FUNCTION_ALIASES[compact] ?? compact.replace(/\s+/g, '_');
}

export function normalizeIngredientFunctionName(raw: string): string {
  return normalizeFunctionToken(raw);
}

export function normalizeIngredientFunctions(functions: string[] | null | undefined): string[] {
  if (!functions || functions.length === 0) return [];

  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const fn of functions) {
    const canonical = normalizeFunctionToken(fn);
    if (!canonical || seen.has(canonical)) continue;
    seen.add(canonical);
    normalized.push(canonical);
  }

  return normalized;
}

export function hasNormalizedFunction(
  functions: string[] | null | undefined,
  target: string,
): boolean {
  const canonicalTarget = normalizeFunctionToken(target);
  return normalizeIngredientFunctions(functions).includes(canonicalTarget);
}

// ═══════════════════════════════════════════════════════════════
//  2. CATEGORY NORMALIZATION
// ═══════════════════════════════════════════════════════════════

const CATEGORY_ALIASES: Record<string, string> = {
  'face-wash': 'cleanser',
  facewash: 'cleanser',
  cleansing: 'cleanser',
  moisturizer: 'cream',
  moisturiser: 'cream',
  sunscreen: 'spf',
  sunblock: 'spf',
  ampoule: 'essence',
  'eye cream': 'eye_cream',
  'eye-cream': 'eye_cream',
  'face oil': 'face_oil',
  'face-oil': 'face_oil',
  'spot treatment': 'spot_treatment',
  'spot-treatment': 'spot_treatment',
  'hair mask': 'hair_mask',
  'hair-mask': 'hair_mask',
  'hair oil': 'hair_oil',
  'hair-oil': 'hair_oil',
  'hair serum': 'hair_serum',
  'hair-serum': 'hair_serum',
  'leave in': 'leave_in',
  'leave-in': 'leave_in',
  'scalp care': 'scalp_care',
  'scalp-care': 'scalp_care',
  'hair spf': 'hair_spf',
  'hair-spf': 'hair_spf',
  'scalp scrub': 'scalp_scrub',
  'scalp-scrub': 'scalp_scrub',
};

export function normalizeCategory(rawCategoryId: string): string {
  const compact = rawCategoryId.trim().toLowerCase().replace(/\s+/g, '_').replace(/-/g, '_');

  return (
    CATEGORY_ALIASES[compact] || CATEGORY_ALIASES[rawCategoryId.trim().toLowerCase()] || compact
  );
}

// ═══════════════════════════════════════════════════════════════
//  3. INGREDIENT NAME NORMALIZATION (for Keys/Synergies/Conflicts)
// ═══════════════════════════════════════════════════════════════

/**
 * Resolve slash-separated INCI synonyms to the canonical (first) name.
 * e.g. "Aqua/Water/Eau" → "Aqua"
 * e.g. "Butyrospermum Parkii Butter/Shea Butter" → "Butyrospermum Parkii Butter"
 *
 * Exception: chemical numerals like "1,2-Hexanediol" must NOT be split here —
 * those are handled earlier in the pipeline before slashes are processed.
 */
function resolveSlashAlias(name: string): string {
  if (!name.includes('/')) return name;
  // Preserve numeric fractions like C10/30, PEG/PPG-10/1 — they contain digits around slash
  if (/\d\/\d/.test(name)) return name;
  // Preserve compound INCI names (single chemical entity, not a synonym list):
  // "Caprylic/Capric Triglyceride", "PEG-6 Caprylic/Capric Glycerides",
  // "Vinyl Dimethicone/Methicone Silsesquioxane Crosspolymer". Признак: последнее
  // слово имени — химкласс-термин. Списки синонимов ("Aqua/Water/Eau",
  // "...Butter/Shea Butter") так не заканчиваются и по-прежнему сводятся к первому.
  const lastWord =
    name
      .trim()
      .toLowerCase()
      .split(/[\s-]+/)
      .pop() ?? '';
  if (COMPOUND_SLASH_CLASS_WORDS.includes(lastWord)) return name;
  const parts = name.split('/');
  return parts[0].trim();
}

/** Химкласс-суффиксы составных (не синонимных) слэш-имён INCI. */
const COMPOUND_SLASH_CLASS_WORDS = [
  'triglyceride',
  'triglycerides',
  'glycerides',
  'glucoside',
  'crosspolymer',
  'copolymer',
  'caprate',
  'sterols',
];

export function normalizeIngredientName(name: string): string {
  let s = name.trim();

  // Strip trailing dot(s) that are NOT part of an abbreviation like "Ext."
  s = s.replace(/\.$/, '').trim();

  // Strip parenthetical content at end: "Water (Aqua)" → "Water"
  // But keep "(CI 77891)" style colour codes — skip if content looks like a CI number
  s = s.replace(/\s*\((?!CI\s*\d)([^)]*)\)\s*$/, '').trim();

  // Strip percentages like "5%", "0.5%", "5.5 %"
  s = s.replace(/\d+[\.,]?\d*\s*%/g, '').trim();

  // Remove asterisks
  s = s.replace(/\*/g, '').trim();

  // Resolve slash-aliases
  s = resolveSlashAlias(s);

  return s.toLowerCase();
}
