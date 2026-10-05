import { describe, it, expect } from 'vitest';
import { resolveDoseGuidance } from './claimDoseGuidance';
import type { ClaimCheck, ClaimEvidenceIngredient } from '../types';

function evidence(over: Partial<ClaimEvidenceIngredient> = {}): ClaimEvidenceIngredient {
  return {
    name: 'Retinol',
    position: 3,
    estimatedLabel: '0.5%',
    estimatedPctValue: 0.5,
    minEffectivePct: 0.1,
    maxSafePct: 1,
    verdict: 'above_effective_threshold',
    ...over,
  };
}

function claim(over: Partial<ClaimCheck> = {}): ClaimCheck {
  return {
    claimedAxis: 'anti_aging',
    claimedLabelRu: 'Антивозрастной уход',
    claimedLabelEn: 'Anti-aging',
    actualAxis: 'anti_aging',
    actualLabelRu: 'Антивозрастной уход',
    actualLabelEn: 'Anti-aging',
    verdict: 'confirmed',
    evidence: [evidence()],
    explanationRu: '',
    explanationEn: '',
    confidence: 'high',
    claimSource: 'category',
    ...over,
  };
}

describe('resolveDoseGuidance (Guidance поверх claimCheck)', () => {
  it('низ рабочего диапазона → low', () => {
    // (0.2 - 0.1) / (1 - 0.1) = 0.11 → low
    const g = resolveDoseGuidance(claim({ evidence: [evidence({ estimatedPctValue: 0.2 })] }));
    expect(g?.level).toBe('low');
  });

  it('середина рабочего диапазона → medium', () => {
    // (0.55 - 0.1) / 0.9 = 0.5 → medium
    const g = resolveDoseGuidance(claim({ evidence: [evidence({ estimatedPctValue: 0.55 })] }));
    expect(g?.level).toBe('medium');
  });

  it('верх рабочего диапазона → high', () => {
    // (0.95 - 0.1) / 0.9 = 0.94 → high
    const g = resolveDoseGuidance(claim({ evidence: [evidence({ estimatedPctValue: 0.95 })] }));
    expect(g?.level).toBe('high');
  });

  it('оценка выше верхнего потолка → null (не выдаём «максимальную эффективность»)', () => {
    // est=12, min=2, max=5 → est > max: вне рабочего диапазона, честный исход — без подсказки.
    const g = resolveDoseGuidance(
      claim({ evidence: [evidence({ estimatedPctValue: 12, minEffectivePct: 2, maxSafePct: 5 })] }),
    );
    expect(g).toBeNull();
  });

  it('низкая уверенность сверки → null (шкалу «кому подойдёт» не показываем)', () => {
    expect(resolveDoseGuidance(claim({ confidence: 'low' }))).toBeNull();
  });

  it('подсказка только для подтверждённого обещания', () => {
    expect(resolveDoseGuidance(claim({ verdict: 'weak_dose' }))).toBeNull();
    expect(resolveDoseGuidance(claim({ verdict: 'mismatch' }))).toBeNull();
    expect(resolveDoseGuidance(claim({ verdict: 'absent' }))).toBeNull();
  });

  it('null, если нет рабочего актива', () => {
    const g = resolveDoseGuidance(
      claim({ evidence: [evidence({ verdict: 'below_likely_threshold' })] }),
    );
    expect(g).toBeNull();
  });

  it('null без числовой оценки или рабочего порога', () => {
    expect(
      resolveDoseGuidance(claim({ evidence: [evidence({ estimatedPctValue: null })] })),
    ).toBeNull();
    expect(
      resolveDoseGuidance(claim({ evidence: [evidence({ minEffectivePct: null })] })),
    ).toBeNull();
  });

  it('без верхней границы → уровень по кратности порога (ratio-фолбэк, напр. re-reconcile без dbMap)', () => {
    // est/min: 0.15/0.1=1.5 → low; 0.3/0.1=3 → medium; 0.6/0.1=6 → high
    expect(
      resolveDoseGuidance(
        claim({ evidence: [evidence({ estimatedPctValue: 0.15, maxSafePct: null })] }),
      )?.level,
    ).toBe('low');
    expect(
      resolveDoseGuidance(
        claim({ evidence: [evidence({ estimatedPctValue: 0.3, maxSafePct: null })] }),
      )?.level,
    ).toBe('medium');
    expect(
      resolveDoseGuidance(
        claim({ evidence: [evidence({ estimatedPctValue: 0.6, maxSafePct: null })] }),
      )?.level,
    ).toBe('high');
  });

  it('null для пустого входа', () => {
    expect(resolveDoseGuidance(null)).toBeNull();
    expect(resolveDoseGuidance(undefined)).toBeNull();
  });

  it('берёт первый рабочий актив с полной дозовой информацией', () => {
    const g = resolveDoseGuidance(
      claim({
        evidence: [
          evidence({ name: 'Peptide', estimatedPctValue: null }), // нет оценки → пропускаем
          evidence({ name: 'Retinol', estimatedPctValue: 0.95 }), // high
        ],
      }),
    );
    expect(g?.ingredientName).toBe('Retinol');
    expect(g?.level).toBe('high');
  });
});
