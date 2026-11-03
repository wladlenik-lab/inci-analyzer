import { describe, expect, it } from 'vitest';
import type { AnalysisResult, ClaimCheck } from '../../types';
import { applyClaimScoreCap, CLAIM_SCORE_CAP } from './claimCap';

function makeResult(score: number, verdict: ClaimCheck['verdict'] | null): AnalysisResult {
  return {
    overallScore: score,
    scoreParts: [
      { id: 'base', labelKey: 'scorePart.base', points: 5 },
      { id: 'support', labelKey: 'scorePart.support', points: score - 5 },
    ],
    claimCheck: verdict
      ? ({ verdict, claimedAxis: 'exfoliation' } as unknown as ClaimCheck)
      : undefined,
  } as unknown as AnalysisResult;
}

const sum = (r: AnalysisResult) =>
  Math.round((r.scoreParts ?? []).reduce((s, p) => s + p.points, 0) * 10) / 10;

describe('потолок за неподтверждённое обещание', () => {
  it('«отлично» при mismatch опускается до 8, и разбор балла складывается', () => {
    const result = makeResult(9, 'mismatch');
    expect(applyClaimScoreCap(result)).toBe(true);
    expect(result.overallScore).toBe(CLAIM_SCORE_CAP);
    expect(sum(result)).toBe(CLAIM_SCORE_CAP);
    expect(result.scoreParts?.some((p) => p.id === 'claimCap' && p.points < 0)).toBe(true);
    expect(result.scoreParts?.find((p) => p.id === 'claimCap')?.labelKey).toBe(
      'scorePart.claimCap',
    );
  });

  it('подтверждённое обещание не трогает балл', () => {
    const result = makeResult(9, 'confirmed');
    expect(applyClaimScoreCap(result)).toBe(false);
    expect(result.overallScore).toBe(9);
  });

  it('слабый балл не поднимается и не режется повторно', () => {
    const result = makeResult(7, 'weak_dose');
    expect(applyClaimScoreCap(result)).toBe(false);
    expect(result.overallScore).toBe(7);
  });

  it('нет заявленного назначения — нет потолка', () => {
    const result = makeResult(9, null);
    expect(applyClaimScoreCap(result)).toBe(false);
    expect(result.overallScore).toBe(9);
  });

  it('работает и без строк разбора (не падает)', () => {
    const result = {
      overallScore: 9.5,
      claimCheck: { verdict: 'absent' },
    } as unknown as AnalysisResult;
    expect(applyClaimScoreCap(result)).toBe(true);
    expect(result.overallScore).toBe(8);
    expect(result.scoreParts).toBeUndefined();
  });
});
