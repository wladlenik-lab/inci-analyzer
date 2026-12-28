import { describe, it, expect, vi } from 'vitest';
import {
  analyzeProductLocally,
  parseRawCompositionLocally,
  compareProductsLocally,
  analyzeCosmeticBagLocally,
  analyzeHistoryShelfLocally,
} from './localAnalysisService';
import { getProAnalysis } from './proAnalysisService';
import type { UserProfile, AnalysisResult, CosmeticBagItem } from '../types';

const mockDb: Record<string, any> = {
  water: {
    name: 'Water',
    rating: 'good',
    category: 'moisturizer',
    description: 'Вода',
    functions: ['hydration'],
    pregnancySafe: true,
    comedogenic: 0,
    conflicts: [],
    synergies: [],
    typicalConcentration: '50–90%',
    notes: '',
    aliases: ['Aqua'],
  },
  'sodium laureth sulfate': {
    name: 'Sodium Laureth Sulfate',
    rating: 'warning',
    category: 'surfactant',
    description: 'SLES',
    functions: ['cleansing', 'foaming'],
    pregnancySafe: true,
    comedogenic: 3,
    conflicts: [],
    synergies: ['Cocamidopropyl Betaine'],
    typicalConcentration: '10–20%',
    notes: '',
    aliases: ['SLES'],
  },
  'cocamidopropyl betaine': {
    name: 'Cocamidopropyl Betaine',
    rating: 'good',
    category: 'surfactant',
    description: 'CAPB',
    functions: ['cleansing', 'foaming', 'mildness_enhancer'],
    pregnancySafe: true,
    comedogenic: 0,
    conflicts: [],
    synergies: ['Sodium Laureth Sulfate'],
    typicalConcentration: '3–10%',
    notes: '',
    aliases: ['CAPB'],
  },
  glycerin: {
    name: 'Glycerin',
    rating: 'good',
    category: 'moisturizer',
    description: 'Глицерин',
    functions: ['hydration', 'humectant'],
    pregnancySafe: true,
    comedogenic: 0,
    conflicts: [],
    synergies: [],
    typicalConcentration: '2–10%',
    notes: '',
    aliases: ['Glycerol'],
  },
  retinol: {
    name: 'Retinol',
    rating: 'good',
    category: 'active',
    description: 'Витамин A',
    functions: ['anti_aging', 'anti_acne', 'cell_renewal'],
    pregnancySafe: false,
    comedogenic: 0,
    conflicts: [
      'AHA (Glycolic Acid)',
      'BHA (Salicylic Acid)',
      'Benzoyl Peroxide',
      'Vitamin C (L-Ascorbic Acid)',
    ],
    synergies: ['Niacinamide', 'Peptides', 'Hyaluronic Acid', 'Ceramides'],
    typicalConcentration: '0.1–1%',
    notes: '',
    aliases: ['Vitamin A', 'Retinoid'],
  },
  niacinamide: {
    name: 'Niacinamide',
    rating: 'good',
    category: 'active',
    description: 'Витамин B3',
    functions: ['barrier_repair', 'sebum_control', 'brightening', 'pore_care'],
    pregnancySafe: true,
    comedogenic: 0,
    conflicts: ['Vitamin C (L-Ascorbic Acid)', 'AHA (Glycolic Acid)'],
    synergies: ['Zinc PCA', 'Hyaluronic Acid', 'Retinol', 'Ceramides'],
    typicalConcentration: '2–10%',
    notes: '',
    aliases: ['Nicotinamide', 'Vitamin B3', 'Niacin'],
  },
  'zinc pca': {
    name: 'Zinc PCA',
    rating: 'good',
    category: 'active',
    description: 'Цинк',
    functions: ['sebum_control', 'anti_acne', 'hydration'],
    pregnancySafe: true,
    comedogenic: 0,
    conflicts: [],
    synergies: ['Niacinamide', 'BHA (Salicylic Acid)'],
    typicalConcentration: '1–3%',
    notes: '',
    aliases: ['Zinc'],
  },
  'glycolic acid': {
    name: 'Glycolic Acid',
    rating: 'warning',
    category: 'active',
    description: 'AHA',
    functions: ['exfoliation', 'brightening', 'anti_aging'],
    pregnancySafe: false,
    comedogenic: 0,
    conflicts: ['Retinol', 'Benzoyl Peroxide', 'Vitamin C (L-Ascorbic Acid)'],
    synergies: ['Hyaluronic Acid', 'Niacinamide'],
    typicalConcentration: '5–10%',
    notes: '',
    aliases: ['AHA'],
  },
  'hyaluronic acid': {
    name: 'Hyaluronic Acid',
    rating: 'good',
    category: 'active',
    description: 'HA',
    functions: ['hydration', 'plumping', 'barrier_repair'],
    pregnancySafe: true,
    comedogenic: 0,
    conflicts: [],
    synergies: ['Niacinamide', 'Retinol', 'Ceramides', 'Vitamin C'],
    typicalConcentration: '0.1–2%',
    notes: '',
    aliases: ['HA', 'Sodium Hyaluronate'],
  },
  'coconut oil': {
    name: 'Coconut Oil',
    rating: 'warning',
    category: 'hair',
    description: 'Кокос',
    functions: ['moisturizing', 'protein_protection'],
    pregnancySafe: true,
    comedogenic: 4,
    conflicts: [],
    synergies: [],
    typicalConcentration: '1–5%',
    notes: '',
    aliases: ['Cocos Nucifera Oil'],
  },
  'isopropyl palmitate': {
    name: 'Isopropyl Palmitate',
    rating: 'warning',
    category: 'moisturizer',
    description: 'IPP',
    functions: ['emollient'],
    pregnancySafe: true,
    comedogenic: 4,
    conflicts: [],
    synergies: [],
    typicalConcentration: '1–10%',
    notes: '',
    aliases: ['IPP'],
  },
  'mineral oil': {
    name: 'Mineral Oil',
    rating: 'warning',
    category: 'hair',
    description: 'Минералка',
    functions: ['smoothing', 'occlusive'],
    pregnancySafe: true,
    comedogenic: 0,
    conflicts: [],
    synergies: [],
    typicalConcentration: '1–5%',
    notes: '',
    aliases: ['Paraffinum Liquidum'],
  },
  'alcohol denat': {
    name: 'Alcohol Denat',
    rating: 'bad',
    category: 'additive',
    description: 'Спирт',
    functions: ['solvent', 'preservative', 'texture_enhancer'],
    pregnancySafe: true,
    comedogenic: 0,
    conflicts: [],
    synergies: [],
    typicalConcentration: '5–40%',
    notes: '',
    aliases: ['Denatured Alcohol', 'Alcohol', 'Ethanol'],
  },
  aqua: {
    name: 'Water',
    rating: 'good',
    category: 'moisturizer',
    description: 'Вода',
    functions: ['hydration'],
    pregnancySafe: true,
    comedogenic: 0,
    conflicts: [],
    synergies: [],
    typicalConcentration: '50–90%',
    notes: '',
    aliases: ['Aqua'],
  },
};

vi.mock('./ingredientDbService', () => ({
  loadCustomKnowledge: vi.fn(async () => {}),
  resolveIngredientsByNames: vi.fn(async (names: string[]) => {
    const map = new Map();
    for (const n of names) {
      const key = n.toLowerCase();
      if (mockDb[key]) map.set(key, mockDb[key]);
    }
    return map;
  }),
  resolveIngredientsByNamesSync: vi.fn((names: string[]) => {
    const map = new Map();
    for (const n of names) {
      const key = n.toLowerCase();
      if (mockDb[key]) map.set(key, mockDb[key]);
    }
    return map;
  }),
  searchIngredientFuzzy: vi.fn(async () => []),
  findIngredientByName: vi.fn(async () => null),
  bulkInsertIngredients: vi.fn(async () => ({ inserted: 0, errors: [] })),
}));

vi.mock('./cosingLoader', () => ({
  isCosingLoaded: vi.fn(() => true),
  loadCosingData: vi.fn(async () => {}),
}));

const defaultProfile: UserProfile = {
  firstName: '',
  lastName: '',
  age: undefined,
  gender: '',
  skinType: 'normal',
  sensitivity: 'low',
  concerns: [],
  allergies: [],
  pregnancy: false,
  strictMode: false,
  hairType: undefined,
  hairThickness: undefined,
  hairDensity: undefined,
  scalpType: undefined,
  colorTreated: undefined,
  hairConcerns: [],
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'system',
};

const pregnancyProfile: UserProfile = { ...defaultProfile, pregnancy: true };
const sensitiveProfile: UserProfile = { ...defaultProfile, sensitivity: 'high' };

describe('analyzeProductLocally', () => {
  it('should analyze a simple cleanser with water and surfactants', async () => {
    const composition = 'Water, Sodium Laureth Sulfate, Cocamidopropyl Betaine, Glycerin';
    const result = await analyzeProductLocally(
      composition,
      'cleanser',
      'Очищающее средство',
      defaultProfile,
    );

    expect(result).toBeDefined();
    expect(result.productType).toBe('cleanser');
    expect(result.ingredients.length).toBeGreaterThanOrEqual(3);
    expect(result.overallScore).toBeGreaterThanOrEqual(0);
    expect(result.overallScore).toBeLessThanOrEqual(100);
    expect(result.scales.length).toBeGreaterThan(0);
    expect(result.structuredReport).toBeDefined();
    expect(result.scoreBreakdown).toBeDefined();
    expect(result.scoreBreakdown?.length).toBeGreaterThan(0);
  });

  it('should return score = 0 for empty composition', async () => {
    const result = await analyzeProductLocally('', 'cream', 'Крем', defaultProfile);
    expect(result.ingredients.length).toBe(0);
    expect(result.overallScore).toBe(0);
  });

  it('should mark unknown ingredients when composition is gibberish', async () => {
    const result = await analyzeProductLocally(
      'Xyz123, Abc789, UnknownMagic',
      'serum',
      'Сыворотка',
      defaultProfile,
    );
    // Unmatched ingredients get 'neutral' rating (no DB match)
    const unmatched = result.ingredients.filter(
      (i) => i.rating === 'neutral' || i.rating === 'unknown',
    );
    expect(unmatched.length).toBeGreaterThanOrEqual(2);
  });

  it('should penalize low-confidence unknown compositions in overall score and transparency scale', async () => {
    const result = await analyzeProductLocally(
      'Xyz123, Abc789, UnknownMagic',
      'serum',
      'Сыворотка',
      defaultProfile,
    );
    const transparencyScale = result.scales.find((scale) => scale.id === 'transparency');

    // Ф8: оффлайн-ветка переиспользует computeUniversalOverallScore (один INCI —
    // один балл, типонезависимо). Полностью неизвестный состав по-прежнему
    // штрафуется, но базовый универсальный скор даёт 4/10 вместо прежних ≤2.
    expect(result.overallScore).toBeLessThanOrEqual(4);
    expect(transparencyScale?.score).toBeLessThanOrEqual(10);
  });

  it('should detect retinoid and add pregnancy warning', async () => {
    const composition = 'Retinol, Water, Glycerin';
    const result = await analyzeProductLocally(composition, 'serum', 'Сыворотка', pregnancyProfile);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.nextSteps?.length).toBeGreaterThan(0);
  });

  it('should catch unresolved retinoid names in pregnancy safety fallback', async () => {
    const composition = 'Retinoic Acid, Water, Glycerin';
    const result = await analyzeProductLocally(composition, 'serum', 'Сыворотка', pregnancyProfile);

    expect(result.pregnancySafety).toBe('unsafe');
    expect(result.warnings.join(' ')).toMatch(/беремен.*нельз/i);
    expect(result.nextSteps?.length).toBeGreaterThan(0);
  });

  it('should catch hydroquinone in pregnancy safety fallback', async () => {
    const composition = 'Hydroquinone, Water, Glycerin';
    const result = await analyzeProductLocally(composition, 'serum', 'Сыворотка', pregnancyProfile);

    expect(result.pregnancySafety).toBe('unsafe');
    expect(result.pregnancyUnsafeIngredients?.some((name) => /hydroquinone/i.test(name))).toBe(
      true,
    );
    expect(result.warnings.join(' ')).toMatch(/беремен.*нельз/i);
  });

  it('should mark salicylic acid as pregnancy unknown (no data)', async () => {
    const composition = 'Salicylic Acid, Water, Glycerin';
    const result = await analyzeProductLocally(
      composition,
      'exfoliant',
      'Пилинг',
      pregnancyProfile,
    );

    expect(result.pregnancySafety).toBe('unknown');
    expect(result.warnings.join(' ')).toMatch(/беремен.*нет данных/i);
  });

  it('should mark benzoyl peroxide as pregnancy unknown (no data)', async () => {
    const composition = 'Benzoyl Peroxide, Water, Glycerin';
    const result = await analyzeProductLocally(
      composition,
      'spot',
      'Точечное средство',
      pregnancyProfile,
    );

    expect(result.pregnancySafety).toBe('unknown');
    expect(result.warnings.join(' ')).toMatch(/беремен.*нет данных/i);
  });

  it('should flag high-sensitivity irritants', async () => {
    const composition = 'Sodium Laureth Sulfate, Water, Alcohol Denat.';
    const result = await analyzeProductLocally(composition, 'toner', 'Тоник', sensitiveProfile);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('should not mark warning-heavy formulas as perfectly safe', async () => {
    const composition = 'Water, Sodium Laureth Sulfate, Glycerin';
    const result = await analyzeProductLocally(
      composition,
      'cleanser',
      'Очищающее средство',
      defaultProfile,
    );
    const safetyScale = result.scales.find((scale) => scale.id === 'safety');

    expect(safetyScale).toBeDefined();
    expect(safetyScale?.score ?? 100).toBeLessThan(100);
  });

  it('should detect conflicts between retinol and acids', async () => {
    const composition = 'Retinol, Glycolic Acid, Water';
    const result = await analyzeProductLocally(composition, 'serum', 'Сыворотка', defaultProfile);
    expect(result.conflicts.length).toBeGreaterThan(0);
  });

  it('should detect synergies like Niacinamide + Zinc', async () => {
    const composition = 'Niacinamide, Zinc PCA, Water';
    const result = await analyzeProductLocally(composition, 'serum', 'Сыворотка', defaultProfile);
    expect(result.synergies.length).toBeGreaterThan(0);
  });

  it('should calculate comedogenic ingredients correctly', async () => {
    const composition = 'Coconut Oil, Isopropyl Palmitate, Water';
    const result = await analyzeProductLocally(composition, 'cream', 'Крем', defaultProfile);
    expect(result.comedogenic.length).toBeGreaterThan(0);
    expect(result.comedogenic.every((c) => c.rating > 0 && c.rating <= 5)).toBe(true);
  });

  it('should detect marketing/trace ingredients', async () => {
    const composition = 'Water, Glycerin, Retinol (trace), Niacinamide 0.0001%';
    const result = await analyzeProductLocally(composition, 'serum', 'Сыворотка', defaultProfile);
    expect(result.hasMarketingDoses).toBe(true);
    expect(result.marketingIngredients.length).toBeGreaterThanOrEqual(1);
  });

  it('should generate next steps for SPF without UV filters', async () => {
    const composition = 'Water, Glycerin, Mineral Oil';
    const result = await analyzeProductLocally(composition, 'spf', 'SPF', defaultProfile);
    expect(result.nextSteps?.length).toBeGreaterThan(0);
  });

  it('should generate next steps for retinoid-containing product', async () => {
    const composition = 'Retinol, Water';
    const result = await analyzeProductLocally(composition, 'serum', 'Сыворотка', defaultProfile);
    expect(result.nextSteps?.length).toBeGreaterThan(0);
  });

  it('should build concentration analysis for legacy local path', async () => {
    const composition = 'Water, Niacinamide 5%, Glycerin';
    const result = await analyzeProductLocally(composition, 'serum', 'Сыворотка', defaultProfile);

    expect(result.concentrationAnalysis).toBeDefined();
    expect(
      result.concentrationAnalysis?.detected.some((item) => item.ingredient === 'Niacinamide'),
    ).toBe(true);
    expect(result.analysisConfidence?.score ?? 0).toBeGreaterThan(0);
    expect(getProAnalysis(result).activeCoverage?.recognizedActives ?? 0).toBeGreaterThan(0);
    expect(result.productProfile?.bestFor.join(' ')).toMatch(/пост-акне|барьер|жирн|обезвож/i);
    expect(result.productProfile?.oneLiner.startsWith('cosmeticBag.')).toBe(false);
  });

  it('should score within valid range for all product types', async () => {
    const composition = 'Water, Glycerin, Sodium Hyaluronate';
    const types = ['cleanser', 'cream', 'serum', 'spf', 'toner', 'mask'];
    for (const type of types) {
      const result = await analyzeProductLocally(composition, type, type, defaultProfile);
      expect(result.overallScore).toBeGreaterThanOrEqual(0);
      expect(result.overallScore).toBeLessThanOrEqual(100);
    }
  });

  it('should keep score breakdown on a real 10-point display scale', async () => {
    const composition = 'Water, Sodium Laureth Sulfate, Cocamidopropyl Betaine, Glycerin';
    const result = await analyzeProductLocally(
      composition,
      'cleanser',
      'Очищающее средство',
      defaultProfile,
    );

    expect(result.scoreBreakdown?.length).toBeGreaterThan(0);
    expect(result.scoreBreakdown?.every((item) => item.score >= 0 && item.score <= 10)).toBe(true);
  });

  it('sets rating="unknown" and scoreWithheld=true on garbage/unrecognized compositions', async () => {
    const result = await analyzeProductLocally(
      'привет как дела 12345 абракадабра',
      'universal',
      'Универсальный анализ',
      defaultProfile,
    );

    expect(result.ingredients.length).toBeGreaterThan(0);
    expect(result.ingredients.every((i) => i.rating === 'unknown')).toBe(true);
    expect(result.recognitionRate).toBe(0);
    expect(result.scoreWithheld).toBe(true);
    expect(result.algorithmVerdict).toMatch(/недостаточно распознанных ингредиентов/i);
    expect(result.structuredReport?.flash_verdict).toMatch(
      /недостаточно распознанных ингредиентов/i,
    );
    expect(result.scoreExplanation).toMatch(/числовой балл скрыт/i);
    expect(result.overallScore).toBeLessThanOrEqual(4);
  });

  it('sets scoreWithheld=true when fewer than 50% of ingredients are recognized', async () => {
    const result = await analyzeProductLocally(
      'Aqua, XyzMagic1, XyzMagic2, XyzMagic3',
      'serum',
      'Сыворотка',
      defaultProfile,
    );

    expect(result.recognitionRate).toBe(0.25);
    expect(result.scoreWithheld).toBe(true);
  });
});

describe('parseRawCompositionLocally', () => {
  it('should split by commas and semicolons', async () => {
    const result = await parseRawCompositionLocally('Aqua; Glycerin, Niacinamide\nWater', 'serum');
    expect(result.ingredients.length).toBe(4);
  });

  it('should filter out short fragments', async () => {
    const result = await parseRawCompositionLocally('A, B, OK ingredient', 'serum');
    expect(result.ingredients.every((i) => i.name.length > 2)).toBe(true);
  });

  it('should handle empty string', async () => {
    const result = await parseRawCompositionLocally('', 'serum');
    expect(result.ingredients.length).toBe(0);
    expect(result.summary.total).toBe(0);
  });
});

describe('compareProductsLocally', () => {
  function makeResult(
    overrides: Partial<AnalysisResult> & { ingredients: AnalysisResult['ingredients'] },
  ): AnalysisResult {
    const { ingredients, ...rest } = overrides;
    return {
      id: '1',
      date: new Date().toISOString(),
      productType: 'serum',
      productTypeRu: 'Сыворотка',
      rawComposition: '',
      overallScore: 80,
      algorithmVerdict: 'good',
      ingredients,
      scales: [],
      comedogenic: [],
      warnings: [],
      conflicts: [],
      synergies: [],
      hasMarketingDoses: false,
      marketingIngredients: [],
      marketingDoseCount: 0,
      structuredReport: { flash_verdict: '', findings: [], skin_match: [], conclusion: '' },
      scoreBreakdown: [],
      nextSteps: [],
      productProfile: undefined as any,
      comedogenicIndex: 0,
      comedogenicRisk: 'none',
      scoreExplanation: '',
      ...rest,
    };
  }

  it('should detect retinoid + acid conflict', async () => {
    const a = makeResult({
      productType: 'serum',
      productTypeRu: 'Сыворотка',
      ingredients: [
        {
          name: 'Retinol',
          rating: 'good',
          functions: ['anti_aging'],
          concentration: '1%',
          isMarketing: false,
          position: 0,
        },
        {
          name: 'Water',
          rating: 'good',
          functions: ['hydration'],
          concentration: '90%',
          isMarketing: false,
          position: 1,
        },
      ],
    });
    const b = makeResult({
      id: '2',
      productType: 'toner',
      productTypeRu: 'Тоник',
      ingredients: [
        {
          name: 'Glycolic Acid',
          rating: 'warning',
          functions: ['exfoliation'],
          concentration: '5%',
          isMarketing: false,
          position: 0,
        },
        {
          name: 'Water',
          rating: 'good',
          functions: ['hydration'],
          concentration: '90%',
          isMarketing: false,
          position: 1,
        },
      ],
    });

    const result = await compareProductsLocally(a, b);
    expect(result.conflicts.length).toBeGreaterThan(0);
    expect(result.overallCompatibility).toBeLessThan(80);
  });

  it('should give high score for compatible products', async () => {
    const a = makeResult({
      ingredients: [
        {
          name: 'Niacinamide',
          rating: 'good',
          functions: ['brightening'],
          concentration: '5%',
          isMarketing: false,
          position: 0,
        },
      ],
    });
    const b = makeResult({
      id: '2',
      productType: 'cream',
      productTypeRu: 'Крем',
      ingredients: [
        {
          name: 'Hyaluronic Acid',
          rating: 'good',
          functions: ['hydration'],
          concentration: '2%',
          isMarketing: false,
          position: 0,
        },
      ],
    });

    const result = await compareProductsLocally(a, b);
    expect(result.overallCompatibility).toBeGreaterThanOrEqual(80);
    expect(result.conflicts.length).toBe(0);
  });

  it('should handle empty ingredient lists', async () => {
    const a = makeResult({ ingredients: [] });
    const b = makeResult({
      id: '2',
      ingredients: [
        {
          name: 'Water',
          rating: 'good',
          functions: ['hydration'],
          concentration: '100%',
          isMarketing: false,
          position: 0,
        },
      ],
    });

    const result = await compareProductsLocally(a, b);
    expect(result.overallCompatibility).toBeGreaterThanOrEqual(0);
    expect(result.overallCompatibility).toBeLessThanOrEqual(100);
    expect(result.conflicts.length).toBe(0);
  });

  it('should detect synergies between products', async () => {
    const a = makeResult({
      ingredients: [
        {
          name: 'Niacinamide',
          rating: 'good',
          functions: ['brightening'],
          concentration: '5%',
          isMarketing: false,
          position: 0,
        },
      ],
    });
    const b = makeResult({
      id: '2',
      productType: 'serum',
      productTypeRu: 'Сыворотка',
      ingredients: [
        {
          name: 'Zinc PCA',
          rating: 'good',
          functions: ['sebum_control'],
          concentration: '2%',
          isMarketing: false,
          position: 0,
        },
      ],
    });

    const result = await compareProductsLocally(a, b);
    expect(result.synergies.length).toBeGreaterThan(0);
    expect(result.overallCompatibility).toBeGreaterThan(80);
  });

  it('should return perfect score for identical compatible products', async () => {
    const a = makeResult({
      ingredients: [
        {
          name: 'Glycerin',
          rating: 'good',
          functions: ['hydration'],
          concentration: '5%',
          isMarketing: false,
          position: 0,
        },
      ],
    });
    const b = makeResult({
      id: '2',
      ingredients: [
        {
          name: 'Glycerin',
          rating: 'good',
          functions: ['hydration'],
          concentration: '5%',
          isMarketing: false,
          position: 0,
        },
      ],
    });

    const result = await compareProductsLocally(a, b);
    expect(result.overallCompatibility).toBeGreaterThanOrEqual(80);
    expect(result.conflicts.length).toBe(0);
  });

  it('should label compatibility correctly', async () => {
    // High compatibility → label should be positive
    const goodA = makeResult({
      ingredients: [
        {
          name: 'Niacinamide',
          rating: 'good',
          functions: ['brightening'],
          concentration: '5%',
          isMarketing: false,
          position: 0,
        },
      ],
    });
    const goodB = makeResult({
      id: '2',
      productType: 'cream',
      productTypeRu: 'Крем',
      ingredients: [
        {
          name: 'Hyaluronic Acid',
          rating: 'good',
          functions: ['hydration'],
          concentration: '2%',
          isMarketing: false,
          position: 0,
        },
      ],
    });

    const goodResult = await compareProductsLocally(goodA, goodB);
    expect(goodResult.overallCompatibility).toBeGreaterThanOrEqual(80);
    expect(goodResult.compatibilityLabel).toContain('Отличн');

    // Conflict → label should indicate issue
    const conflictA = makeResult({
      ingredients: [
        {
          name: 'Retinol',
          rating: 'good',
          functions: ['anti_aging'],
          concentration: '1%',
          isMarketing: false,
          position: 0,
        },
      ],
    });
    const conflictB = makeResult({
      id: '2',
      productType: 'toner',
      productTypeRu: 'Тоник',
      ingredients: [
        {
          name: 'Glycolic Acid',
          rating: 'warning',
          functions: ['exfoliation'],
          concentration: '10%',
          isMarketing: false,
          position: 0,
        },
      ],
    });

    const conflictResult = await compareProductsLocally(conflictA, conflictB);
    expect(conflictResult.overallCompatibility).toBeLessThan(100);
    expect(conflictResult.conflicts.length).toBeGreaterThan(0);
  });
});

describe('analyzeCosmeticBagLocally', () => {
  it('should detect missing cleanser and SPF', async () => {
    const items: CosmeticBagItem[] = [
      {
        id: '1',
        name: 'My Serum',
        productType: 'serum',
        timeOfDay: 'pm',
        addedAt: new Date().toISOString(),
        ingredients: [
          {
            name: 'Niacinamide',
            rating: 'good',
            functions: ['brightening'],
            concentration: '5%',
            isMarketing: false,
            position: 0,
          },
        ],
      },
    ];
    const result = await analyzeCosmeticBagLocally(items, defaultProfile);
    expect(result.missingSteps.some((m) => m.step.includes('Очищение'))).toBe(true);
    expect(result.missingSteps.some((m) => m.step.includes('SPF'))).toBe(true);
  });

  it('should detect retinoid in AM routine', async () => {
    const items: CosmeticBagItem[] = [
      {
        id: '1',
        name: 'Retinol Serum',
        productType: 'serum',
        timeOfDay: 'am',
        addedAt: new Date().toISOString(),
        ingredients: [
          {
            name: 'Retinol',
            rating: 'good',
            functions: ['anti_aging'],
            concentration: '0.5%',
            isMarketing: false,
            position: 0,
          },
        ],
      },
    ];
    const result = await analyzeCosmeticBagLocally(items, defaultProfile);
    expect(result.conflicts.some((c) => c.reason.includes('утром'))).toBe(true);
  });

  it('should detect duplicate actives across products', async () => {
    const items: CosmeticBagItem[] = [
      {
        id: '1',
        name: 'Serum A',
        productType: 'serum',
        timeOfDay: 'both',
        addedAt: new Date().toISOString(),
        ingredients: [
          {
            name: 'Niacinamide',
            rating: 'good',
            functions: ['brightening'],
            concentration: '5%',
            isMarketing: false,
            position: 0,
          },
        ],
      },
      {
        id: '2',
        name: 'Serum B',
        productType: 'serum',
        timeOfDay: 'both',
        addedAt: new Date().toISOString(),
        ingredients: [
          {
            name: 'Niacinamide',
            rating: 'good',
            functions: ['brightening'],
            concentration: '10%',
            isMarketing: false,
            position: 0,
          },
        ],
      },
    ];
    const result = await analyzeCosmeticBagLocally(items, defaultProfile);
    expect(result.duplicateActives.length).toBeGreaterThan(0);
  });

  it('should handle empty cosmetic bag', async () => {
    const result = await analyzeCosmeticBagLocally([], defaultProfile);
    expect(result.missingSteps.length).toBeGreaterThan(0);
    expect(result.missingSteps.some((m) => m.step.includes('Очищение'))).toBe(true);
    expect(result.missingSteps.some((m) => m.step.includes('SPF'))).toBe(true);
    expect(result.overallScore).toBeGreaterThanOrEqual(0);
    expect(result.overallScore).toBeLessThanOrEqual(100);
  });

  it('should detect synergies in cosmetic bag', async () => {
    const items: CosmeticBagItem[] = [
      {
        id: '1',
        name: 'Niacinamide Serum',
        productType: 'serum',
        timeOfDay: 'pm',
        addedAt: new Date().toISOString(),
        ingredients: [
          {
            name: 'Niacinamide',
            rating: 'good',
            functions: ['brightening'],
            concentration: '5%',
            isMarketing: false,
            position: 0,
          },
        ],
      },
      {
        id: '2',
        name: 'Zinc Serum',
        productType: 'serum',
        timeOfDay: 'pm',
        addedAt: new Date().toISOString(),
        ingredients: [
          {
            name: 'Zinc PCA',
            rating: 'good',
            functions: ['sebum_control'],
            concentration: '2%',
            isMarketing: false,
            position: 0,
          },
        ],
      },
    ];
    const result = await analyzeCosmeticBagLocally(items, defaultProfile);
    expect(result.synergies.length).toBeGreaterThan(0);
  });

  it('should give higher score for complete routine', async () => {
    const items: CosmeticBagItem[] = [
      {
        id: '1',
        name: 'Cleanser',
        productType: 'cleanser',
        timeOfDay: 'both',
        addedAt: new Date().toISOString(),
        ingredients: [
          {
            name: 'Water',
            rating: 'good',
            functions: ['hydration'],
            concentration: '80%',
            isMarketing: false,
            position: 0,
          },
        ],
      },
      {
        id: '2',
        name: 'Serum',
        productType: 'serum',
        timeOfDay: 'both',
        addedAt: new Date().toISOString(),
        ingredients: [
          {
            name: 'Niacinamide',
            rating: 'good',
            functions: ['brightening'],
            concentration: '5%',
            isMarketing: false,
            position: 0,
          },
        ],
      },
      {
        id: '3',
        name: 'Cream',
        productType: 'cream',
        timeOfDay: 'both',
        addedAt: new Date().toISOString(),
        ingredients: [
          {
            name: 'Glycerin',
            rating: 'good',
            functions: ['hydration'],
            concentration: '5%',
            isMarketing: false,
            position: 0,
          },
        ],
      },
      {
        id: '4',
        name: 'SPF',
        productType: 'spf',
        timeOfDay: 'am',
        addedAt: new Date().toISOString(),
        ingredients: [
          {
            name: 'Zinc Oxide',
            rating: 'good',
            functions: ['uv_protection'],
            concentration: '15%',
            isMarketing: false,
            position: 0,
          },
        ],
      },
    ];
    const result = await analyzeCosmeticBagLocally(items, defaultProfile);
    expect(result.overallScore).toBeGreaterThanOrEqual(60);
    expect(result.missingSteps.length).toBe(0);
  });

  it('should calculate routine order for AM and PM', async () => {
    const items: CosmeticBagItem[] = [
      {
        id: '1',
        name: 'Cleanser',
        productType: 'cleanser',
        timeOfDay: 'both',
        addedAt: new Date().toISOString(),
        ingredients: [
          {
            name: 'Water',
            rating: 'good',
            functions: ['hydration'],
            concentration: '80%',
            isMarketing: false,
            position: 0,
          },
        ],
      },
      {
        id: '2',
        name: 'Toner',
        productType: 'toner',
        timeOfDay: 'both',
        addedAt: new Date().toISOString(),
        ingredients: [
          {
            name: 'Glycerin',
            rating: 'good',
            functions: ['hydration'],
            concentration: '5%',
            isMarketing: false,
            position: 0,
          },
        ],
      },
      {
        id: '3',
        name: 'Serum',
        productType: 'serum',
        timeOfDay: 'both',
        addedAt: new Date().toISOString(),
        ingredients: [
          {
            name: 'Niacinamide',
            rating: 'good',
            functions: ['brightening'],
            concentration: '5%',
            isMarketing: false,
            position: 0,
          },
        ],
      },
      {
        id: '4',
        name: 'Cream',
        productType: 'cream',
        timeOfDay: 'both',
        addedAt: new Date().toISOString(),
        ingredients: [
          {
            name: 'Hyaluronic Acid',
            rating: 'good',
            functions: ['hydration'],
            concentration: '2%',
            isMarketing: false,
            position: 0,
          },
        ],
      },
    ];
    const result = await analyzeCosmeticBagLocally(items, defaultProfile);
    expect(result.routineOrder.am.length).toBeGreaterThan(0);
    expect(result.routineOrder.pm.length).toBeGreaterThan(0);
    // Cleanser should come before serum
    const cleanserStep = result.routineOrder.am.find((o: any) => o.productId === '1');
    const serumStep = result.routineOrder.am.find((o: any) => o.productId === '3');
    expect(cleanserStep!.step).toBeLessThan(serumStep!.step);
  });
});

describe('analyzeHistoryShelfLocally', () => {
  it('should score shelf based on conflicts and synergies', async () => {
    const items: AnalysisResult[] = [
      {
        id: '1',
        date: new Date().toISOString(),
        productType: 'serum',
        productTypeRu: 'Сыворотка',
        rawComposition: 'Retinol',
        overallScore: 80,
        algorithmVerdict: 'good',
        ingredients: [
          {
            name: 'Retinol',
            rating: 'good',
            functions: ['anti_aging'],
            concentration: '1%',
            isMarketing: false,
            position: 0,
          },
        ],
        scales: [],
        comedogenic: [],
        warnings: [],
        conflicts: [],
        synergies: [],
        hasMarketingDoses: false,
        marketingIngredients: [],
        marketingDoseCount: 0,
        structuredReport: { flash_verdict: '', findings: [], skin_match: [], conclusion: '' },
        scoreBreakdown: [],
        nextSteps: [],
        productProfile: undefined as any,
        comedogenicIndex: 0,
        comedogenicRisk: 'none',
        scoreExplanation: '',
      },
      {
        id: '2',
        date: new Date().toISOString(),
        productType: 'toner',
        productTypeRu: 'Тоник',
        rawComposition: 'Glycolic Acid',
        overallScore: 70,
        algorithmVerdict: 'warning',
        ingredients: [
          {
            name: 'Glycolic Acid',
            rating: 'warning',
            functions: ['exfoliation'],
            concentration: '5%',
            isMarketing: false,
            position: 0,
          },
        ],
        scales: [],
        comedogenic: [],
        warnings: [],
        conflicts: [],
        synergies: [],
        hasMarketingDoses: false,
        marketingIngredients: [],
        marketingDoseCount: 0,
        structuredReport: { flash_verdict: '', findings: [], skin_match: [], conclusion: '' },
        scoreBreakdown: [],
        nextSteps: [],
        productProfile: undefined as any,
        comedogenicIndex: 0,
        comedogenicRisk: 'none',
        scoreExplanation: '',
      },
    ];
    const result = await analyzeHistoryShelfLocally(items);
    expect(result.shelfScore).toBeGreaterThanOrEqual(0);
    expect(result.shelfScore).toBeLessThanOrEqual(100);
    expect(result.conflicts.length).toBeGreaterThan(0);
  });

  it('should recommend missing SPF', async () => {
    const items: AnalysisResult[] = [
      {
        id: '1',
        date: new Date().toISOString(),
        productType: 'cream',
        productTypeRu: 'Крем',
        rawComposition: 'Water',
        overallScore: 60,
        algorithmVerdict: 'neutral',
        ingredients: [
          {
            name: 'Water',
            rating: 'good',
            functions: ['hydration'],
            concentration: '90%',
            isMarketing: false,
            position: 0,
          },
        ],
        scales: [],
        comedogenic: [],
        warnings: [],
        conflicts: [],
        synergies: [],
        hasMarketingDoses: false,
        marketingIngredients: [],
        marketingDoseCount: 0,
        structuredReport: { flash_verdict: '', findings: [], skin_match: [], conclusion: '' },
        scoreBreakdown: [],
        nextSteps: [],
        productProfile: undefined as any,
        comedogenicIndex: 0,
        comedogenicRisk: 'none',
        scoreExplanation: '',
      },
    ];
    const result = await analyzeHistoryShelfLocally(items);
    expect(result.missingSteps).toContain('SPF');
    expect(result.recommendations.some((r) => r.includes('SPF'))).toBe(true);
  });

  it('should handle empty shelf', async () => {
    const result = await analyzeHistoryShelfLocally([]);
    expect(result.shelfScore).toBeGreaterThanOrEqual(0);
    expect(result.shelfScore).toBeLessThanOrEqual(100);
    expect(result.conflicts.length).toBe(0);
    expect(result.synergies.length).toBe(0);
  });

  it('should detect synergies across 3+ products', async () => {
    const items: AnalysisResult[] = [
      {
        id: '1',
        date: new Date().toISOString(),
        productType: 'serum',
        productTypeRu: 'Сыворотка',
        rawComposition: 'Niacinamide',
        overallScore: 80,
        algorithmVerdict: 'good',
        ingredients: [
          {
            name: 'Niacinamide',
            rating: 'good',
            functions: ['brightening'],
            concentration: '5%',
            isMarketing: false,
            position: 0,
          },
        ],
        scales: [],
        comedogenic: [],
        warnings: [],
        conflicts: [],
        synergies: [],
        hasMarketingDoses: false,
        marketingIngredients: [],
        marketingDoseCount: 0,
        structuredReport: { flash_verdict: '', findings: [], skin_match: [], conclusion: '' },
        scoreBreakdown: [],
        nextSteps: [],
        productProfile: undefined as any,
        comedogenicIndex: 0,
        comedogenicRisk: 'none',
        scoreExplanation: '',
      },
      {
        id: '2',
        date: new Date().toISOString(),
        productType: 'serum',
        productTypeRu: 'Сыворотка',
        rawComposition: 'Zinc PCA',
        overallScore: 80,
        algorithmVerdict: 'good',
        ingredients: [
          {
            name: 'Zinc PCA',
            rating: 'good',
            functions: ['sebum_control'],
            concentration: '2%',
            isMarketing: false,
            position: 0,
          },
        ],
        scales: [],
        comedogenic: [],
        warnings: [],
        conflicts: [],
        synergies: [],
        hasMarketingDoses: false,
        marketingIngredients: [],
        marketingDoseCount: 0,
        structuredReport: { flash_verdict: '', findings: [], skin_match: [], conclusion: '' },
        scoreBreakdown: [],
        nextSteps: [],
        productProfile: undefined as any,
        comedogenicIndex: 0,
        comedogenicRisk: 'none',
        scoreExplanation: '',
      },
      {
        id: '3',
        date: new Date().toISOString(),
        productType: 'cream',
        productTypeRu: 'Крем',
        rawComposition: 'Hyaluronic Acid',
        overallScore: 80,
        algorithmVerdict: 'good',
        ingredients: [
          {
            name: 'Hyaluronic Acid',
            rating: 'good',
            functions: ['hydration'],
            concentration: '2%',
            isMarketing: false,
            position: 0,
          },
        ],
        scales: [],
        comedogenic: [],
        warnings: [],
        conflicts: [],
        synergies: [],
        hasMarketingDoses: false,
        marketingIngredients: [],
        marketingDoseCount: 0,
        structuredReport: { flash_verdict: '', findings: [], skin_match: [], conclusion: '' },
        scoreBreakdown: [],
        nextSteps: [],
        productProfile: undefined as any,
        comedogenicIndex: 0,
        comedogenicRisk: 'none',
        scoreExplanation: '',
      },
    ];
    const result = await analyzeHistoryShelfLocally(items);
    expect(result.shelfScore).toBeGreaterThanOrEqual(0);
    expect(result.shelfScore).toBeLessThanOrEqual(100);
    expect(result.synergies.length).toBeGreaterThan(0);
    expect(result.conflicts.length).toBe(0);
  });
});
