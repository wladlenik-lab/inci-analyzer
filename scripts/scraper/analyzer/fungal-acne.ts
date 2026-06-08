/**
 * P1.5: Fungal acne safety checker.
 * Identifies ingredients unsafe for Malassezia (fungal acne) prone skin.
 */

import type { AnalyzedIngredient, FungalAcneAnalysis } from './types.js';

/**
 * Analyze ingredient list for fungal acne safety.
 * An ingredient is flagged if its entry has fungalAcneSafe === false.
 */
export function analyzeFungalAcne(
  ingredients: AnalyzedIngredient[]
): FungalAcneAnalysis {
  const flagged: FungalAcneAnalysis['flaggedIngredients'] = [];

  for (const ing of ingredients) {
    const e = ing.entry;
    if (!e || e.fungalAcneSafe === null || e.fungalAcneSafe === undefined) {
      continue;
    }
    if (e.fungalAcneSafe === false) {
      flagged.push({
        name: ing.name,
        reason: e.category === 'emollient'
          ? 'Fatty acid / oil base feeds Malassezia yeast.'
          : e.category === 'surfactant'
            ? 'May disrupt skin barrier and promote yeast overgrowth.'
            : 'Known trigger for fungal acne.',
      });
    }
  }

  const isSafe = flagged.length === 0;

  let summary: string;
  if (isSafe) {
    summary = 'All known ingredients are safe for fungal acne prone skin.';
  } else {
    const names = flagged.map((f) => f.name).join(', ');
    summary = `${flagged.length} ingredient(s) may trigger fungal acne: ${names}.`;
  }

  return { isSafe, flaggedIngredients: flagged, summary };
}
