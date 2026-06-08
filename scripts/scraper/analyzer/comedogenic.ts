/**
 * P1.2: Comedogenic analysis.
 * Computes a weighted product-level comedogenic index and risk classification.
 */

import type { AnalyzedIngredient, ComedogenicAnalysis } from './types.js';

/**
 * Calculate product comedogenic index (0–5 scale).
 * Weighted by ingredient severity; rating-3 ingredients count double.
 */
export function analyzeComedogenic(
  ingredients: AnalyzedIngredient[]
): ComedogenicAnalysis {
  let weightedSum = 0;
  let weightSum = 0;
  const flagged: ComedogenicAnalysis['flaggedIngredients'] = [];

  for (const ing of ingredients) {
    const c = ing.entry?.comedogenic;
    if (c === null || c === undefined) continue;

    const weight = ing.entry?.rating === 3 ? 2 : 1;
    weightedSum += c * weight;
    weightSum += weight;

    if (c >= 3) {
      flagged.push({ name: ing.name, rating: c });
    }
  }

  const productIndex = weightSum > 0 ? weightedSum / weightSum : 0;
  const roundedIndex = Math.round(productIndex * 10) / 10;

  let riskLevel: ComedogenicAnalysis['riskLevel'];
  if (roundedIndex <= 1) riskLevel = 'none';
  else if (roundedIndex <= 2) riskLevel = 'low';
  else if (roundedIndex <= 3) riskLevel = 'moderate';
  else if (roundedIndex <= 4) riskLevel = 'high';
  else riskLevel = 'very_high';

  const summary = buildSummary(roundedIndex, riskLevel, flagged);

  return {
    productIndex: roundedIndex,
    riskLevel,
    flaggedIngredients: flagged.sort((a, b) => b.rating - a.rating),
    summary,
  };
}

function buildSummary(
  index: number,
  risk: ComedogenicAnalysis['riskLevel'],
  flagged: ComedogenicAnalysis['flaggedIngredients']
): string {
  const levelMap: Record<string, string> = {
    none: 'This product is unlikely to clog pores.',
    low: 'Low pore-clogging risk for most people.',
    moderate: 'Moderate comedogenic risk. Caution for acne-prone skin.',
    high: 'High pore-clogging potential. Not recommended for oily/acne-prone skin.',
    very_high: 'Very high comedogenic risk. Avoid if you are acne-prone.',
  };

  let s = levelMap[risk] || '';
  if (flagged.length > 0) {
    const names = flagged.map((f) => `${f.name} (${f.rating}/5)`).join(', ');
    s += ` Flagged: ${names}.`;
  }
  return s;
}
