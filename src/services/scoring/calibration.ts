import type { MetricConfidence } from '../../types';

export type CalibratedScoreBand = 'poor' | 'weak' | 'working' | 'strong' | 'elite';

export interface ScoreBandDefinition {
  band: CalibratedScoreBand;
  minPercent: number;
  maxPercent: number;
  minTenPoint: number;
  maxTenPoint: number;
  label: string;
  summary: string;
}

export const CALIBRATED_SCORE_BANDS: ScoreBandDefinition[] = [
  {
    band: 'poor',
    minPercent: 0,
    maxPercent: 44,
    minTenPoint: 0,
    maxTenPoint: 4,
    label: 'Слабый / проблемный',
    summary: 'Риски и слабые места явно перевешивают ожидаемую пользу.',
  },
  {
    band: 'weak',
    minPercent: 45,
    maxPercent: 54,
    minTenPoint: 5,
    maxTenPoint: 5,
    label: 'Спорный / слабый',
    summary: 'Плюсы есть, но формула слишком компромиссная для высокой оценки.',
  },
  {
    band: 'working',
    minPercent: 55,
    maxPercent: 64,
    minTenPoint: 6,
    maxTenPoint: 6,
    label: 'Нормальный рабочий',
    summary: 'Добротный рабочий продукт без выдающихся сторон.',
  },
  {
    band: 'strong',
    minPercent: 65,
    maxPercent: 94,
    minTenPoint: 7,
    maxTenPoint: 9,
    label: 'Действительно хороший',
    summary: 'Сильная, честно собранная формула с хорошим балансом пользы и рисков.',
  },
  {
    band: 'elite',
    minPercent: 95,
    maxPercent: 100,
    minTenPoint: 10,
    maxTenPoint: 10,
    label: 'Редкий почти эталонный',
    summary: 'Почти эталонный кейс без заметных компромиссов для своего класса.',
  },
];

export type ScoreScale = 'percent' | 'ten_point';

type EvidenceSensitivity = 'low' | 'medium' | 'high';
type BonusStrategyOptions = {
  maxBonus?: number;
  headroomFraction?: number;
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizeToPercent(score: number, scale: ScoreScale): number {
  return scale === 'ten_point' ? clamp(score, 0, 10) * 10 : clamp(score, 0, 100);
}

function smoothstep(x: number, edge0: number, edge1: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Единая evidence-чувствительность для ВСЕХ типов продукта.
 *
 * WHY: оценка за один и тот же состав не должна зависеть от типа продукта
 * (один INCI → один балл).
 */
function getEvidenceSensitivity(_productType?: string): EvidenceSensitivity {
  return 'medium';
}

/**
 * v2 (Scoring Truth Upgrade): непрерывный evidence-дисконт вместо обрывных
 * капов. Максимальная скидка при нулевой доказательности: low=25, medium=10,
 * high=0; дисконт растёт только в зоне высоких баллов (smoothstep 60–90) и
 * пропорционален (1 − confidenceScore), поэтому ±1 нераспознанный ингредиент
 * двигает балл на 2–3 пункта, а не на 15–20.
 */
const MAX_EVIDENCE_DISCOUNT: Record<MetricConfidence['level'], number> = {
  high: 0,
  medium: 10,
  low: 25,
};

export function applyEvidenceAwareScoreCalibration(
  score: number,
  confidence?: MetricConfidence,
  productType?: string,
): { score: number; note?: string; capApplied?: number } {
  const normalizedScore = clamp(score, 0, 100);
  if (!confidence) {
    return { score: normalizedScore };
  }
  void getEvidenceSensitivity(productType);

  const maxDiscount = MAX_EVIDENCE_DISCOUNT[confidence.level];
  const confidenceRatio = clamp(confidence.score, 0, 100) / 100;
  const discount =
    maxDiscount * (1 - confidenceRatio) * smoothstep(normalizedScore, 60, 90);
  const calibratedScore = Math.round((normalizedScore - discount) * 10) / 10;

  if (discount > 0.5) {
    return {
      score: calibratedScore,
      capApplied: calibratedScore,
      note: 'Итоговая оценка сознательно ограничена уровнем доказательности: текущих данных о составе и концентрациях недостаточно, чтобы честно ставить более высокий балл.',
    };
  }

  return { score: calibratedScore };
}

export function calculateHeadroomScaledBonus(
  baseScore: number,
  requestedBonus: number,
  options: BonusStrategyOptions = {},
): number {
  const normalizedBase = clamp(baseScore, 0, 100);
  const normalizedBonus = Math.max(0, requestedBonus);
  const maxBonus = options.maxBonus ?? normalizedBonus;
  const headroomFraction = options.headroomFraction ?? 0.25;

  if (normalizedBonus <= 0 || maxBonus <= 0 || headroomFraction <= 0) {
    return 0;
  }

  const cappedRequestedBonus = Math.min(normalizedBonus, maxBonus);
  const headroom = Math.max(0, 100 - normalizedBase);
  const headroomLimitedBonus = Math.floor(headroom * headroomFraction);

  return Math.max(0, Math.min(cappedRequestedBonus, headroomLimitedBonus));
}

export function getCalibratedScoreBand(
  score: number,
  scale: ScoreScale = 'percent',
): CalibratedScoreBand {
  const percentScore = normalizeToPercent(score, scale);

  // Границы выровнены с округлением 10-балльного балла (Math.round(pct/10)):
  // 0–44 → 0–4, 45–54 → 5, 55–64 → 6, 65–94 → 7–9, 95–100 → 10.
  if (percentScore >= 95) return 'elite';
  if (percentScore >= 65) return 'strong';
  if (percentScore >= 55) return 'working';
  if (percentScore >= 45) return 'weak';
  return 'poor';
}

export function getCalibratedBandDefinition(
  score: number,
  scale: ScoreScale = 'percent',
): ScoreBandDefinition {
  const band = getCalibratedScoreBand(score, scale);
  return CALIBRATED_SCORE_BANDS.find((item) => item.band === band) ?? CALIBRATED_SCORE_BANDS[0];
}

export function getFlashVerdictForScore(
  score: number,
  scale: ScoreScale = 'percent',
): 'Хороший продукт' | 'Средний продукт' | 'Требует внимания' {
  const band = getCalibratedScoreBand(score, scale);

  // Психология 10-балльной шкалы: 7–10 воспринимается как качественный
  // продукт, 5–6 — как средний, ≤4 — как проблемный. Поэтому «Средний»
  // охватывает и weak (5), и working (6).
  if (band === 'strong' || band === 'elite') return 'Хороший продукт';
  if (band === 'working' || band === 'weak') return 'Средний продукт';
  return 'Требует внимания';
}

export function getScoreExplanationForBand(score: number, scale: ScoreScale = 'percent'): string {
  const band = getCalibratedBandDefinition(score, scale);
  return band.summary;
}

export function validateWeightConfiguration(weights: Record<string, number>): {
  sum: number;
  valid: boolean;
  normalizedWeights: Record<string, number>;
} {
  const entries = Object.entries(weights).filter(([, value]) => typeof value === 'number');
  const sum = Number(entries.reduce((acc, [, value]) => acc + value, 0).toFixed(4));
  const normalizedWeights = Object.fromEntries(
    entries.map(([key, value]) => [key, sum > 0 ? Number((value / sum).toFixed(4)) : 0]),
  );

  return {
    sum,
    valid: Math.abs(sum - 1) < 0.0001,
    normalizedWeights,
  };
}

export function computeWeightedScore(
  dimensions: Array<{ score: number; weight: number }>,
  baselineBonus = 0,
): number {
  const weighted = dimensions.reduce((acc, item) => acc + item.score * item.weight, 0);
  return clamp(Math.round(weighted + baselineBonus), 0, 100);
}
