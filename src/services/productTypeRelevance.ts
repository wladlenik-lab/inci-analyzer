import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import { isPerformanceRelevantActive } from './scoring/activeEvidenceScoring';
import {
  isBeneficialFermentName,
  isGrowthFactorLikeName,
  isPeptideLikeName,
} from './ingredientSignalFamilies';

/**
 * Product-family-aware display filter for COSING functions. Removes clearly
 * off-domain functions so a face serum doesn't list "oral care" or hair-only
 * functions (and vice versa). Used only where the product type is known (the
 * analysis result); the generic ingredient reference page still lists every
 * COSING function.
 */
const HAIR_PRODUCT_TYPES = new Set([
  'shampoo',
  'conditioner',
  'hair_mask',
  'hair_oil',
  'hair_serum',
  'leave_in',
  'scalp_care',
  'scalp_scrub',
  'hair_spf',
  'styling',
]);
// Functions that never describe a face/hair cosmetic (this app's scope).
const OFF_DOMAIN_FUNCTIONS = new Set([
  'oral_care',
  'depilatory',
  'antiperspirant',
  'deodorant',
  'tanning',
]);
// Hair/scalp-specific functions — noise on a face product.
const HAIR_ONLY_FUNCTIONS = new Set([
  'hair_conditioning',
  'hair_dyeing',
  'hair_fixing',
  'detangling',
  'antistatic',
  'scalp_soothing',
  'dandruff_control',
  'growth_stimulation',
  'heat_protection',
  'frizz_control',
  'bond_repair',
]);
const fnKey = (f: string) => (f || '').trim().toLowerCase().replace(/\s+/g, '_');
export function relevantDisplayFunctions(
  functions: string[] | undefined,
  productType: string | undefined,
): string[] {
  const list = Array.isArray(functions) ? functions : [];
  const isHair = HAIR_PRODUCT_TYPES.has((productType || '').toLowerCase());
  return list.filter((f) => {
    const k = fnKey(f);
    if (OFF_DOMAIN_FUNCTIONS.has(k)) return false;
    if (!isHair && HAIR_ONLY_FUNCTIONS.has(k)) return false;
    return true;
  });
}

const SUPPORTIVE_SIGNAL_CATEGORIES = new Set<IngredientDBEntry['category']>([
  'active',
  'antioxidant',
  'humectant',
  'moisturizer',
  'peptide',
  'soothing',
]);

type ProductRelevanceProfile = {
  exactTypes: string[];
  functionMarkers: string[];
  primaryCategories?: IngredientDBEntry['category'][];
  supportiveCategories?: IngredientDBEntry['category'][];
  hairAware?: boolean;
};

const PRODUCT_RELEVANCE_PROFILES: ProductRelevanceProfile[] = [
  {
    exactTypes: ['toner', 'essence'],
    functionMarkers: [
      'hydration',
      'humectant',
      'soothing',
      'anti_inflammatory',
      'exfoliation',
      'brightening',
      'anti_acne',
      'sebum',
    ],
    supportiveCategories: ['active', 'humectant', 'moisturizer', 'soothing', 'antioxidant'],
  },
  {
    exactTypes: ['serum', 'retinol', 'exfoliant', 'spot_treatment'],
    functionMarkers: [
      'anti_aging',
      'brightening',
      'anti_acne',
      'exfoliation',
      'cell_renewal',
      'barrier',
      'hydration',
    ],
    primaryCategories: ['active', 'peptide', 'antioxidant'],
    supportiveCategories: ['soothing', 'humectant', 'moisturizer'],
  },
  {
    exactTypes: ['cream', 'moisturizer', 'eye_cream'],
    functionMarkers: [
      'barrier',
      'hydration',
      'soothing',
      'anti_inflammatory',
      'anti_aging',
      'brightening',
    ],
    primaryCategories: ['humectant', 'moisturizer', 'soothing', 'active'],
    supportiveCategories: ['peptide', 'antioxidant', 'emollient'],
  },
  {
    exactTypes: ['cleanser'],
    functionMarkers: ['anti_acne', 'soothing', 'hydration', 'barrier'],
    supportiveCategories: ['humectant', 'soothing', 'active'],
  },
  {
    exactTypes: ['scalp_care', 'hair_serum', 'leave_in', 'hair_mask'],
    functionMarkers: ['soothing', 'anti_inflammatory', 'hydration', 'conditioning', 'repair'],
    primaryCategories: ['active', 'soothing'],
    supportiveCategories: ['humectant', 'moisturizer'],
    hairAware: true,
  },
  {
    // Остальные волосные типы: без профиля они падали в общий кожный fallback
    // (isPerformanceRelevantActive), из-за чего функциональная база волос
    // (полимеры, силиконы, катионные ПАВ, масла) получала заниженную релевантность.
    exactTypes: ['shampoo', 'conditioner', 'hair_oil', 'hair_spf', 'styling', 'scalp_scrub'],
    functionMarkers: [
      'cleansing',
      'conditioning',
      'smoothing',
      'strengthening',
      'hydration',
      'soothing',
      'film_forming',
      'hold',
      'dandruff_control',
      'sun_protection',
    ],
    primaryCategories: ['active', 'soothing'],
    supportiveCategories: ['humectant', 'moisturizer', 'emollient'],
    hairAware: true,
  },
];

function normalizeFunctions(functions: string[] | null | undefined): string[] {
  return (functions || []).map((fn) => fn.toLowerCase());
}

function hasMarker(functions: string[], markers: string[]): boolean {
  return functions.some((fn) => markers.some((marker) => fn.includes(marker)));
}

function getFamilyRelevanceScore(type: string, db: IngredientDBEntry): number | null {
  const name = db.name || '';

  if (isGrowthFactorLikeName(name)) {
    if (['serum', 'retinol', 'spot_treatment'].includes(type)) return 0.99;
    if (['cream', 'moisturizer', 'eye_cream'].includes(type)) return 0.94;
    if (['toner', 'essence'].includes(type)) return 0.82;
    return 0.9;
  }

  if (isPeptideLikeName(name) || db.category === 'peptide') {
    if (['serum', 'retinol', 'spot_treatment'].includes(type)) return 0.97;
    if (['cream', 'moisturizer', 'eye_cream'].includes(type)) return 0.9;
    if (['toner', 'essence'].includes(type)) return 0.78;
    return 0.86;
  }

  if (isBeneficialFermentName(name)) {
    if (['toner', 'essence'].includes(type)) return 0.96;
    if (['serum', 'retinol', 'spot_treatment'].includes(type)) return 0.88;
    if (['cream', 'moisturizer', 'eye_cream'].includes(type)) return 0.84;
    return 0.8;
  }

  return null;
}

export function isSupportiveSignalCategory(db: IngredientDBEntry | null | undefined): boolean {
  return !!db && SUPPORTIVE_SIGNAL_CATEGORIES.has(db.category);
}

export function scoreProductTypeRelevance(
  productType: string | undefined,
  db: IngredientDBEntry | null | undefined,
): number {
  if (!db) return 0.35;

  const type = (productType || '').toLowerCase();
  const functions = normalizeFunctions(db.functions);
  const profile = PRODUCT_RELEVANCE_PROFILES.find((item) => item.exactTypes.includes(type));

  if (!profile) {
    return isPerformanceRelevantActive(db) ? 0.75 : isSupportiveSignalCategory(db) ? 0.58 : 0.35;
  }

  if (profile.hairAware && (db.hairFunctions || []).length > 0) {
    return 0.92;
  }

  const familyScore = getFamilyRelevanceScore(type, db);
  if (familyScore != null) {
    return familyScore;
  }

  if (hasMarker(functions, profile.functionMarkers)) {
    return profile.primaryCategories?.includes(db.category) ? 0.98 : 0.94;
  }

  if (profile.primaryCategories?.includes(db.category)) {
    return 0.88;
  }

  if (profile.supportiveCategories?.includes(db.category) || isSupportiveSignalCategory(db)) {
    return 0.7;
  }

  if (isPerformanceRelevantActive(db)) {
    return 0.68;
  }

  return 0.35;
}
