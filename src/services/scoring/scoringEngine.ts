import { ANALYZER_SCORING_MANIFEST } from './analyzerManifest';
import { computeWeightedScore, validateWeightConfiguration } from './calibration';

export interface DimensionScoreInput {
  id: string; // Ключ из объекта weights в манифесте (например, 'concentration')
  score: number; // 0-100
}

export function calculateScoreFromManifest(
  analyzerId: string,
  modeId: string,
  dimensionScores: DimensionScoreInput[],
): {
  overallScore: number;
  weightsUsed: Record<string, number>;
  baselineBonus: number;
} {
  const manifest = ANALYZER_SCORING_MANIFEST.find((m) => m.analyzerId === analyzerId);
  if (!manifest) {
    // Fallback if not found, should not happen in production
    console.warn(`[ScoringEngine] Analyzer ${analyzerId} not found in manifest`);
    const avgWeight = 1 / dimensionScores.length;
    return {
      overallScore: computeWeightedScore(
        dimensionScores.map((d) => ({ score: d.score, weight: avgWeight })),
        0,
      ),
      weightsUsed: Object.fromEntries(dimensionScores.map((d) => [d.id, avgWeight])),
      baselineBonus: 0,
    };
  }

  const mode = manifest.modes.find((m) => m.modeId === modeId) || manifest.modes[0];
  const { normalizedWeights } = validateWeightConfiguration(mode.weights);

  const dimensionsToCompute = dimensionScores.map((d) => {
    const weight = normalizedWeights[d.id] ?? 0;
    return { score: d.score, weight };
  });

  const overallScore = computeWeightedScore(dimensionsToCompute, mode.baselineBonus || 0);

  return {
    overallScore,
    weightsUsed: normalizedWeights,
    baselineBonus: mode.baselineBonus || 0,
  };
}
