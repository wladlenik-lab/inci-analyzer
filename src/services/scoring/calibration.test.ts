import { describe, expect, it } from 'vitest';
import {
  CALIBRATED_SCORE_BANDS,
  applyEvidenceAwareScoreCalibration,
  calculateHeadroomScaledBonus,
  getCalibratedScoreBand,
  getFlashVerdictForScore,
  getScoreExplanationForBand,
  validateWeightConfiguration,
} from './calibration';
import { ANALYZER_SCORING_MANIFEST, EXPECTED_SPECIALIZED_ANALYZERS } from './analyzerManifest';

describe('scoring calibration', () => {
  it('maps ten-point scores to canonical bands', () => {
    expect(getCalibratedScoreBand(2, 'ten_point')).toBe('poor');
    expect(getCalibratedScoreBand(5, 'ten_point')).toBe('weak');
    expect(getCalibratedScoreBand(6, 'ten_point')).toBe('working');
    expect(getCalibratedScoreBand(7, 'ten_point')).toBe('strong');
    expect(getCalibratedScoreBand(9, 'ten_point')).toBe('strong');
    expect(getCalibratedScoreBand(10, 'ten_point')).toBe('elite');
  });

  it('maps percent scores to flash verdicts (психология 10-балльной шкалы)', () => {
    // 7–10/10 воспринимается как качественный продукт → «Хороший» с 65%.
    expect(getFlashVerdictForScore(85)).toBe('Хороший продукт');
    expect(getFlashVerdictForScore(65)).toBe('Хороший продукт');
    expect(getFlashVerdictForScore(60)).toBe('Средний продукт');
    expect(getFlashVerdictForScore(50)).toBe('Средний продукт');
    expect(getFlashVerdictForScore(35)).toBe('Требует внимания');
  });

  it('returns meaningful explanations for calibrated bands', () => {
    expect(getScoreExplanationForBand(9, 'ten_point')).toContain('Сильная');
    expect(getScoreExplanationForBand(2, 'ten_point')).toContain('Риски');
  });

  it('keeps score bands continuous and ordered', () => {
    for (let i = 1; i < CALIBRATED_SCORE_BANDS.length; i++) {
      expect(CALIBRATED_SCORE_BANDS[i].minPercent).toBe(
        CALIBRATED_SCORE_BANDS[i - 1].maxPercent + 1,
      );
    }
  });

  it('discounts low-confidence scores continuously and type-independently', () => {
    // v2: непрерывный дисконт вместо обрыва. 91 − 25*(1−0.32)*1 = 74.
    const calibrated = applyEvidenceAwareScoreCalibration(
      91,
      { level: 'low', source: 'heuristic', score: 32, reason: 'test' },
      'serum',
    );

    expect(calibrated.score).toBe(74);
    expect(calibrated.note).toContain('ограничена');

    for (const type of ['toner', 'cream', 'cleanser', 'spf']) {
      const other = applyEvidenceAwareScoreCalibration(
        91,
        { level: 'low', source: 'heuristic', score: 32, reason: 'test' },
        type,
      );
      expect(other.score).toBe(calibrated.score);
    }
  });

  it('is continuous: one extra unknown ingredient moves the score by ≤3', () => {
    // 20 ингредиентов: ±1 unknown меняет confidence.score на 5 пунктов.
    const a = applyEvidenceAwareScoreCalibration(
      85,
      { level: 'low', source: 'heuristic', score: 60, reason: 'test' },
      'serum',
    );
    const b = applyEvidenceAwareScoreCalibration(
      85,
      { level: 'low', source: 'heuristic', score: 55, reason: 'test' },
      'serum',
    );
    expect(Math.abs(a.score - b.score)).toBeLessThanOrEqual(3);
  });

  it('does not penalize high-confidence scores', () => {
    const calibrated = applyEvidenceAwareScoreCalibration(
      91,
      { level: 'high', source: 'database', score: 89, reason: 'test' },
      'serum',
    );

    expect(calibrated.score).toBe(91);
    expect(calibrated.note).toBeUndefined();
  });

  it('scales flat bonuses by remaining headroom', () => {
    expect(calculateHeadroomScaledBonus(92, 10, { maxBonus: 6, headroomFraction: 0.2 })).toBe(1);
    expect(calculateHeadroomScaledBonus(60, 10, { maxBonus: 6, headroomFraction: 0.2 })).toBe(6);
  });
});

describe('analyzer scoring manifest', () => {
  it('covers all specialized analyzers expected by router', () => {
    const manifestTypes = new Set(
      ANALYZER_SCORING_MANIFEST.flatMap((entry) => entry.productTypes).filter(
        (type) =>
          type !== 'face-wash' &&
          type !== 'moisturizer' &&
          type !== 'ampoule' &&
          type !== 'universal',
      ),
    );

    for (const analyzerId of EXPECTED_SPECIALIZED_ANALYZERS) {
      expect(manifestTypes.has(analyzerId)).toBe(true);
    }
  });

  it('defines at least one scoring mode per analyzer', () => {
    for (const entry of ANALYZER_SCORING_MANIFEST) {
      expect(entry.modes.length).toBeGreaterThan(0);
      expect(entry.dimensions.length).toBe(entry.dimensionCount);
    }
  });

  it('keeps weighting configurations within sane bounds', () => {
    for (const entry of ANALYZER_SCORING_MANIFEST) {
      for (const mode of entry.modes) {
        const validation = validateWeightConfiguration(mode.weights);
        expect(validation.sum).toBeGreaterThan(0);
        expect(validation.sum).toBeLessThanOrEqual(1);
        expect(Object.keys(validation.normalizedWeights).length).toBeGreaterThan(0);
      }
    }
  });
});
