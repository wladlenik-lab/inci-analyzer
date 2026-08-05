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
import {
  ANALYZER_SCORING_MANIFEST,
  EXPECTED_SPECIALIZED_ANALYZERS,
} from './analyzerManifest';

describe('scoring calibration', () => {
  it('maps ten-point scores to canonical bands', () => {
    expect(getCalibratedScoreBand(2, 'ten_point')).toBe('poor');
    expect(getCalibratedScoreBand(5, 'ten_point')).toBe('weak');
    expect(getCalibratedScoreBand(7, 'ten_point')).toBe('working');
    expect(getCalibratedScoreBand(9, 'ten_point')).toBe('strong');
    expect(getCalibratedScoreBand(10, 'ten_point')).toBe('elite');
  });

  it('maps percent scores to flash verdicts', () => {
    expect(getFlashVerdictForScore(85)).toBe('Хороший продукт');
    expect(getFlashVerdictForScore(65)).toBe('Средний продукт');
    expect(getFlashVerdictForScore(35)).toBe('Требует внимания');
  });

  it('returns meaningful explanations for calibrated bands', () => {
    expect(getScoreExplanationForBand(9, 'ten_point')).toContain('Сильная');
    expect(getScoreExplanationForBand(2, 'ten_point')).toContain('Риски');
  });

  it('keeps score bands continuous and ordered', () => {
    for (let i = 1; i < CALIBRATED_SCORE_BANDS.length; i++) {
      expect(CALIBRATED_SCORE_BANDS[i].minPercent).toBe(CALIBRATED_SCORE_BANDS[i - 1].maxPercent + 1);
    }
  });

  it('caps low-confidence scores with unified (type-independent) sensitivity', () => {
    // Блок 2: один INCI → один балл. Evidence-чувствительность едина для всех
    // типов ('medium'), поэтому low-confidence кап одинаков для serum/toner/cream.
    const calibrated = applyEvidenceAwareScoreCalibration(
      91,
      { level: 'low', source: 'heuristic', score: 32, reason: 'test' },
      'serum',
    );

    expect(calibrated.score).toBe(70);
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
      ANALYZER_SCORING_MANIFEST
        .flatMap((entry) => entry.productTypes)
        .filter((type) => type !== 'face-wash' && type !== 'moisturizer' && type !== 'ampoule' && type !== 'universal'),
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
