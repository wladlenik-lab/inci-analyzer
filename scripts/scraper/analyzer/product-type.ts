/**
 * P1.8: Product-type scoring.
 * Evaluates whether a formulation fits its claimed product category.
 */

import type { AnalyzedIngredient, ProductCategory, ProductTypeScore } from './types.js';

interface CategoryExpectation {
  requiredCategories: string[]; // must have at least one
  requiredFunctions: string[]; // must have at least one
  niceToHaveFunctions: string[];
  redFlagFunctions: string[]; // if present, score drops
  redFlagCategories: string[];
  minIngredients: number;
}

const EXPECTATIONS: Record<ProductCategory, CategoryExpectation> = {
  cleanser: {
    requiredCategories: ['surfactant'],
    requiredFunctions: ['cleansing'],
    niceToHaveFunctions: ['foaming', 'gentle', 'hydration'],
    redFlagFunctions: ['occlusive', 'comedogenic'],
    redFlagCategories: [],
    minIngredients: 5,
  },
  serum: {
    requiredCategories: ['active', 'humectant', 'antioxidant'],
    requiredFunctions: [],
    niceToHaveFunctions: ['hydration', 'brightening', 'anti_aging', 'barrier_repair'],
    redFlagFunctions: ['occlusive'],
    redFlagCategories: ['surfactant'],
    minIngredients: 3,
  },
  moisturizer: {
    requiredCategories: ['emollient', 'humectant', 'active'],
    requiredFunctions: ['hydration', 'emollient', 'occlusive', 'barrier_repair'],
    niceToHaveFunctions: ['soothing', 'anti_aging'],
    redFlagFunctions: ['cleansing', 'foaming'],
    redFlagCategories: ['surfactant'],
    minIngredients: 5,
  },
  sunscreen: {
    requiredCategories: ['uv_filter'],
    requiredFunctions: ['uv_protection'],
    niceToHaveFunctions: ['soothing', 'antioxidant'],
    redFlagFunctions: ['photosensitizing'],
    redFlagCategories: [],
    minIngredients: 3,
  },
  toner: {
    requiredCategories: ['humectant', 'active', 'botanical'],
    requiredFunctions: ['hydration', 'ph_balancing'],
    niceToHaveFunctions: ['soothing', 'brightening'],
    redFlagFunctions: ['occlusive'],
    redFlagCategories: ['surfactant'],
    minIngredients: 3,
  },
  mask: {
    requiredCategories: ['active', 'botanical', 'humectant'],
    requiredFunctions: ['hydration', 'pore_cleansing', 'exfoliation', 'soothing'],
    niceToHaveFunctions: ['brightening', 'anti_aging'],
    redFlagFunctions: [],
    redFlagCategories: ['surfactant'],
    minIngredients: 5,
  },
  exfoliant: {
    requiredCategories: ['active'],
    requiredFunctions: ['exfoliation'],
    niceToHaveFunctions: ['brightening', 'anti_aging'],
    redFlagFunctions: ['occlusive'],
    redFlagCategories: ['surfactant'],
    minIngredients: 3,
  },
  'eye cream': {
    requiredCategories: ['emollient', 'active', 'humectant'],
    requiredFunctions: ['hydration', 'anti_aging'],
    niceToHaveFunctions: ['soothing', 'brightening'],
    redFlagFunctions: ['irritating', 'fragrance'],
    redFlagCategories: ['surfactant'],
    minIngredients: 5,
  },
  other: {
    requiredCategories: [],
    requiredFunctions: [],
    niceToHaveFunctions: [],
    redFlagFunctions: [],
    redFlagCategories: [],
    minIngredients: 0,
  },
};

export function scoreProductType(
  ingredients: AnalyzedIngredient[],
  claimedCategory: ProductCategory
): ProductTypeScore {
  const exp = EXPECTATIONS[claimedCategory];
  if (!exp) {
    return {
      category: claimedCategory,
      fitScore: 0,
      requiredPresent: [],
      requiredMissing: [],
      niceToHavePresent: [],
      niceToHaveMissing: [],
      redFlags: [],
      summary: 'Unknown product category.',
    };
  }

  const cats = new Set(ingredients.map((i) => i.entry?.category).filter(Boolean) as string[]);
  const funcs = new Set<string>();
  for (const ing of ingredients) {
    if (ing.entry?.functions) {
      for (const f of ing.entry.functions) funcs.add(f);
    }
  }

  // Required
  const requiredPresent: string[] = [];
  const requiredMissing: string[] = [];
  for (const rc of exp.requiredCategories) {
    if (cats.has(rc)) requiredPresent.push(rc);
    else requiredMissing.push(rc);
  }
  for (const rf of exp.requiredFunctions) {
    if (funcs.has(rf)) requiredPresent.push(rf);
    else requiredMissing.push(rf);
  }

  // Nice to have
  const niceToHavePresent: string[] = [];
  const niceToHaveMissing: string[] = [];
  for (const n of exp.niceToHaveFunctions) {
    if (funcs.has(n)) niceToHavePresent.push(n);
    else niceToHaveMissing.push(n);
  }

  // Red flags
  const redFlags: string[] = [];
  for (const rf of exp.redFlagFunctions) {
    if (funcs.has(rf)) redFlags.push(`Contains ${rf}`);
  }
  for (const rc of exp.redFlagCategories) {
    if (cats.has(rc)) redFlags.push(`Contains ${rc}`);
  }

  // Score calculation
  let score = 50; // base
  score += requiredPresent.length * 15;
  score -= requiredMissing.length * 15;
  score += niceToHavePresent.length * 5;
  score -= redFlags.length * 10;
  if (ingredients.length < exp.minIngredients) score -= 10;

  const fitScore = Math.max(0, Math.min(100, score));

  const summary = buildSummary(fitScore, requiredMissing, redFlags, claimedCategory);

  return {
    category: claimedCategory,
    fitScore,
    requiredPresent,
    requiredMissing,
    niceToHavePresent,
    niceToHaveMissing,
    redFlags,
    summary,
  };
}

function buildSummary(
  score: number,
  missing: string[],
  redFlags: string[],
  category: string
): string {
  if (score >= 80) return `Strong ${category} formulation.`;
  if (score >= 60) {
    const parts: string[] = [`Decent ${category}, but could improve.`];
    if (missing.length > 0) parts.push(`Missing: ${missing.join(', ')}.`);
    if (redFlags.length > 0) parts.push(`Red flags: ${redFlags.join(', ')}.`);
    return parts.join(' ');
  }
  const parts: string[] = [`Weak fit for ${category}.`];
  if (missing.length > 0) parts.push(`Missing: ${missing.join(', ')}.`);
  if (redFlags.length > 0) parts.push(`Red flags: ${redFlags.join(', ')}.`);
  return parts.join(' ');
}
