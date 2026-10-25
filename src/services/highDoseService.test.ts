import { describe, it, expect } from 'vitest';
import type { AnalysisResult, ActiveEvidenceSignal, Ingredient, UserProfile } from '../types';
import { detectHighDoseWarnings } from './highDoseService';

function makeIngredient(name: string, position: number): Ingredient {
  return { name, position, rating: 'good', functions: [], concentration: '', isMarketing: false };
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
    categoryRelevanceScore: 0.7,
    concentrationEvidenceScore: 1,
    functionalEvidenceScore: 0.8,
    prominenceScore: 1,
    confidenceComponentScore: 1,
    role: 'core',
    tier: 'high',
    lowDoseActive: false,
    dbBacked: true,
    whyIncluded: '',
    ...overrides,
  };
}

function makeAnalysis(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    id: 'test',
    date: new Date().toISOString(),
    productType: 'serum',
    productTypeRu: 'Сыворотка',
    rawComposition: '',
    overallScore: 0,
    algorithmVerdict: '',
    ingredients: [],
    scales: [],
    comedogenic: [],
    warnings: [],
    conflicts: [],
    synergies: [],
    hasMarketingDoses: false,
    marketingIngredients: [],
    marketingDoseCount: 0,
    comedogenicIndex: 0,
    ...overrides,
  } as AnalysisResult;
}

function withSignals(
  productType: string,
  signals: ActiveEvidenceSignal[],
  ingredients: Ingredient[] = [],
): AnalysisResult {
  return makeAnalysis({
    productType,
    ingredients,
    concentrationAnalysis: {
      detected: [],
      keyActives: [],
      activeSignals: signals,
      confidenceScore: 0.8,
    },
  });
}

const sensitiveProfile = {
  skinType: 'sensitive',
  sensitivity: 'high',
} as UserProfile;

describe('detectHighDoseWarnings', () => {
  it('warns on a brand-declared 20% niacinamide (flush risk)', () => {
    const analysis = withSignals('serum', [
      makeSignal({ name: 'Niacinamide', estimatedPctValue: 20, source: 'declared_by_brand' }),
    ]);

    const warnings = detectHighDoseWarnings(analysis);

    expect(warnings).toHaveLength(1);
    expect(warnings[0].ingredient).toBe('Niacinamide');
    expect(warnings[0].assertive).toBe(true);
    expect(warnings[0].severity).toBe('high'); // 20 >= hardCeilingPct 20
    expect(warnings[0].reactionRu).toMatch(/покраснени|жар|flush/iu);
  });

  it('does NOT warn on a common 10% niacinamide serum', () => {
    const analysis = withSignals('serum', [
      makeSignal({ name: 'Niacinamide', estimatedPctValue: 10 }),
    ]);

    expect(detectHighDoseWarnings(analysis)).toHaveLength(0);
  });

  it('never warns on a high % of a soothing active (60% centella)', () => {
    const analysis = withSignals('serum', [
      makeSignal({
        name: 'Centella Asiatica Extract',
        estimatedPctValue: 60,
        source: 'declared_by_brand',
      }),
    ]);

    expect(detectHighDoseWarnings(analysis)).toHaveLength(0);
  });

  it('раскрытая брендом доза говорит уверенно, та же цифра из позиции — нет', () => {
    // Кампейн P1 держает обе стороны: то, что опубликовал бренд, приложение
    // обязано называть числом бренда; то, чего бренд не публиковал, не имеет
    // права получать уверенный вердикт.
    const declared = withSignals('serum', [
      makeSignal({
        name: 'Niacinamide',
        estimatedPctValue: 20,
        source: 'declared_by_brand',
        confidence: 'high',
      }),
    ]);
    const estimated = withSignals('serum', [
      makeSignal({
        name: 'Niacinamide',
        estimatedPctValue: 20,
        source: 'inci_position_estimate',
        confidence: 'medium',
        concentrationLabel: '~20%',
      }),
    ]);

    const [declaredWarn] = detectHighDoseWarnings(declared);
    expect(declaredWarn).toBeDefined();
    expect(declaredWarn!.assertive).toBe(true);

    const estimatedWarnings = detectHighDoseWarnings(estimated);
    expect(estimatedWarnings.every((warning) => warning.assertive === false)).toBe(true);
  });

  it('warns on a leave-on 15% glycolic acid', () => {
    const analysis = withSignals('exfoliant', [
      makeSignal({
        name: 'Glycolic Acid',
        estimatedPctValue: 15,
        source: 'declared_by_brand',
        minEffectivePct: 5,
      }),
    ]);

    const warnings = detectHighDoseWarnings(analysis);

    expect(warnings).toHaveLength(1);
    expect(warnings[0].severity).toBe('warning');
  });

  it('reduces severity for the same acid in a rinse-off cleanser', () => {
    const leaveOn = withSignals('exfoliant', [
      makeSignal({ name: 'Glycolic Acid', estimatedPctValue: 15 }),
    ]);
    const rinseOff = withSignals('cleanser', [
      makeSignal({ name: 'Glycolic Acid', estimatedPctValue: 15 }),
    ]);

    const leaveOnWarnings = detectHighDoseWarnings(leaveOn);
    const rinseOffWarnings = detectHighDoseWarnings(rinseOff);

    expect(leaveOnWarnings[0].severity).toBe('warning');
    expect(rinseOffWarnings[0].severity).toBe('info'); // downgraded one step
  });

  it('ignores a low-confidence position estimate even at the top of the list', () => {
    const analysis = withSignals(
      'toner',
      [
        makeSignal({
          name: 'Niacinamide',
          estimatedPctValue: 25,
          source: 'inci_position_estimate',
          confidence: 'low',
        }),
      ],
      [makeIngredient('Niacinamide', 1)],
    );

    expect(detectHighDoseWarnings(analysis)).toHaveLength(0);
  });

  it('ignores a mid-list positional estimate for a standard-dose active (2% BHA looks high by position)', () => {
    // The core false-positive guard: a standard salicylic acid product listed 4th
    // estimates ~9% by position, but that must NOT warn.
    const analysis = withSignals(
      'exfoliant',
      [
        makeSignal({
          name: 'Salicylic Acid',
          estimatedPctValue: 9,
          source: 'inci_position_estimate',
          confidence: 'medium',
          minEffectivePct: 0.5,
        }),
      ],
      [
        makeIngredient('Water', 0),
        makeIngredient('Butylene Glycol', 1),
        makeIngredient('Salicylic Acid', 3),
      ],
    );

    expect(detectHighDoseWarnings(analysis)).toHaveLength(0);
  });

  it('ignores a top-position estimate that does not clear the margin gate', () => {
    // cautionPct 15 * 1.3 = 19.5; a 16% positional estimate at the top must not warn.
    const analysis = withSignals(
      'toner',
      [
        makeSignal({
          name: 'Niacinamide',
          estimatedPctValue: 16,
          source: 'inci_position_estimate',
          confidence: 'medium',
        }),
      ],
      [makeIngredient('Niacinamide', 1)],
    );

    expect(detectHighDoseWarnings(analysis)).toHaveLength(0);
  });

  it('warns on a top-of-list positional estimate that clears the margin gate', () => {
    // Salicylic acid as the 2nd ingredient implies a genuinely high concentration.
    const analysis = withSignals(
      'exfoliant',
      [
        makeSignal({
          name: 'Salicylic Acid',
          estimatedPctValue: 15,
          source: 'inci_position_estimate',
          confidence: 'medium',
          minEffectivePct: 0.5,
        }),
      ],
      [makeIngredient('Water', 0), makeIngredient('Salicylic Acid', 1)],
    );

    const warnings = detectHighDoseWarnings(analysis);
    expect(warnings).toHaveLength(1);
    expect(warnings[0].assertive).toBe(false);
  });

  // Инвариант объективности: severity считается только по формуле. Профиль
  // (чувствительная кожа) не может делать один и тот же состав «опаснее».
  it('does not take the profile into account any more', () => {
    const analysis = withSignals('serum', [
      makeSignal({ name: 'Niacinamide', estimatedPctValue: 16 }),
    ]);

    expect(sensitiveProfile.skinType).toBe('sensitive');
    const warnings = detectHighDoseWarnings(analysis);
    expect(warnings).toHaveLength(1);
    expect(warnings[0].severity).toBe('warning');
    expect(detectHighDoseWarnings.length).toBe(1);
  });

  it('excludes gentler vitamin C derivatives but keeps pure L-ascorbic acid', () => {
    const derivative = withSignals('serum', [
      makeSignal({ name: 'Sodium Ascorbyl Phosphate', estimatedPctValue: 20 }),
    ]);
    const pure = withSignals('serum', [
      makeSignal({ name: 'Ascorbic Acid', estimatedPctValue: 20 }),
    ]);

    expect(detectHighDoseWarnings(derivative)).toHaveLength(0);
    expect(detectHighDoseWarnings(pure)).toHaveLength(1);
  });

  it('does not apply the face irritant registry to hair products (niacinamide is not a scalp active)', () => {
    const analysis = withSignals('hair_serum', [
      makeSignal({ name: 'Niacinamide', estimatedPctValue: 20 }),
    ]);

    expect(detectHighDoseWarnings(analysis)).toHaveLength(0);
  });

  it('warns on a high leave-on scalp dose of salicylic acid (Волна 2)', () => {
    const analysis = withSignals('hair_serum', [
      makeSignal({
        name: 'Salicylic Acid',
        estimatedPctValue: 5,
        source: 'declared_by_brand',
        minEffectivePct: 0.5,
      }),
    ]);

    const warnings = detectHighDoseWarnings(analysis);
    expect(warnings).toHaveLength(1);
    expect(warnings[0].severity).toBe('warning'); // 5 >= caution 3, < ceiling 6, не rinse-off
  });

  it('warns on a declared 3% ketoconazole shampoo, severity reduced for rinse-off', () => {
    const analysis = withSignals('shampoo', [
      makeSignal({
        name: 'Ketoconazole',
        estimatedPctValue: 3,
        source: 'declared_by_brand',
        minEffectivePct: 0.5,
      }),
    ]);

    const warnings = detectHighDoseWarnings(analysis);
    expect(warnings).toHaveLength(1);
    // base 'warning' (3 >= caution 2, < ceiling 4) → rinse-off (shampoo) → 'info'
    expect(warnings[0].severity).toBe('info');
    expect(warnings[0].reactionRu).toMatch(/кож|голов|зуд|сухост/iu);
  });
});
