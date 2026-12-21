import type { IngredientDBEntry } from '../../data/ingredientsDatabase';
import type { ConcentrationThresholdVerdict, KeyActiveConcentration } from '../../types';
import {
  isBeneficialFermentName,
  isCopperPeptideLikeName,
  isGrowthFactorLikeName,
  isLowDoseFermentName,
  isPeptideLikeName,
} from '../ingredientSignalFamilies';

export type ActiveEvidenceTier = 'unsupported' | 'low' | 'medium' | 'high';

export interface ActiveEvidenceScore {
  points: number;
  tier: ActiveEvidenceTier;
  thresholdRatio: number | null;
  potencyMultiplier: number;
  evidenceWeight: number;
  summary: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function hasPerformanceFunction(functions: string[]): boolean {
  return functions.some((fn) =>
    [
      'anti_aging',
      'brightening',
      'anti_acne',
      'exfoliation',
      'cell_renewal',
      'firming',
      'wrinkle',
      'collagen',
      'pigment',
      'depigment',
      'sebum',
      'anti_inflammatory',
    ].some((marker) => fn.includes(marker)),
  );
}

function normalizeFunctions(functions: string[]): string[] {
  return functions.map((fn) => fn.toLowerCase());
}

function looksLikeLowDoseByName(name: string): boolean {
  const normalized = name.toLowerCase();
  return (
    isGrowthFactorLikeName(normalized) ||
    isCopperPeptideLikeName(normalized) ||
    isPeptideLikeName(normalized) ||
    isLowDoseFermentName(normalized) ||
    [
      'adenosine',
      'madecassoside',
      'asiaticoside',
      'asiatic acid',
      'madecassic acid',
      'hydrolyzed sponge',
    ].some((marker) => normalized.includes(marker))
  );
}

export function isLowDosePerformanceActive(dbEntry: IngredientDBEntry | null | undefined): boolean {
  if (!dbEntry) return false;

  // Actives with a confirmed working threshold >= 0.5% follow the standard INCI curve.
  // Niacinamide (2%), zinc PCA (0.5%), AHAs etc. must not inherit the peptide curve.
  if (dbEntry.minEffectivePct != null && dbEntry.minEffectivePct >= 0.5) {
    return false;
  }

  if (dbEntry.minEffectivePct != null && dbEntry.minEffectivePct <= 0.1) {
    return true;
  }

  if (dbEntry.category === 'peptide') {
    return true;
  }

  if (looksLikeLowDoseByName(dbEntry.name)) {
    return true;
  }

  // Function-only fallback: only when the database has no numeric threshold.
  const functions = normalizeFunctions(dbEntry.functions || []);
  if (dbEntry.minEffectivePct == null) {
    return functions.some((fn) =>
      ['anti_aging', 'firming', 'wrinkle', 'collagen', 'cell_renewal'].includes(fn),
    );
  }

  return false;
}

export function isPerformanceRelevantActive(
  dbEntry: IngredientDBEntry | null | undefined,
): boolean {
  if (!dbEntry) return false;
  if (isFormulaBaseIngredient(dbEntry, dbEntry.name)) return false;

  const functions = normalizeFunctions(dbEntry.functions || []);
  return (
    dbEntry.minEffectivePct != null ||
    dbEntry.category === 'peptide' ||
    dbEntry.category === 'active' ||
    dbEntry.category === 'antioxidant' ||
    isGrowthFactorLikeName(dbEntry.name) ||
    isBeneficialFermentName(dbEntry.name) ||
    hasPerformanceFunction(functions) ||
    isLowDosePerformanceActive(dbEntry)
  );
}

/** Water/aqua and non-performance emollient carriers should never enter active scoring. */
export function isFormulaBaseIngredient(
  dbEntry: IngredientDBEntry | null | undefined,
  name: string,
): boolean {
  const normalized = name.toLowerCase().trim();
  if (normalized === 'water' || normalized === 'aqua' || normalized === 'eau') {
    return true;
  }
  if (/^aqua\b/.test(normalized)) return true;

  if (!dbEntry) return false;

  const entryName = dbEntry.name.toLowerCase().trim();
  if (
    (entryName === 'water' || entryName.startsWith('aqua')) &&
    dbEntry.minEffectivePct == null &&
    !hasPerformanceFunction(normalizeFunctions(dbEntry.functions || []))
  ) {
    return true;
  }

  // Emollients such as squalane and caprylic/capric triglyceride can support
  // comfort and barrier function, but their position or bulk dose does not make
  // them targeted treatment actives. Keep them in formula-base scoring and
  // skin-fit analysis; do not count them as working actives in dose summaries.
  if (
    dbEntry.category === 'emollient' &&
    !hasPerformanceFunction(normalizeFunctions(dbEntry.functions || []))
  ) {
    return true;
  }

  return false;
}

function getPotencyMultiplier(dbEntry: IngredientDBEntry): number {
  const threshold = dbEntry.minEffectivePct;
  const normalizedFunctions = (dbEntry.functions || []).map((fn) => fn.toLowerCase());
  const performanceActive = hasPerformanceFunction(normalizedFunctions);

  if (!performanceActive || threshold == null) return 1;
  if (threshold <= 0.1) return 1.35;
  if (threshold <= 0.5) return 1.2;
  if (threshold <= 1) return 1.1;
  return 1;
}

function getEvidenceWeight(item: KeyActiveConcentration): number {
  if (item.source === 'declared_by_brand') return 1;
  if (item.confidence === 'high') return 0.8;
  if (item.confidence === 'medium') return 0.65;
  return 0.45;
}

function getVerdictBasePoints(verdict: ConcentrationThresholdVerdict): number {
  switch (verdict) {
    case 'above_effective_threshold':
      return 24;
    case 'possible_working_range':
      return 18;
    case 'below_likely_threshold':
      return 5;
    case 'insufficient_data':
    default:
      return 4;
  }
}

export function scoreActiveEvidence(
  item: KeyActiveConcentration,
  dbEntry: IngredientDBEntry | null | undefined,
): ActiveEvidenceScore {
  if (!dbEntry) {
    return {
      points: 6,
      tier: 'low',
      thresholdRatio: null,
      potencyMultiplier: 1,
      evidenceWeight: 0.4,
      summary: 'Актив найден, но нет подтвержденной записи в базе для строгой оценки.',
    };
  }

  const evidenceWeight = getEvidenceWeight(item);
  const potencyMultiplier = getPotencyMultiplier(dbEntry);
  const lowDoseActive = isLowDosePerformanceActive(dbEntry);
  const thresholdRatio =
    item.minEffectivePct != null && item.minEffectivePct > 0 && item.estimatedPctValue != null
      ? item.estimatedPctValue / item.minEffectivePct
      : null;

  let points = getVerdictBasePoints(item.verdict) * evidenceWeight * potencyMultiplier;

  if (item.verdict === 'insufficient_data' && lowDoseActive) {
    const lowDoseBase =
      item.source === 'declared_by_brand'
        ? 18
        : item.confidence === 'high'
          ? 14
          : item.confidence === 'medium'
            ? 11
            : 7;
    points = Math.max(points, lowDoseBase);
  }

  if (item.verdict === 'possible_working_range' && thresholdRatio != null) {
    if (thresholdRatio >= 1) points += 4;
    else if (thresholdRatio >= 0.75) points += 2;
  }

  if (item.verdict === 'below_likely_threshold' && item.source !== 'declared_by_brand') {
    points -= 2;
  }

  if (
    item.verdict === 'insufficient_data' &&
    item.source !== 'declared_by_brand' &&
    !lowDoseActive
  ) {
    points -= 1;
  }

  points = clamp(Math.round(points), 0, 32);

  let tier: ActiveEvidenceTier = 'low';
  if (points >= 24) tier = 'high';
  else if (points >= 15 || (lowDoseActive && points >= 10)) tier = 'medium';
  else if (points <= 4) tier = 'unsupported';

  const thresholdSummary =
    thresholdRatio == null
      ? lowDoseActive
        ? 'Для этого low-dose актива точный рабочий порог не подтвержден в базе, поэтому оценка остается осторожной.'
        : 'Порог из базы отсутствует или не удалось оценить относительную силу.'
      : `Оценка относительно порога: ${thresholdRatio.toFixed(1)}x от minEffectivePct.`;

  return {
    points,
    tier,
    thresholdRatio,
    potencyMultiplier,
    evidenceWeight,
    summary: `${thresholdSummary} Источник: ${item.source}.`,
  };
}
