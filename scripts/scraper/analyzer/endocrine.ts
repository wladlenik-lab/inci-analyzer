/**
 * P1.6: Endocrine disruptor analysis.
 * Flags ingredients with hormone-disrupting potential.
 */

import type { AnalyzedIngredient, EndocrineAnalysis } from './types.js';

const SEVERITY_MAP: Record<string, 'high' | 'medium' | 'low'> = {
  oxybenzone: 'high',
  'octinoxate (ethylhexyl methoxycinnamate)': 'medium',
  'homosalate': 'medium',
  'propylparaben': 'medium',
  'butylparaben': 'high',
  'isobutylparaben': 'high',
  'isopropylparaben': 'high',
  'benzylparaben': 'medium',
  'phenylparaben': 'medium',
  'methylparaben': 'low',
  'ethylparaben': 'low',
  'bpa (bisphenol a)': 'high',
  'triclosan': 'high',
  'triclocarban': 'high',
  'phthalate': 'high',
  'dep (diethyl phthalate)': 'high',
  'dbp (dibutyl phthalate)': 'high',
};

/**
 * Analyze ingredient list for endocrine disruptors.
 */
export function analyzeEndocrine(
  ingredients: AnalyzedIngredient[]
): EndocrineAnalysis {
  const disruptors: EndocrineAnalysis['disruptors'] = [];

  for (const ing of ingredients) {
    const e = ing.entry;
    if (!e) continue;

    const isDisruptor = e.endocrineDisruptor === true;
    if (!isDisruptor) continue;

    const severity = SEVERITY_MAP[ing.name] ?? 'medium';
    const note = severity === 'high'
      ? 'Strong endocrine disruptor; avoid if possible.'
      : severity === 'medium'
        ? 'Moderate endocrine concern; use with caution.'
        : 'Weak endocrine signal; limited data.';

    disruptors.push({ name: ing.name, severity, note });
  }

  // Severity score 0–10
  const severityScore = disruptors.reduce((sum, d) => {
    const weight = d.severity === 'high' ? 3 : d.severity === 'medium' ? 2 : 1;
    return sum + weight;
  }, 0);

  const cappedScore = Math.min(10, severityScore);

  const summary = disruptors.length === 0
    ? 'No known endocrine disruptors detected.'
    : `${disruptors.length} endocrine disruptor(s) found. Severity score: ${cappedScore}/10.`;

  return {
    hasDisruptors: disruptors.length > 0,
    disruptors: disruptors.sort((a, b) => {
      const order = { high: 3, medium: 2, low: 1 };
      return order[b.severity] - order[a.severity];
    }),
    severityScore: cappedScore,
    summary,
  };
}
