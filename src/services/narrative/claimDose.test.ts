import { describe, it, expect } from 'vitest';
import type {
  AnalysisResult,
  ActiveEvidenceSignal,
  ClaimCheck,
  Ingredient,
  ProductAction,
  UserProfile,
} from '../../types';
import { buildNarrative } from '.';

function makeIngredient(name: string, position: number): Ingredient {
  return { name, rating: 'good', functions: [], concentration: '', isMarketing: false, position };
}

function makeSignal(overrides: Partial<ActiveEvidenceSignal> = {}): ActiveEvidenceSignal {
  return {
    name: 'Niacinamide',
    concentrationLabel: '20%',
    source: 'declared_by_brand',
    confidence: 'high',
    verdict: 'above_effective_threshold',
    note: '',
    minEffectivePct: 2,
    estimatedPctValue: 20,
    overallEvidenceScore: 24,
    categoryRelevanceScore: 0.9,
    concentrationEvidenceScore: 1,
    functionalEvidenceScore: 0.8,
    prominenceScore: 0.9,
    confidenceComponentScore: 1,
    role: 'core',
    tier: 'high',
    lowDoseActive: false,
    dbBacked: true,
    whyIncluded: 'test',
    ...overrides,
  };
}

function makeAction(
  axis: ProductAction['axis'],
  weight: number,
  strength: 0 | 1 | 2 | 3,
  contributors: string[],
  labelRu: string,
): ProductAction {
  return { axis, weight, strength, contributors, labelRu };
}

function makeAnalysis(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    id: 'narrative-claim-dose',
    date: '2026-01-01T00:00:00.000Z',
    productType: 'serum',
    productTypeRu: 'Сыворотка',
    rawComposition: 'Aqua, Niacinamide',
    overallScore: 7,
    algorithmVerdict: 'Хороший продукт',
    ingredients: [makeIngredient('Aqua', 0), makeIngredient('Niacinamide', 1)],
    scales: [],
    comedogenic: [],
    warnings: [],
    conflicts: [],
    synergies: [],
    hasMarketingDoses: false,
    marketingIngredients: [],
    marketingDoseCount: 0,
    productProfile: {
      archetype: 'serum',
      archetypeLabelRu: 'Сыворотка',
      oneLiner: 'Тестовая формула',
      actions: [makeAction('hydration', 4, 2, ['Aqua'], 'Увлажнение')],
      flags: [],
      bestFor: [],
      avoidIf: [],
      concentrationConfidence: 0.6,
    },
    concentrationAnalysis: {
      detected: [],
      keyActives: [],
      confidenceScore: 0.6,
      activeSignals: [makeSignal()],
    },
    analysisConfidence: { level: 'medium', source: 'database', score: 66 },
    comedogenicIndex: 0,
    comedogenicRisk: 'none',
    scoreExplanation: 'Тест.',
    ...overrides,
  } as AnalysisResult;
}

const PROFILE = {
  skinType: 'dry',
  sensitivity: 'medium',
  concerns: ['hydration'],
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: false,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'light',
} as UserProfile;

describe('buildNarrative — dose warnings', () => {
  it('surfaces a declared 20% niacinamide into doseWarnings and attention', () => {
    const narrative = buildNarrative(makeAnalysis(), PROFILE);

    expect(narrative.doseWarnings).toHaveLength(1);
    expect(narrative.doseWarnings[0].ingredient).toBe('Niacinamide');
    const doseCard = narrative.attention.find((c) => /комфортного порога/i.test(c.title));
    expect(doseCard).toBeDefined();
    expect(doseCard?.kind).toBe('warning');
    expect(doseCard?.body).toMatch(/покраснени|жар|flush/i);
  });

  it('does not create a dose card for a high % soothing active (centella)', () => {
    const analysis = makeAnalysis({
      ingredients: [makeIngredient('Centella Asiatica Extract', 0)],
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        confidenceScore: 0.6,
        activeSignals: [makeSignal({ name: 'Centella Asiatica Extract', estimatedPctValue: 60 })],
      },
    });

    const narrative = buildNarrative(analysis, PROFILE);

    expect(narrative.doseWarnings).toHaveLength(0);
  });
});

describe('buildNarrative — claim reconciliation', () => {
  it('exposes a mismatch when the claimed axis is weak and another dominates', () => {
    const analysis = makeAnalysis({
      productType: 'toner',
      declaredClaim: 'exfoliation',
      ingredients: [makeIngredient('Aqua', 0), makeIngredient('Glycolic Acid', 14)],
      productProfile: {
        archetype: 'toner',
        archetypeLabelRu: 'Тонер',
        oneLiner: '',
        actions: [
          makeAction('hydration', 8, 3, ['Aqua'], 'Увлажнение'),
          makeAction('exfoliation', 0.3, 0, ['Glycolic Acid'], 'Отшелушивание'),
        ],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 0.5,
      },
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        confidenceScore: 0.5,
        activeSignals: [
          makeSignal({
            name: 'Glycolic Acid',
            verdict: 'below_likely_threshold',
            concentrationLabel: '<0.1%',
            source: 'inci_position_estimate',
            confidence: 'low',
            estimatedPctValue: 0.05,
            minEffectivePct: 5,
            role: 'trace',
          }),
        ],
      },
    });

    const narrative = buildNarrative(analysis, PROFILE);

    expect(narrative.claimCheck).not.toBeNull();
    expect(narrative.claimCheck!.verdict).toBe('mismatch');
    expect(narrative.claimCheck!.actualAxis).toBe('hydration');
  });

  it('reuses the stored claimCheck when it matches the declared claim', () => {
    const stored: ClaimCheck = {
      claimedAxis: 'brightening',
      claimedLabelRu: 'Осветление',
      claimedLabelEn: 'Brightening',
      actualAxis: 'brightening',
      actualLabelRu: 'Осветление',
      actualLabelEn: 'Brightening',
      verdict: 'confirmed',
      evidence: [],
      explanationRu: 'STORED_RU',
      explanationEn: 'STORED_EN',
      confidence: 'high',
      claimSource: 'user',
    };
    const analysis = makeAnalysis({ declaredClaim: 'brightening', claimCheck: stored });

    const narrative = buildNarrative(analysis, PROFILE);

    expect(narrative.claimCheck!.explanationRu).toBe('STORED_RU');
  });

  it('recomputes when the declared claim differs from the stored claimCheck', () => {
    const stored: ClaimCheck = {
      claimedAxis: 'brightening',
      claimedLabelRu: 'Осветление',
      claimedLabelEn: 'Brightening',
      actualAxis: 'brightening',
      actualLabelRu: 'Осветление',
      actualLabelEn: 'Brightening',
      verdict: 'confirmed',
      evidence: [],
      explanationRu: 'STORED_RU',
      explanationEn: 'STORED_EN',
      confidence: 'high',
      claimSource: 'user',
    };
    const analysis = makeAnalysis({ declaredClaim: 'hydration', claimCheck: stored });

    const narrative = buildNarrative(analysis, PROFILE);

    expect(narrative.claimCheck!.claimedAxis).toBe('hydration');
    expect(narrative.claimCheck!.explanationRu).not.toBe('STORED_RU');
  });

  it('returns a null claimCheck when no claim can be determined', () => {
    const analysis = makeAnalysis({ productType: 'toner', rawComposition: 'Aqua, Glycerin' });

    const narrative = buildNarrative(analysis, PROFILE);

    expect(narrative.claimCheck).toBeNull();
  });
});
