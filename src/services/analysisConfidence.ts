import type { ConcentrationAnalysis, Ingredient, MetricConfidence } from '../types';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import { normalizeIngredientName as cleanName } from '../data/ingestRegistry';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function buildAnalysisConfidence(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  concentrationAnalysis?: ConcentrationAnalysis,
): MetricConfidence {
  if (ingredients.length === 0) {
    return {
      level: 'low',
      source: 'unknown',
      score: 0,
      reason: 'Состав пустой, поэтому достоверный вывод сделать нельзя.',
    };
  }

  const recognizedCount = ingredients.filter((ingredient) =>
    dbMap.has(cleanName(ingredient.name)),
  ).length;
  const evidenceBackedCount = ingredients.filter((ingredient) => {
    const entry = dbMap.get(cleanName(ingredient.name));
    if (!entry) return false;

    return Boolean(
      entry.functions.length > 0 ||
      entry.minEffectivePct != null ||
      entry.synergies.length > 0 ||
      entry.conflicts.length > 0 ||
      entry.skinTypeFit ||
      entry.comedogenic != null ||
      entry.fungalAcneSafe != null,
    );
  }).length;

  const recognizedRatio = recognizedCount / ingredients.length;
  const evidenceRatio = evidenceBackedCount / ingredients.length;
  const concentrationRatio = concentrationAnalysis
    ? clamp(concentrationAnalysis.confidenceScore, 0, 1)
    : null;

  const weightedSignals = [
    { value: recognizedRatio, weight: 0.5 },
    { value: evidenceRatio, weight: 0.3 },
    ...(concentrationRatio != null ? [{ value: concentrationRatio, weight: 0.2 }] : []),
  ];
  const totalWeight = weightedSignals.reduce((sum, item) => sum + item.weight, 0);
  const score = Math.round(
    (weightedSignals.reduce((sum, item) => sum + item.value * item.weight, 0) /
      (totalWeight || 1)) *
      100,
  );

  let level: MetricConfidence['level'] = 'low';
  if (score >= 78) level = 'high';
  else if (score >= 50) level = 'medium';

  let source: MetricConfidence['source'] = 'heuristic';
  if (concentrationRatio != null && concentrationRatio >= 0.6) {
    source = 'inci_position_estimate';
  }
  if (recognizedRatio >= 0.75 && evidenceRatio >= 0.6) {
    source = 'database';
  }

  return {
    level,
    source,
    score,
    reason:
      `Распознано ${Math.round(recognizedRatio * 100)}% состава, ` +
      `для ${Math.round(evidenceRatio * 100)}% компонентов есть функциональные или пороговые данные, ` +
      `надежность концентрационного слоя ${Math.round((concentrationRatio ?? 0) * 100)}%` +
      `${concentrationRatio == null ? ' (слой концентраций не был построен отдельно).' : '.'}`,
  };
}
