import type { MetricConfidence } from "../../types";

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
    maxPercent: 39,
    minTenPoint: 0,
    maxTenPoint: 3,
    label: 'Плохой / сильно проблемный',
    summary: 'Риски и слабые места явно перевешивают ожидаемую пользу.',
  },
  {
    band: 'weak',
    minPercent: 40,
    maxPercent: 59,
    minTenPoint: 4,
    maxTenPoint: 5,
    label: 'Спорный / слабый',
    summary: 'Рабочие стороны есть, но формула слишком компромиссная для высокой оценки.',
  },
  {
    band: 'working',
    minPercent: 60,
    maxPercent: 79,
    minTenPoint: 6,
    maxTenPoint: 7,
    label: 'Нормальный рабочий',
    summary: 'Добротный продукт без уровня редкого эталона.',
  },
  {
    band: 'strong',
    minPercent: 80,
    maxPercent: 99,
    minTenPoint: 8,
    maxTenPoint: 9,
    label: 'Действительно хороший',
    summary: 'Сильная, честно собранная формула с хорошим балансом пользы и рисков.',
  },
  {
    band: 'elite',
    minPercent: 100,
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
  return scale === 'ten_point'
    ? clamp(score, 0, 10) * 10
    : clamp(score, 0, 100);
}

/**
 * Единая evidence-чувствительность для ВСЕХ типов продукта.
 *
 * WHY: оценка за один и тот же состав не должна зависеть от типа продукта
 * (один INCI → один балл). Раньше serum-подобные типы получали 'high'
 * (жёсткие капы), а toner/cream — 'medium', из-за чего идентичный состав
 * оценивался по-разному только из-за выбранной категории.
 *
 * 'medium' выбран как наиболее частая и безопасная: он не завышает
 * уверенность (капы остаются), но и не штрафует формулы с разумным
 * evidence так агрессивно, как 'high'.
 *
 * Осознанное исключение для `spf` НЕ требуется: SPF-формулы и так
 * дополнительно ограничиваются scoreModifiers SPF-анализатора
 * (капы 65/45 по safety), поэтому отдельная 'high'-чувствительность
 * была бы двойным наказанием за одно и то же.
 */
function getEvidenceSensitivity(_productType?: string): EvidenceSensitivity {
  return 'medium';
}

function getEvidenceCap(
  level: MetricConfidence['level'],
  sensitivity: EvidenceSensitivity,
  score: number,
): number | null {
  if (level === 'high') return null;

  if (level === 'medium') {
    if (sensitivity === 'high') return 82;
    if (sensitivity === 'medium') return 88;
    return 92;
  }

  if (sensitivity === 'high') return score >= 70 ? 62 : 68;
  if (sensitivity === 'medium') return score >= 75 ? 70 : 76;
  return score >= 80 ? 78 : 84;
}

export function applyEvidenceAwareScoreCalibration(
  score: number,
  confidence?: MetricConfidence,
  productType?: string,
): { score: number; note?: string; capApplied?: number } {
  const normalizedScore = clamp(score, 0, 100);
  if (!confidence) {
    return { score: normalizedScore };
  }

  const sensitivity = getEvidenceSensitivity(productType);
  let cap = getEvidenceCap(confidence.level, sensitivity, normalizedScore);

  if (cap != null && confidence.score < 35 && sensitivity === 'high') {
    cap = Math.min(cap, 55);
  }

  const calibratedScore = cap != null ? Math.min(normalizedScore, cap) : normalizedScore;

  if (calibratedScore < normalizedScore) {
    return {
      score: calibratedScore,
      capApplied: cap ?? normalizedScore,
      note:
        'Итоговая оценка сознательно ограничена уровнем доказательности: текущих данных о составе и концентрациях недостаточно, чтобы честно ставить более высокий балл.',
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

  if (percentScore >= 100) return 'elite';
  if (percentScore >= 80) return 'strong';
  if (percentScore >= 60) return 'working';
  if (percentScore >= 40) return 'weak';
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

  if (band === 'strong' || band === 'elite') return 'Хороший продукт';
  if (band === 'working') return 'Средний продукт';
  return 'Требует внимания';
}

export function getScoreExplanationForBand(
  score: number,
  scale: ScoreScale = 'percent',
): string {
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
