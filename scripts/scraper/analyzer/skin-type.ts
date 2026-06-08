/**
 * P1.1: Skin-type scoring engine.
 * Scores a product's ingredient list for fit against each skin type.
 */

import type { AnalyzedIngredient, SkinType, SkinTypeScore } from './types.js';

const SKIN_TYPES: SkinType[] = ['oily', 'dry', 'sensitive', 'acne'];

/**
 * Calculate skin-type fit score for a single ingredient.
 * fit values: -1 (bad), 0 (neutral), +1 (good)
 */
function ingredientFit(
  ing: AnalyzedIngredient,
  skinType: SkinType
): { impact: number; reason: string } {
  const e = ing.entry;
  if (!e) return { impact: 0, reason: `${ing.name}: no data` };
  if (!e.skinTypeFit) return { impact: 0, reason: `${ing.name}: no skin-type data` };

  const val = e.skinTypeFit[skinType];
  if (val === 1) return { impact: +1, reason: `${ing.name}: excellent for ${skinType}` };
  if (val === -1) return { impact: -1, reason: `${ing.name}: avoid for ${skinType}` };
  return { impact: 0, reason: `${ing.name}: neutral for ${skinType}` };
}

/**
 * Score a list of ingredients for a given skin type.
 * Returns score from -1 (avoid) to +1 (excellent).
 */
export function scoreSkinType(
  ingredients: AnalyzedIngredient[],
  skinType: SkinType
): SkinTypeScore {
  const contributors: SkinTypeScore['contributors'] = [];
  let weightedSum = 0;
  let weightSum = 0;

  for (const ing of ingredients) {
    const { impact, reason } = ingredientFit(ing, skinType);
    const weight = ing.entry?.rating === 3 ? 2 : ing.entry?.rating === 2 ? 1.5 : 1;

    if (impact !== 0) {
      contributors.push({ ingredient: ing.name, impact, reason });
    }

    weightedSum += impact * weight;
    weightSum += weight;
  }

  // Normalize to [-1, 1]
  const rawScore = weightSum > 0 ? weightedSum / weightSum : 0;
  const score = Math.max(-1, Math.min(1, rawScore));

  let rating: SkinTypeScore['rating'];
  if (score >= 0.6) rating = 'excellent';
  else if (score >= 0.2) rating = 'good';
  else if (score >= -0.2) rating = 'neutral';
  else if (score >= -0.6) rating = 'poor';
  else rating = 'avoid';

  return { skinType, score, rating, contributors };
}

/**
 * Score all four skin types at once.
 */
export function scoreAllSkinTypes(
  ingredients: AnalyzedIngredient[]
): Record<SkinType, SkinTypeScore> {
  return {
    oily: scoreSkinType(ingredients, 'oily'),
    dry: scoreSkinType(ingredients, 'dry'),
    sensitive: scoreSkinType(ingredients, 'sensitive'),
    acne: scoreSkinType(ingredients, 'acne'),
  };
}
