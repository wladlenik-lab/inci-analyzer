import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import { isPerformanceRelevantActive } from './scoring/activeEvidenceScoring';
import {
  isBeneficialFermentName,
  isGrowthFactorLikeName,
  isPeptideLikeName,
} from './ingredientSignalFamilies';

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
