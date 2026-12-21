import { describe, expect, it, vi } from 'vitest';
import type { AnalysisResult, CosmeticBagItem, SkinTypeFitAnalysis } from '../types';
import { compareTwoProducts } from './comparisonService';

vi.mock('./cosingResolver', () => ({
  getIngredientsCache: () =>
    new Map([
      [
        'retinol',
        {
          name: 'Retinol',
          aliases: [],
          category: 'active',
          rating: 'good',
          pregnancySafe: false,
          comedogenic: 0,
          functions: ['anti_aging'],
          conflicts: ['Glycolic Acid'],
          synergies: ['Ceramide NP'],
          skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
          uvFilterGeneration: null,
          minEffectivePct: 0.1,
          maxSafePct: null,
          typicalConcentration: '',
          fungalAcneSafe: true,
          endocrineDisruptor: false,
          carcinogenFlag: false,
          allergenFlag: false,
          description: '',
          notes: '',
          source: 'test',
          tier: 1,
          verified: true,
        },
      ],
      [
        'ceramide np',
        {
          name: 'Ceramide NP',
          aliases: [],
          category: 'active',
          rating: 'good',
          pregnancySafe: true,
          comedogenic: 0,
          functions: ['barrier_repair'],
          conflicts: [],
          synergies: ['Retinol'],
          skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
          uvFilterGeneration: null,
          minEffectivePct: 0.1,
          maxSafePct: null,
          typicalConcentration: '',
          fungalAcneSafe: true,
          endocrineDisruptor: false,
          carcinogenFlag: false,
          allergenFlag: false,
          description: '',
          notes: '',
          source: 'test',
          tier: 1,
          verified: true,
        },
      ],
      [
        'glycolic acid',
        {
          name: 'Glycolic Acid',
          aliases: [],
          category: 'active',
          rating: 'good',
          pregnancySafe: true,
          comedogenic: 0,
          functions: ['exfoliation'],
          conflicts: ['Retinol'],
          synergies: [],
          skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
          uvFilterGeneration: null,
          minEffectivePct: 4,
          maxSafePct: null,
          typicalConcentration: '',
          fungalAcneSafe: true,
          endocrineDisruptor: false,
          carcinogenFlag: false,
          allergenFlag: false,
          description: '',
          notes: '',
          source: 'test',
          tier: 1,
          verified: true,
        },
      ],
    ]),
}));

function makeAnalysis(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    id: 'analysis',
    date: new Date().toISOString(),
    productType: 'serum',
    productTypeRu: 'Сыворотка',
    rawComposition: '',
    overallScore: 7,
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

function makeBagItem(name: string, ingredients: CosmeticBagItem['ingredients']): CosmeticBagItem {
  return {
    id: name,
    name,
    productType: 'serum',
    ingredients,
    addedAt: new Date().toISOString(),
    timeOfDay: 'both',
  };
}

describe('comparisonService', () => {
  it('compares products by active support and goal-driven actions', () => {
    const productA = makeBagItem('Retinol Serum', [
      {
        name: 'Retinol',
        position: 0,
        rating: 'good',
        functions: [],
        concentration: '',
        isMarketing: false,
      },
      {
        name: 'Ceramide NP',
        position: 1,
        rating: 'good',
        functions: [],
        concentration: '',
        isMarketing: false,
      },
    ]);
    const productB = makeBagItem('Acid Serum', [
      {
        name: 'Glycolic Acid',
        position: 0,
        rating: 'good',
        functions: [],
        concentration: '',
        isMarketing: false,
      },
    ]);

    const analysisA = makeAnalysis({
      ingredients: productA.ingredients,
      productProfile: {
        archetype: 'retinol',
        archetypeLabelRu: 'Ретиноловая сыворотка',
        oneLiner: '',
        actions: [
          {
            axis: 'anti_aging',
            labelRu: 'Антивозрастной уход',
            strength: 3,
            contributors: ['Retinol'],
          },
          {
            axis: 'barrier',
            labelRu: 'Восстановление барьера',
            strength: 2,
            contributors: ['Ceramide NP'],
          },
        ],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 1,
      },
      concentrationAnalysis: {
        detected: [],
        keyActives: [
          {
            name: 'Retinol',
            concentrationLabel: '0.5%',
            source: 'declared_by_brand',
            confidence: 'high',
            verdict: 'above_effective_threshold',
            note: 'Процент заявлен брендом.',
            minEffectivePct: 0.1,
            estimatedPctValue: 0.5,
          },
          {
            name: 'Ceramide NP',
            concentrationLabel: '1%',
            source: 'declared_by_brand',
            confidence: 'high',
            verdict: 'above_effective_threshold',
            note: 'Процент заявлен брендом.',
            minEffectivePct: 0.1,
            estimatedPctValue: 1,
          },
        ],
        confidenceScore: 1,
      },
    });

    const analysisB = makeAnalysis({
      ingredients: productB.ingredients,
      overallScore: 6,
      productProfile: {
        archetype: 'acid',
        archetypeLabelRu: 'Кислотная сыворотка',
        oneLiner: '',
        actions: [
          {
            axis: 'exfoliation',
            labelRu: 'Обновление',
            strength: 3,
            contributors: ['Glycolic Acid'],
          },
        ],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 0.8,
      },
      concentrationAnalysis: {
        detected: [],
        keyActives: [
          {
            name: 'Glycolic Acid',
            concentrationLabel: '2%',
            source: 'declared_by_brand',
            confidence: 'high',
            verdict: 'below_likely_threshold',
            note: 'Процент заявлен брендом, но ниже рабочего уровня.',
            minEffectivePct: 4,
            estimatedPctValue: 2,
          },
        ],
        confidenceScore: 1,
      },
    });

    const result = compareTwoProducts(productA, analysisA, productB, analysisB);

    expect(result.sideBySide.activeSupport.winner).toBe('A');
    expect(result.activeEffectiveness.winner).toBe('A');
    expect(
      result.goalWinners.some((item) => item.axis === 'anti_aging' && item.winner === 'A'),
    ).toBe(true);
    expect(
      result.layeringConflicts.some((item) => item.reason.toLowerCase().includes('retinol')),
    ).toBe(true);
    expect(result.recommendation.winner).toBe('A');
  });

  it('produces goalVerdicts with rich verdict text', () => {
    const productA = makeBagItem('Hydra Serum', [
      {
        name: 'Hyaluronic Acid',
        position: 0,
        rating: 'good',
        functions: [],
        concentration: '2%',
        isMarketing: false,
      },
      {
        name: 'Niacinamide',
        position: 1,
        rating: 'good',
        functions: [],
        concentration: '5%',
        isMarketing: false,
      },
    ]);
    const productB = makeBagItem('Barrier Cream', [
      {
        name: 'Ceramide NP',
        position: 0,
        rating: 'good',
        functions: [],
        concentration: '1%',
        isMarketing: false,
      },
      {
        name: 'Squalane',
        position: 1,
        rating: 'good',
        functions: [],
        concentration: '5%',
        isMarketing: false,
      },
    ]);

    const analysisA = makeAnalysis({
      ingredients: productA.ingredients,
      productProfile: {
        archetype: 'hydration',
        archetypeLabelRu: 'Увлажняющая сыворотка',
        oneLiner: '',
        actions: [
          {
            axis: 'hydration',
            labelRu: 'Увлажнение',
            strength: 3,
            contributors: ['Hyaluronic Acid'],
          },
          {
            axis: 'brightening',
            labelRu: 'Осветление',
            strength: 2,
            contributors: ['Niacinamide'],
          },
        ],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 1,
      },
    });

    const analysisB = makeAnalysis({
      ingredients: productB.ingredients,
      productProfile: {
        archetype: 'barrier',
        archetypeLabelRu: 'Барьерный крем',
        oneLiner: '',
        actions: [
          { axis: 'barrier', labelRu: 'Барьер', strength: 3, contributors: ['Ceramide NP'] },
          {
            axis: 'soothing',
            labelRu: 'Успокаивающее действие',
            strength: 1,
            contributors: ['Squalane'],
          },
        ],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 1,
      },
    });

    const result = compareTwoProducts(productA, analysisA, productB, analysisB);

    // Goal verdicts should be produced
    expect(result.goalVerdicts.length).toBeGreaterThan(0);

    // Hydration should be won by A
    const hydrationVerdict = result.goalVerdicts.find((v) => v.goal === 'hydration');
    expect(hydrationVerdict).toBeDefined();
    expect(hydrationVerdict!.winner).toBe('A');
    expect(hydrationVerdict!.verdictRu).toContain('Hydra Serum');
    expect(hydrationVerdict!.verdictRu.length).toBeGreaterThan(20);

    // Barrier should be won by B
    const barrierVerdict = result.goalVerdicts.find((v) => v.goal === 'barrier');
    expect(barrierVerdict).toBeDefined();
    expect(barrierVerdict!.winner).toBe('B');
    expect(barrierVerdict!.verdictRu).toContain('Barrier Cream');

    // EN verdicts should also be populated
    expect(hydrationVerdict!.verdictEn.length).toBeGreaterThan(10);
    expect(hydrationVerdict!.labelEn).toBe('Hydration');
  });

  it('detects pattern-based goals from ingredient names', () => {
    const productA = makeBagItem('Anti-Pigment Serum', [
      {
        name: 'Arbutin',
        position: 0,
        rating: 'good',
        functions: [],
        concentration: '2%',
        isMarketing: false,
      },
      {
        name: 'Tranexamic Acid',
        position: 1,
        rating: 'good',
        functions: [],
        concentration: '3%',
        isMarketing: false,
      },
    ]);
    const productB = makeBagItem('Basic Moisturizer', [
      {
        name: 'Glycerin',
        position: 0,
        rating: 'good',
        functions: [],
        concentration: '10%',
        isMarketing: false,
      },
    ]);

    const analysisA = makeAnalysis({
      ingredients: productA.ingredients,
      productProfile: {
        archetype: 'brightening',
        archetypeLabelRu: 'Осветляющая сыворотка',
        oneLiner: '',
        actions: [
          { axis: 'brightening', labelRu: 'Осветление', strength: 3, contributors: ['Arbutin'] },
        ],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 1,
      },
    });

    const analysisB = makeAnalysis({
      ingredients: productB.ingredients,
      productProfile: {
        archetype: 'hydration',
        archetypeLabelRu: 'Увлажняющий крем',
        oneLiner: '',
        actions: [
          { axis: 'hydration', labelRu: 'Увлажнение', strength: 2, contributors: ['Glycerin'] },
        ],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 1,
      },
    });

    const result = compareTwoProducts(productA, analysisA, productB, analysisB);

    // Pattern-based hyperpigmentation goal should be detected
    const hyperVerdict = result.goalVerdicts.find((v) => v.goal === 'hyperpigmentation');
    expect(hyperVerdict).toBeDefined();
    expect(hyperVerdict!.winner).toBe('A');
    expect(hyperVerdict!.contributorsA.length).toBeGreaterThan(0);
  });

  it('bestFor array provides quick-reference goal mapping', () => {
    const productA = makeBagItem('Product A', [
      {
        name: 'Niacinamide',
        position: 0,
        rating: 'good',
        functions: [],
        concentration: '5%',
        isMarketing: false,
      },
    ]);
    const productB = makeBagItem('Product B', [
      {
        name: 'Centella Asiatica',
        position: 0,
        rating: 'good',
        functions: [],
        concentration: '',
        isMarketing: false,
      },
    ]);

    const analysisA = makeAnalysis({
      ingredients: productA.ingredients,
      productProfile: {
        archetype: 'serum',
        archetypeLabelRu: 'Сыворотка',
        oneLiner: '',
        actions: [
          {
            axis: 'brightening',
            labelRu: 'Осветление',
            strength: 3,
            contributors: ['Niacinamide'],
          },
          {
            axis: 'sebum_control',
            labelRu: 'Контроль себума',
            strength: 2,
            contributors: ['Niacinamide'],
          },
        ],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 1,
      },
    });

    const analysisB = makeAnalysis({
      ingredients: productB.ingredients,
      productProfile: {
        archetype: 'serum',
        archetypeLabelRu: 'Сыворотка',
        oneLiner: '',
        actions: [
          {
            axis: 'soothing',
            labelRu: 'Успокаивающее действие',
            strength: 3,
            contributors: ['Centella'],
          },
          { axis: 'barrier', labelRu: 'Барьер', strength: 2, contributors: ['Centella'] },
        ],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 1,
      },
    });

    const result = compareTwoProducts(productA, analysisA, productB, analysisB);

    // bestFor should have entries for non-tie goals
    expect(result.bestFor.length).toBeGreaterThan(0);

    // A should be best for brightening
    const brightBest = result.bestFor.find((b) => b.goal === 'brightening');
    expect(brightBest?.winner).toBe('A');

    // B should be best for soothing
    const soothingBest = result.bestFor.find((b) => b.goal === 'soothing');
    expect(soothingBest?.winner).toBe('B');
  });

  it('summary text uses goal-based language when products differ by goals', () => {
    const productA = makeBagItem('Hydra Plus', [
      {
        name: 'Hyaluronic Acid',
        position: 0,
        rating: 'good',
        functions: [],
        concentration: '2%',
        isMarketing: false,
      },
    ]);
    const productB = makeBagItem('Calm Serum', [
      {
        name: 'Centella Asiatica',
        position: 0,
        rating: 'good',
        functions: [],
        concentration: '',
        isMarketing: false,
      },
    ]);

    const analysisA = makeAnalysis({
      ingredients: productA.ingredients,
      productProfile: {
        archetype: 'hydration',
        archetypeLabelRu: '',
        oneLiner: '',
        actions: [
          {
            axis: 'hydration',
            labelRu: 'Увлажнение',
            strength: 3,
            contributors: ['Hyaluronic Acid'],
          },
        ],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 1,
      },
    });

    const analysisB = makeAnalysis({
      ingredients: productB.ingredients,
      productProfile: {
        archetype: 'soothing',
        archetypeLabelRu: '',
        oneLiner: '',
        actions: [
          {
            axis: 'soothing',
            labelRu: 'Успокаивающее действие',
            strength: 3,
            contributors: ['Centella'],
          },
        ],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 1,
      },
    });

    const result = compareTwoProducts(productA, analysisA, productB, analysisB);

    // Summary should mention both products and their strengths
    expect(result.summary).toContain('Hydra Plus');
    expect(result.summary).toContain('Calm Serum');
  });

  it('goal verdicts cover all action-based goals with proper structure', () => {
    const productA = makeBagItem('Multi-Action A', [
      {
        name: 'Retinol',
        position: 0,
        rating: 'good',
        functions: [],
        concentration: '0.3%',
        isMarketing: false,
      },
      {
        name: 'Niacinamide',
        position: 1,
        rating: 'good',
        functions: [],
        concentration: '5%',
        isMarketing: false,
      },
    ]);
    const productB = makeBagItem('Multi-Action B', [
      {
        name: 'Ceramide NP',
        position: 0,
        rating: 'good',
        functions: [],
        concentration: '1%',
        isMarketing: false,
      },
      {
        name: 'Glycolic Acid',
        position: 1,
        rating: 'good',
        functions: [],
        concentration: '8%',
        isMarketing: false,
      },
    ]);

    const analysisA = makeAnalysis({
      ingredients: productA.ingredients,
      productProfile: {
        archetype: 'serum',
        archetypeLabelRu: '',
        oneLiner: '',
        actions: [
          {
            axis: 'anti_aging',
            labelRu: 'Антивозрастной уход',
            strength: 3,
            contributors: ['Retinol'],
          },
          {
            axis: 'brightening',
            labelRu: 'Осветление',
            strength: 2,
            contributors: ['Niacinamide'],
          },
          {
            axis: 'sebum_control',
            labelRu: 'Контроль себума',
            strength: 2,
            contributors: ['Niacinamide'],
          },
        ],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 1,
      },
    });

    const analysisB = makeAnalysis({
      ingredients: productB.ingredients,
      productProfile: {
        archetype: 'serum',
        archetypeLabelRu: '',
        oneLiner: '',
        actions: [
          { axis: 'barrier', labelRu: 'Барьер', strength: 3, contributors: ['Ceramide NP'] },
          {
            axis: 'exfoliation',
            labelRu: 'Отшелушивание',
            strength: 3,
            contributors: ['Glycolic Acid'],
          },
        ],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 1,
      },
    });

    const result = compareTwoProducts(productA, analysisA, productB, analysisB);

    // Each goal verdict should have all required fields
    for (const verdict of result.goalVerdicts) {
      expect(verdict.goal).toBeTruthy();
      expect(verdict.labelRu).toBeTruthy();
      expect(verdict.labelEn).toBeTruthy();
      expect(verdict.verdictRu.length).toBeGreaterThan(5);
      expect(verdict.verdictEn.length).toBeGreaterThan(5);
      expect(['A', 'B', 'Tie']).toContain(verdict.winner);
      expect(verdict.strengthA).toBeGreaterThanOrEqual(0);
      expect(verdict.strengthB).toBeGreaterThanOrEqual(0);
      expect(verdict.strengthA).toBeLessThanOrEqual(3);
      expect(verdict.strengthB).toBeLessThanOrEqual(3);
    }

    // All action-based goals should be present
    const goals = result.goalVerdicts.map((v) => v.goal);
    expect(goals).toContain('anti_aging');
    expect(goals).toContain('brightening');
    expect(goals).toContain('barrier');
    expect(goals).toContain('exfoliation');
  });

  it('produces tie verdicts when both products are equal on a goal', () => {
    const productA = makeBagItem('Serum A', [
      {
        name: 'Niacinamide',
        position: 0,
        rating: 'good',
        functions: [],
        concentration: '5%',
        isMarketing: false,
      },
    ]);
    const productB = makeBagItem('Serum B', [
      {
        name: 'Niacinamide',
        position: 0,
        rating: 'good',
        functions: [],
        concentration: '5%',
        isMarketing: false,
      },
    ]);

    const makeProfile = () => ({
      archetype: 'serum',
      archetypeLabelRu: '',
      oneLiner: '',
      actions: [
        {
          axis: 'brightening' as const,
          labelRu: 'Осветление',
          strength: 2 as const,
          contributors: ['Niacinamide'],
        },
      ],
      flags: [],
      bestFor: [],
      avoidIf: [],
      concentrationConfidence: 1,
    });

    const analysisA = makeAnalysis({
      ingredients: productA.ingredients,
      productProfile: makeProfile(),
    });
    const analysisB = makeAnalysis({
      ingredients: productB.ingredients,
      productProfile: makeProfile(),
    });

    const result = compareTwoProducts(productA, analysisA, productB, analysisB);

    const brightVerdict = result.goalVerdicts.find((v) => v.goal === 'brightening');
    expect(brightVerdict).toBeDefined();
    expect(brightVerdict!.winner).toBe('Tie');
    expect(brightVerdict!.strengthA).toBe(brightVerdict!.strengthB);
  });
});

describe('comparisonService — честный исход (outcome) и совпадение составов', () => {
  const ing = (name: string, position: number) => ({
    name,
    position,
    rating: 'good' as const,
    functions: [] as string[],
    concentration: '',
    isMarketing: false,
  });

  function serumProfile(
    axis: 'hydration' | 'soothing' | 'brightening',
    labelRu: string,
    contributors: string[],
  ) {
    return {
      archetype: 'serum',
      archetypeLabelRu: '',
      oneLiner: '',
      actions: [{ axis, labelRu, strength: 3 as const, contributors }],
      flags: [],
      bestFor: [],
      avoidIf: [],
      concentrationConfidence: 1,
    };
  }

  it('почти идентичные средства → practically_equivalent, без победителя', () => {
    const list = () => [
      ing('Niacinamide', 0),
      ing('Glycerin', 1),
      ing('Panthenol', 2),
      ing('Allantoin', 3),
      ing('Aqua', 4),
    ];
    const productA = makeBagItem('Serum One', list());
    const productB = makeBagItem('Serum Two', list());
    const analysisA = makeAnalysis({
      ingredients: productA.ingredients,
      overallScore: 7,
      productProfile: serumProfile('hydration', 'Увлажнение', ['Niacinamide']),
    });
    const analysisB = makeAnalysis({
      ingredients: productB.ingredients,
      overallScore: 7,
      productProfile: serumProfile('hydration', 'Увлажнение', ['Niacinamide']),
    });
    const result = compareTwoProducts(productA, analysisA, productB, analysisB);
    expect(result.outcome).toBe('practically_equivalent');
    expect(result.recommendation.winner).toBe('Tie');
    expect(result.formulaMatch.overlapRatio).toBe(1);
    expect(result.formulaMatch.likelySameFormula).toBe(true);
  });

  it('разное назначение (serum vs cleanser) → different_purposes, без победителя', () => {
    const productA = makeBagItem('Serum', [ing('Niacinamide', 0)]);
    const productB = makeBagItem('Cleanser', [ing('Aqua', 0)]);
    const analysisA = makeAnalysis({
      ingredients: productA.ingredients,
      productType: 'serum',
      productProfile: serumProfile('hydration', 'Увлажнение', ['Niacinamide']),
    });
    const analysisB = makeAnalysis({
      ingredients: productB.ingredients,
      productType: 'cleanser',
      productProfile: serumProfile('hydration', 'Увлажнение', []),
    });
    const result = compareTwoProducts(productA, analysisA, productB, analysisB);
    expect(result.outcome).toBe('different_purposes');
    expect(result.recommendation.winner).toBe('Tie');
  });

  it('частичное совпадение состава → честный Jaccard, не «идентичность»', () => {
    // A: {niacinamide, glycerin, aqua}; B: {niacinamide, panthenol, aqua}
    // общие = {niacinamide, aqua} = 2; объединение = 4 → 0.5
    const productA = makeBagItem('A', [ing('Niacinamide', 0), ing('Glycerin', 1), ing('Aqua', 2)]);
    const productB = makeBagItem('B', [ing('Niacinamide', 0), ing('Panthenol', 1), ing('Aqua', 2)]);
    const analysisA = makeAnalysis({
      ingredients: productA.ingredients,
      productProfile: serumProfile('hydration', 'Увлажнение', ['Niacinamide']),
    });
    const analysisB = makeAnalysis({
      ingredients: productB.ingredients,
      productProfile: serumProfile('hydration', 'Увлажнение', ['Niacinamide']),
    });
    const result = compareTwoProducts(productA, analysisA, productB, analysisB);
    expect(result.formulaMatch.sharedCount).toBe(2);
    expect(result.formulaMatch.totalCount).toBe(4);
    expect(result.formulaMatch.overlapRatio).toBe(0.5);
    expect(result.formulaMatch.likelySameFormula).toBe(false);
  });

  it('взаимодополняющие средства (каждое лучше под свою цель) → НЕ эквивалент', () => {
    const productA = makeBagItem('Hydra', [ing('Hyaluronic Acid', 0)]);
    const productB = makeBagItem('Calm', [ing('Centella Asiatica', 0)]);
    const analysisA = makeAnalysis({
      ingredients: productA.ingredients,
      overallScore: 7,
      productProfile: serumProfile('hydration', 'Увлажнение', ['Hyaluronic Acid']),
    });
    const analysisB = makeAnalysis({
      ingredients: productB.ingredients,
      overallScore: 7,
      productProfile: serumProfile('soothing', 'Успокоение', ['Centella']),
    });
    const result = compareTwoProducts(productA, analysisA, productB, analysisB);
    expect(result.outcome).toBe('meaningfully_different');
  });

  it('кожные метрики не предлагаются сравнивать средства для волос', () => {
    const faceA = makeAnalysis({ ingredients: [ing('Niacinamide', 0)], productType: 'serum' });
    const faceB = makeAnalysis({ ingredients: [ing('Glycerin', 0)], productType: 'cream' });
    const hairA = makeAnalysis({
      ingredients: [ing('Argania Spinosa Kernel Oil', 0)],
      productType: 'hair_oil',
    });
    const hairB = makeAnalysis({
      ingredients: [ing('Behentrimonium Chloride', 0)],
      productType: 'conditioner',
    });
    const item = (a: AnalysisResult) => makeBagItem(a.productType, a.ingredients);

    expect(compareTwoProducts(item(faceA), faceA, item(faceB), faceB).skinOnlyMetricsRelevant).toBe(
      true,
    );
    // Пара для волос: «чистые поры» и «подход типу кожи» — не про них.
    expect(compareTwoProducts(item(hairA), hairA, item(hairB), hairB).skinOnlyMetricsRelevant).toBe(
      false,
    );
    // Смешанная пара тоже: сравнение по порах было бы неправдой об одной стороне.
    expect(compareTwoProducts(item(faceA), faceA, item(hairA), hairA).skinOnlyMetricsRelevant).toBe(
      false,
    );
  });

  it('не подставляет числа вместо отсутствующих метрик и не выбирает победителя', () => {
    const productA = makeBagItem('A', []);
    const productB = makeBagItem('B', []);
    const withoutComedogenic = makeAnalysis({ comedogenicIndex: undefined });
    const result = compareTwoProducts(productA, withoutComedogenic, productB, withoutComedogenic);

    expect(result.sideBySide.comedogenic.a).toMatchObject({ score: null, label: 'Нет данных' });
    expect(result.sideBySide.comedogenic.winner).toBe('Tie');
    expect(result.sideBySide.skinTypeFit.a).toEqual({ score: null, label: 'Нет данных' });
    expect(result.sideBySide.activeSupport.a).toMatchObject({ score: null, label: 'Нет данных' });
    expect(result.sideBySide.activeSupport.winner).toBe('Tie');
    expect(result.activeEffectiveness.winner).toBe('Tie');
    expect(result.activeEffectiveness.reason).toContain('Недостаточно данных');
  });

  it('сравнивает skin fit только для запрошенного поддерживаемого типа кожи', () => {
    const skinTypeFit: SkinTypeFitAnalysis = {
      oily: { skinType: 'oily', score: -0.5, rating: 'poor', contributors: [] },
      dry: { skinType: 'dry', score: 0.8, rating: 'excellent', contributors: [] },
      sensitive: { skinType: 'sensitive', score: 0, rating: 'neutral', contributors: [] },
      acne: { skinType: 'acne', score: 0, rating: 'neutral', contributors: [] },
    };
    const analysisA = makeAnalysis({ skinTypeFit });
    const analysisB = makeAnalysis({
      skinTypeFit: {
        ...skinTypeFit,
        dry: { ...skinTypeFit.dry, score: 0.2, rating: 'good' },
      },
    });
    const item = makeBagItem('Product', []);

    expect(
      compareTwoProducts(item, analysisA, item, analysisB).sideBySide.skinTypeFit.a.score,
    ).toBe(null);
    const result = compareTwoProducts(item, analysisA, item, analysisB, 'dry');
    expect(result.sideBySide.skinTypeFit.a.label).toBe('90/100');
    expect(result.sideBySide.skinTypeFit.winner).toBe('A');
  });

  it('не считает отсутствие анализа рисков отсутствием самих рисков', () => {
    const item = makeBagItem('Product', []);
    const safe = makeAnalysis({
      endocrine: { hasDisruptors: false, disruptors: [], severityScore: 0, summary: '' },
      fungalAcne: { isSafe: true, flaggedIngredients: [], summary: '' },
    });
    const unknown = makeAnalysis();
    const result = compareTwoProducts(item, unknown, item, safe);

    expect(result.sideBySide.safety.a.endocrineRisk).toBeNull();
    expect(result.sideBySide.safety.a.fungalAcneRisk).toBeNull();
    expect(result.recommendation.prosB).not.toContain('Нет эндокринных разрушителей');
    expect(result.recommendation.prosB).not.toContain('Безопасно при грибковом акне');
  });

  it('различие общего рейтинга в 2 балла достигает ветки заметной разницы', () => {
    const item = makeBagItem('Product', []);
    const result = compareTwoProducts(
      item,
      makeAnalysis({ overallScore: 9 }),
      item,
      makeAnalysis({ overallScore: 7 }),
    );
    expect(result.recommendation.prosA).toContain('Заметно более высокий рейтинг состава');
  });

  it('не использует скрытый балл при сравнении продуктов', () => {
    const item = makeBagItem('Product', []);
    const result = compareTwoProducts(
      item,
      makeAnalysis({ overallScore: 2, scoreWithheld: true }),
      item,
      makeAnalysis({ overallScore: 9 }),
    );

    expect(result.sideBySide.overallScore.a).toBeNull();
    expect(result.sideBySide.overallScore.b).toBe(9);
    expect(result.sideBySide.overallScore.winner).toBe('Tie');
    expect(result.recommendation.prosA).not.toContain('Рейтинг состава');
    expect(result.recommendation.prosB).not.toContain('Заметно более высокий рейтинг состава');
  });

  it('не приписывает победителю преимущество по активам, когда их метрики неизвестны', () => {
    const item = makeBagItem('Product', []);
    const strongGoal = serumProfile('hydration', 'Увлажнение', ['Glycerin']);
    const weakGoal = {
      ...strongGoal,
      actions: [{ ...strongGoal.actions[0], strength: 1 as const }],
    };
    const result = compareTwoProducts(
      item,
      makeAnalysis({ overallScore: 9, productProfile: strongGoal }),
      item,
      makeAnalysis({ overallScore: 7, productProfile: weakGoal }),
    );

    expect(result.sideBySide.activeSupport.a.score).toBeNull();
    expect(result.sideBySide.activeSupport.b.score).toBeNull();
    expect(result.recommendation.winner).toBe('A');
    expect(result.recommendation.reason).toContain('сумме доступных сигналов');
    expect(result.recommendation.reason).not.toContain('лучше поддержка активов');
    expect(result.recommendation.reason).not.toContain('Оба средства хороши');
  });

  it('localizes visible comparison strings for EN', () => {
    const retinol = {
      name: 'Retinol',
      position: 0,
      rating: 'good' as const,
      functions: [],
      concentration: '',
      isMarketing: false,
    };
    const itemA = makeBagItem('Retinol A', [retinol]);
    const itemB = makeBagItem('Retinol B', [retinol]);
    const result = compareTwoProducts(
      itemA,
      makeAnalysis({ overallScore: 8 }),
      itemB,
      makeAnalysis({ overallScore: 6 }),
      undefined,
      'en',
    );
    expect(result.recommendation.reason).not.toMatch(/[а-яё]/i);
    expect(result.duplicateActives.length).toBeGreaterThan(0);
    expect(result.duplicateActives[0].adviceRu).not.toMatch(/[а-яё]/i);
    // skinType is undefined → skin fit is unknown → localized "No data"
    expect(result.sideBySide.skinTypeFit.a.label).toBe('No data');
  });

  it('describes SPF comparison as an INCI estimate, without a stability claim', () => {
    const item = makeBagItem('SPF', []);
    const broadSpectrum = makeAnalysis({
      productType: 'spf',
      uvProtection: {
        hasUVFilters: true,
        filters: [],
        coverage: 'broad_spectrum',
        stability: 'stable',
        hasMineral: false,
        hasChemical: true,
        badFilters: [],
        summary: '',
      },
    });
    const narrowSpectrum = makeAnalysis({
      productType: 'spf',
      uvProtection: {
        ...broadSpectrum.uvProtection!,
        coverage: 'uvb_only',
        stability: 'mixed',
      },
    });
    const result = compareTwoProducts(item, broadSpectrum, item, narrowSpectrum);

    expect(result.recommendation.prosA).toContain('Выше оценка UV-фильтров по составу');
    expect([...result.recommendation.prosA, ...result.recommendation.prosB].join(' ')).not.toMatch(
      /современн.*стабильн/i,
    );
  });
});
