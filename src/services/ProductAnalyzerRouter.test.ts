/**
 * ProductAnalyzerRouter Tests
 *
 * Tests routing of all 22+ product types to correct analyzers.
 */

import { describe, it, expect, vi } from 'vitest';
import { analyzeProductWithRouter } from './ProductAnalyzerRouter';
import type { UserProfile, Subcategory } from '../types';
import { resolveIngredientsByNames } from './ingredientDbService';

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

vi.mock('./ingredientDbService', () => ({
  loadCustomKnowledge: vi.fn(async () => {}),
  resolveIngredientsByNames: vi.fn(async () => new Map()),
  searchIngredientFuzzy: vi.fn(async () => []),
  findIngredientByName: vi.fn(async () => null),
}));

vi.mock('./hair/weatherService', () => ({
  getCurrentWeatherData: vi.fn(async () => ({
    tempF: 72,
    tempC: 22,
    humidity: 65,
    dewPoint: 55,
    dewPointAnalysis: {
      currentDewPoint: 55,
      humidity: 65,
      temperature: 72,
      category: 'optimal',
      humectantRecommendation: 'balanced',
      frizzRisk: 'low',
      recommendedHumectants: ['glycerin'],
      avoidHumectants: [],
      explanation: 'Optimal dew point',
    },
    source: 'seasonal_estimate' as const,
  })),
}));

vi.mock('./localAnalysisService', () => ({
  analyzeProductLocally: vi.fn(async () => ({
    id: 'legacy',
    date: new Date().toISOString(),
    productType: 'unknown',
    productTypeRu: 'Неизвестно',
    rawComposition: '',
    overallScore: 50,
    algorithmVerdict: 'neutral',
    ingredients: [],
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
    productProfile: undefined,
  })),
  // Роутер добавляет единую шкалу безопасности, если анализатор её не дал:
  // в тестах достаточно детерминированной заглушки с тем же контрактом.
  buildUnifiedSafetyScale: vi.fn(() => ({
    id: 'safety',
    name: 'Безопасность',
    score: 100,
    maxScore: 100,
    inverted: false,
    description: 'Учитывает критичные и спорные ингредиенты',
  })),
}));

vi.mock('../utils/inciParser', async (importOriginal) => {
  // Настоящий модуль подмешан целиком: `pickIngredientDisplay` — правила
  // отображаемого имени (не менять канонический INCI на хим-блоб из реестра),
  // и дублировать их в заглушке значило бы иметь два разных ответа на один
  // вопрос. Стабы ниже остаются ровно теми, что были.
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    normalizeInci: vi.fn((text: string) =>
      text
        .split(',')
        .map((s: string) => s.trim())
        .filter(Boolean),
    ),
    splitInci: vi.fn((text: string) =>
      text
        .split(',')
        .map((s: string) => s.trim())
        .filter(Boolean),
    ),
    stripInciHeader: vi.fn((text: string) => text.trim()),
    extractConcentration: vi.fn((raw: string) => {
      const match = raw.match(/(\d+(?:[.,]\d+)?)\s*%/);
      return match ? `${match[1]}%` : '';
    }),
    parseDeclaredConcentration: vi.fn((declared: string) => {
      if (!declared) return null;
      const value = Number.parseFloat(declared.replace('%', '').replace(',', '.'));
      return Number.isFinite(value) ? value : null;
    }),
  };
});

vi.mock('./cosingLoader', () => ({
  isCosingLoaded: vi.fn(() => true),
  loadCosingData: vi.fn(async () => {}),
}));

vi.mock('./concentrationService', async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
  };
});

vi.mock('./phService', () => ({
  checkPHConflicts: vi.fn(() => []),
}));

vi.mock('./productArchetypeService', () => ({
  determineProductArchetype: vi.fn(() => 'basic'),
}));

vi.mock('./hair', () => ({
  buildHairPhase5Extras: vi.fn(() => ({
    extraWarnings: [],
    proteinMoisture: { balance: 'balanced', score: 50, recommendation: '' },
    proteinMoistureExplanation: '',
    schedule: null,
    humectantAnalysis: { weatherContext: null, humectantsFound: [] },
  })),
  analyzeDewPoint: vi.fn(() => ({
    currentDewPoint: 50,
    humidity: 50,
    temperature: 70,
    category: 'optimal',
    humectantRecommendation: 'excellent',
    frizzRisk: 'low',
    recommendedHumectants: [],
    avoidHumectants: [],
    explanation: '',
  })),
  isHairProductType: vi.fn((type: string) =>
    [
      'shampoo',
      'conditioner',
      'hair_mask',
      'hair_oil',
      'hair_serum',
      'leave_in',
      'scalp_care',
      'hair_spf',
      'styling',
      'scalp_scrub',
    ].includes(type),
  ),
}));

function makeType(id: string, title: string = 'Test'): Subcategory {
  return { id, title, description: 'Test', icon: 'test', type: 'face' };
}

function makeDbEntry(name: string, overrides: Record<string, unknown> = {}) {
  return {
    name,
    aliases: [],
    category: 'active',
    rating: 'good',
    pregnancySafe: true,
    comedogenic: 0,
    functions: [],
    conflicts: [],
    synergies: [],
    skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
    uvFilterGeneration: null,
    minEffectivePct: null,
    maxSafePct: null,
    typicalConcentration: '',
    fungalAcneSafe: true,
    endocrineDisruptor: false,
    carcinogenFlag: false,
    allergenFlag: false,
    description: '',
    notes: '',
    source: 'mock',
    tier: 1,
    verified: true,
    ...overrides,
  } as any;
}

// ─── Face Product Routing ───

describe('ProductAnalyzerRouter — Face Products', () => {
  const baseComposition = 'Water, Glycerin, Niacinamide';

  it('routes serum to SerumAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: baseComposition,
      productType: makeType('serum', 'Сыворотка'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('serum');
    expect(result.overallScore).toBeGreaterThanOrEqual(0);
    expect(result.overallScore).toBeLessThanOrEqual(100);
  });

  it('routes retinol to RetinolAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: baseComposition,
      productType: makeType('retinol', 'Ретинол'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('retinol');
  });

  it('routes exfoliant to ExfoliantAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: baseComposition,
      productType: makeType('exfoliant', 'Эксфолиант'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('exfoliant');
  });

  it('routes spf to SPFAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Zinc Oxide, Glycerin',
      productType: makeType('spf', 'SPF'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('spf');
  });

  it('routes cleanser to CleanserAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Sodium Laureth Sulfate, Glycerin',
      productType: makeType('cleanser', 'Очищающее'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('cleanser');
  });

  it('routes eye_cream to EyeCreamAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: baseComposition,
      productType: makeType('eye_cream', 'Крем для глаз'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('eye_cream');
  });

  it('routes toner to TonerAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Glycolic Acid, Witch Hazel',
      productType: makeType('toner', 'Тоник'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('toner');
  });

  it('routes face_oil to FaceOilAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Squalane, Rosehip Oil',
      productType: makeType('face_oil', 'Масло для лица'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('face_oil');
  });

  it('routes spot_treatment to SpotTreatmentAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Benzoyl Peroxide',
      productType: makeType('spot_treatment', 'Точечное средство'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('spot_treatment');
  });

  it('routes mask to MaskAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Kaolin, Glycerin',
      productType: makeType('mask', 'Маска'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('mask');
  });

  it('routes cream to CreamAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: baseComposition,
      productType: makeType('cream', 'Крем'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('cream');
  });

  it('routes essence to EssenceAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: baseComposition,
      productType: makeType('essence', 'Эссенция'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('essence');
  });

  it('routes ampoule to EssenceAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: baseComposition,
      productType: makeType('ampoule', 'Ампула'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('ampoule');
  });

  it('routes face-wash to CleanserAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Cocamidopropyl Betaine',
      productType: makeType('face-wash', 'Умывание'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('face-wash');
  });

  it('routes moisturizer to CreamAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: baseComposition,
      productType: makeType('moisturizer', 'Увлажнение'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('moisturizer');
  });
});

// ─── Hair Product Routing ───

describe('ProductAnalyzerRouter — Hair Products', () => {
  const baseComposition = 'Water, Cetearyl Alcohol, Behentrimonium Chloride';

  it('routes shampoo to ShampooAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Sodium Laureth Sulfate, Cocamidopropyl Betaine',
      productType: makeType('shampoo', 'Шампунь'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('shampoo');
  });

  it('routes conditioner to ConditionerAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: baseComposition,
      productType: makeType('conditioner', 'Кондиционер'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('conditioner');
  });

  it('attaches Phase 5 hair extras for conditioner — по формуле, не по профилю', async () => {
    // Для этого теста подменяем mock волосных extras
    const { buildHairPhase5Extras } = await import('./hair');
    (buildHairPhase5Extras as any).mockReturnValueOnce({
      extraWarnings: [],
      proteinMoisture: { balance: 'protein-heavy', score: 40, recommendation: 'Add moisture' },
      proteinMoistureExplanation: 'Protein-heavy formula needs a moisture counterweight',
      schedule: 'Протеин 1-2 раза в неделю',
      humectantAnalysis: { weatherContext: null, humectantsFound: ['Glycerin'] },
    });
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Glycerin, Hydrolyzed Keratin, Behentrimonium Chloride',
      productType: makeType('conditioner', 'Кондиционер'),
      profile: {
        ...defaultProfile,
        hairType: 'curly',
      },
    });
    expect(result.proteinMoistureAnalysis).toBeDefined();
    expect(result.weatherContext).toBeDefined();
    // Совместимость с типами волос — свойство состава (-1..+1 на тип).
    expect(result.hairTypeFit).toBeDefined();
    // Профильного «ваш завиток» в результате больше не существует.
    expect(JSON.stringify(result)).not.toMatch(/userCurlType/);
  });

  it('routes hair_mask to HairMaskAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: baseComposition,
      productType: makeType('hair_mask', 'Маска для волос'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('hair_mask');
  });

  it('routes hair_oil to HairOilAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Argan Oil, Jojoba Oil',
      productType: makeType('hair_oil', 'Масло для волос'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('hair_oil');
  });

  it('routes hair_serum to HairSerumAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Niacinamide, Caffeine',
      productType: makeType('hair_serum', 'Сыворотка для волос'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('hair_serum');
  });

  it('routes leave_in to LeaveInAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Glycerin, Panthenol',
      productType: makeType('leave_in', 'Leave-in'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('leave_in');
  });

  it('routes scalp_care to ScalpCareAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Salicylic Acid, Tea Tree Oil',
      productType: makeType('scalp_care', 'Уход за кожей головы'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('scalp_care');
  });

  it('routes hair_spf to HairSPFAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Benzophenone-4, Quaternium-22',
      productType: makeType('hair_spf', 'SPF для волос'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('hair_spf');
  });

  it('routes styling to StylingAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, VP/VA Copolymer, Glycerin',
      productType: makeType('styling', 'Стайлинг'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('styling');
  });

  it('routes scalp_scrub to ScalpScrubAnalyzer', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Apricot Seed Powder, Salicylic Acid',
      productType: makeType('scalp_scrub', 'Скраб для кожи головы'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.productType).toBe('scalp_scrub');
  });
});

// ─── Fallback and Edge Cases ───

describe('ProductAnalyzerRouter — Edge Cases', () => {
  it('falls back to legacy analyzeProductLocally for unknown types', async () => {
    const { analyzeProductLocally } = await import('./localAnalysisService');
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Glycerin',
      productType: makeType('unknown_type_xyz', 'Неизвестный'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(analyzeProductLocally).toHaveBeenCalled();
  });

  it('forwards profileContext parity into fallback analyzeProductLocally branch', async () => {
    const { analyzeProductLocally } = await import('./localAnalysisService');
    (analyzeProductLocally as any).mockClear();

    await analyzeProductWithRouter({
      rawComposition: 'Water, Glycerin, Fragrance',
      productType: makeType('unknown_type_xyz', 'Неизвестный'),
      profile: defaultProfile,
      profileContext: {
        pregnancy: true,
        sensitivity: 'high',
        allergies: ['fragrance'],
      },
    });

    expect(analyzeProductLocally).toHaveBeenCalledWith(
      'Water, Glycerin, Fragrance',
      'unknown_type_xyz',
      'Неизвестный',
      expect.objectContaining({
        pregnancy: true,
        sensitivity: 'high',
        allergies: ['fragrance'],
      }),
      undefined,
      expect.objectContaining({
        pregnancy: true,
        sensitivity: 'high',
        allergies: ['fragrance'],
      }),
    );
  });

  it('handles empty composition', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: '',
      productType: makeType('serum', 'Сыворотка'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.overallScore).toBeGreaterThanOrEqual(0);
  });

  it('handles composition with special characters', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water (Aqua), Glycerin, Niacinamide 5%, Retinol (trace)',
      productType: makeType('serum', 'Сыворотка'),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
  });

  it('keeps only explicitly declared concentrations in concentrationAnalysis.detected', async () => {
    const { resolveIngredientsByNames } = await import('./ingredientDbService');
    (resolveIngredientsByNames as any).mockResolvedValueOnce(
      new Map([
        ['water', makeDbEntry('Water', { category: 'other' })],
        [
          'niacinamide',
          makeDbEntry('Niacinamide', { minEffectivePct: 2, typicalConcentration: '2-5%' }),
        ],
        [
          'glycerin',
          makeDbEntry('Glycerin', { category: 'humectant', typicalConcentration: '3-10%' }),
        ],
      ]),
    );

    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Niacinamide 10%, Glycerin',
      productType: makeType('serum', 'Сыворотка'),
      profile: defaultProfile,
    });

    expect(result.concentrationAnalysis?.detected).toHaveLength(1);
    expect(result.concentrationAnalysis?.detected[0].ingredient).toBe('Niacinamide');
    expect(result.concentrationAnalysis?.detected[0].rawValue).toBe('10%');
  });

  it('does not fabricate detected concentrations from DB typical ranges', async () => {
    const { resolveIngredientsByNames } = await import('./ingredientDbService');
    (resolveIngredientsByNames as any).mockResolvedValueOnce(
      new Map([
        ['water', makeDbEntry('Water', { category: 'other', typicalConcentration: '60-80%' })],
        [
          'niacinamide',
          makeDbEntry('Niacinamide', { minEffectivePct: 2, typicalConcentration: '2-5%' }),
        ],
        [
          'glycerin',
          makeDbEntry('Glycerin', { category: 'humectant', typicalConcentration: '3-10%' }),
        ],
      ]),
    );

    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Niacinamide, Glycerin',
      productType: makeType('serum', 'Сыворотка'),
      profile: defaultProfile,
    });

    expect(result.concentrationAnalysis?.detected).toEqual([]);
  });

  it('enriches main conclusion with active coverage and formula architecture context', async () => {
    (resolveIngredientsByNames as any).mockResolvedValueOnce(
      new Map([
        ['water', makeDbEntry('Water', { category: 'other' })],
        [
          'niacinamide',
          makeDbEntry('Niacinamide', {
            category: 'active',
            functions: ['brightening', 'barrier_repair', 'sebum_control'],
            minEffectivePct: 2,
          }),
        ],
        [
          'zinc pca',
          makeDbEntry('Zinc PCA', {
            category: 'active',
            functions: ['anti_acne', 'sebum_control'],
            minEffectivePct: 0.3,
            synergies: ['Niacinamide'],
          }),
        ],
        [
          'glycerin',
          makeDbEntry('Glycerin', {
            category: 'humectant',
            functions: ['hydration'],
          }),
        ],
        [
          'propanediol',
          makeDbEntry('Propanediol', {
            category: 'other',
            functions: ['penetration_enhancer'],
          }),
        ],
      ]),
    );

    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Niacinamide 5%, Zinc PCA, Glycerin, Propanediol',
      productType: makeType('serum', 'Сыворотка'),
      profile: defaultProfile,
      // PRO-нарратив доступен только при наличии профильного контекста:
      // без него обещано идентичное pre-change поведение.
      profileContext: {},
    });

    expect(result.structuredReport?.conclusion).toMatch(
      /Покрытие активов оценивается|Сильная сторона формулы/i,
    );
  });

  it('merges evidence-core suitability into productProfile bestFor and avoidIf', async () => {
    (resolveIngredientsByNames as any).mockResolvedValueOnce(
      new Map([
        ['water', makeDbEntry('Water', { category: 'other' })],
        [
          'niacinamide',
          makeDbEntry('Niacinamide', {
            category: 'active',
            functions: ['brightening', 'barrier_repair', 'sebum_control'],
            minEffectivePct: 2,
          }),
        ],
        [
          'panthenol',
          makeDbEntry('Panthenol', {
            category: 'active',
            functions: ['hydration', 'soothing', 'barrier_repair'],
            minEffectivePct: 0.5,
          }),
        ],
        [
          'alcohol denat.',
          makeDbEntry('Alcohol Denat.', {
            category: 'other',
            rating: 'warning',
          }),
        ],
      ]),
    );

    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Niacinamide 5%, Panthenol 2%, Alcohol Denat.',
      productType: makeType('serum', 'Сыворотка'),
      profile: defaultProfile,
      // evidence-core suitability merge — только при наличии profileContext.
      profileContext: {},
    });

    expect(result.productProfile?.bestFor.join(' ')).toMatch(/пост-акне|барьер|чувств/i);
    expect(result.productProfile?.avoidIf.join(' ')).toMatch(
      /чувствительная кожа без адаптации|поврежденный барьер|максимально выраженной отдачи/i,
    );
  });

  it('builds UV coverage from COSING uv_filter entries, not only legacy SPF lists', async () => {
    const { resolveIngredientsByNames } = await import('./ingredientDbService');
    (resolveIngredientsByNames as any).mockResolvedValueOnce(
      new Map([
        ['water', makeDbEntry('Water', { category: 'other' })],
        [
          'diethylamino hydroxybenzoyl hexyl benzoate',
          makeDbEntry('Diethylamino Hydroxybenzoyl Hexyl Benzoate', {
            category: 'uv_filter',
            uvFilterGeneration: 3,
            aliases: ['Uvinul A Plus'],
          }),
        ],
        [
          'diethylhexyl butamido triazone',
          makeDbEntry('Diethylhexyl Butamido Triazone', {
            category: 'uv_filter',
            uvFilterGeneration: 3,
            aliases: ['Iscotrizinol'],
          }),
        ],
      ]),
    );

    const result = await analyzeProductWithRouter({
      rawComposition:
        'Water, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Diethylhexyl Butamido Triazone',
      productType: makeType('spf', 'SPF'),
      profile: defaultProfile,
    });

    expect(result.uvProtection?.hasUVFilters).toBe(true);
    expect(result.uvProtection?.coverage).toBe('broad_spectrum');
  });
});

// ─── Profile Context (pregnancy / strictMode / allergies) ───

describe('ProductAnalyzerRouter — Profile Context', () => {
  it('flags retinol serum as pregnancy-unsafe without moving the score', async () => {
    const input = {
      rawComposition: 'Water, Retinol, Glycerin',
      productType: makeType('retinol', 'Ретинол'),
      profile: defaultProfile,
    };

    const withoutContext = await analyzeProductWithRouter(input);
    const withPregnancy = await analyzeProductWithRouter({
      ...input,
      profileContext: { pregnancy: true },
    });

    // Ф3а: классификация беременности выполняется ВСЕГДА, поэтому статус известен
    // и без флага — а включённый флаг добавляет только предупреждение.
    expect(withoutContext.pregnancySafety).toBe('unsafe');
    expect(withPregnancy.pregnancySafety).toBe('unsafe');
    expect(withPregnancy.pregnancyUnsafeIngredients).toContain('Retinol');
    expect(withPregnancy.warnings.join(' ')).toMatch(/Беременность/i);
    // Объективность разбора: анкета не меняет число.
    expect(withPregnancy.overallScore).toBe(withoutContext.overallScore);
  });

  it('marks salicylic acid cream as pregnancy-unknown for product types without own pregnancy logic', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Salicylic Acid, Glycerin',
      productType: makeType('cream', 'Крем'),
      profile: defaultProfile,
      profileContext: { pregnancy: true },
    });

    expect(result.pregnancySafety).toBe('unknown');
    expect(result.pregnancyUnknownIngredients).toContain('Salicylic Acid');
    expect(result.warnings.join(' ')).toMatch(/Беременность/i);
  });

  it('does not double-penalize when the specialized analyzer already handles pregnancy', async () => {
    // ExfoliantAnalyzer сам добавляет флаг bha_pregnancy — центральный
    // штраф/флаг роутера не должен задваиваться.
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Salicylic Acid, Glycerin',
      productType: makeType('exfoliant', 'Эксфолиант'),
      profile: { ...defaultProfile, pregnancy: true },
      profileContext: { pregnancy: true },
    });

    expect(result.pregnancySafety).toBe('unknown');
    const pregnancyWarnings = result.warnings.filter((w) => /беремен/i.test(w));
    expect(pregnancyWarnings.length).toBe(1);
  });

  it('strictMode never changes the score — it is a Match/routine setting, not a grading one', async () => {
    const input = {
      rawComposition: 'Water, Retinol, Glycerin',
      productType: makeType('retinol', 'Ретинол'),
      profile: defaultProfile,
    };

    const normal = await analyzeProductWithRouter({
      ...input,
      profileContext: { pregnancy: true },
    });
    const strict = await analyzeProductWithRouter({
      ...input,
      profileContext: { pregnancy: true, strictMode: true },
    });

    expect(strict.pregnancySafety).toBe('unsafe');
    expect(strict.overallScore).toBe(normal.overallScore);
  });

  it('strictMode и аллергии не двигают балл, а pregnancy/sensitivity применяют R3-пороги при конфликте', async () => {
    const input = {
      rawComposition: 'Water, Retinol, Glycerin, Fragrance, Alcohol Denat.',
      productType: makeType('serum', 'Сыворотка'),
      profile: defaultProfile,
    };

    const bare = await analyzeProductWithRouter({ ...input, profileContext: {} });
    const neutralWithFlags = await analyzeProductWithRouter({
      ...input,
      profileContext: {
        strictMode: true,
        allergies: ['fragrance'],
      },
    });
    expect(neutralWithFlags.overallScore).toBe(bare.overallScore);
    expect(JSON.stringify(neutralWithFlags.scoreParts)).toBe(JSON.stringify(bare.scoreParts));
    expect(JSON.stringify(neutralWithFlags.scales)).toBe(JSON.stringify(bare.scales));

    const full = await analyzeProductWithRouter({
      ...input,
      profileContext: {
        pregnancy: true,
        strictMode: true,
        allergies: ['fragrance'],
        sensitivity: 'high',
      },
    });

    // R3: при active hazard профиле (pregnancy + high sensitivity) балл снижается/капируется
    expect(full.overallScore).toBeLessThanOrEqual(bare.overallScore);
    expect(full.overallScore).toBeLessThanOrEqual(4);
    expect(JSON.stringify(full.scales.filter((s) => s.id !== 'overall'))).toBe(
      JSON.stringify(bare.scales.filter((s) => s.id !== 'overall')),
    );
    // Классификация состава остаётся формульной
    expect(full.productProfile?.archetype).toBe(bare.productProfile?.archetype);
    expect(JSON.stringify(full.productProfile?.bestFor)).toBe(
      JSON.stringify(bare.productProfile?.bestFor),
    );
    expect(JSON.stringify(full.productProfile?.avoidIf)).toBe(
      JSON.stringify(bare.productProfile?.avoidIf),
    );
    // …а safety-предупреждения при этом остаются.
    expect(full.warnings.join(' ')).toMatch(/Беременность/i);
    expect(full.warnings.join(' ')).toMatch(/аллерген/i);
    expect(JSON.stringify(full.productProfile?.flags ?? '')).toMatch(/PREGNANCY/i);
  });

  it('adds warnings for allergens declared in the profile', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Niacinamide, Fragrance',
      productType: makeType('serum', 'Сыворотка'),
      profile: defaultProfile,
      profileContext: { allergies: ['fragrance'] },
    });

    expect(result.warnings.join(' ')).toMatch(/аллерген.*Fragrance/i);
  });

  it('produces identical output without context and with an empty context', async () => {
    const input = {
      rawComposition: 'Water, Niacinamide, Glycerin',
      productType: makeType('serum', 'Сыворотка'),
      profile: defaultProfile,
    };

    const withoutContext = await analyzeProductWithRouter(input);
    const withEmptyContext = await analyzeProductWithRouter({ ...input, profileContext: {} });

    expect(withEmptyContext.overallScore).toBe(withoutContext.overallScore);
    expect(withEmptyContext.warnings).toEqual(withoutContext.warnings);
    expect(withEmptyContext.algorithmVerdict).toBe(withoutContext.algorithmVerdict);
    // Ф3а: без флага беременности классификация тоже выполняется (флаг её не создаёт).
    expect(withEmptyContext.pregnancySafety).toBe('unknown');
    expect(withEmptyContext.pregnancySafety).toBe(withoutContext.pregnancySafety);
  });

  it('typicalConcentration никогда не выдается за дозу из состава', async () => {
    const dbFixture = () =>
      new Map([
        ['water', makeDbEntry('Water', { category: 'other', typicalConcentration: '60-80%' })],
        ['niacinamide', makeDbEntry('Niacinamide', { typicalConcentration: '2-5%' })],
      ]);
    const input = {
      rawComposition: 'Water, Niacinamide',
      productType: makeType('serum', 'Сыворотка'),
      profile: defaultProfile,
    };

    (resolveIngredientsByNames as any).mockResolvedValueOnce(dbFixture());
    const withoutContext = await analyzeProductWithRouter(input);
    expect(withoutContext.ingredients.find((i) => i.name === 'Niacinamide')?.concentration).toBe(
      '',
    );

    (resolveIngredientsByNames as any).mockResolvedValueOnce(dbFixture());
    const withContext = await analyzeProductWithRouter({ ...input, profileContext: {} });
    expect(withContext.ingredients.find((i) => i.name === 'Niacinamide')?.concentration).toBe('');
  });

  it('использует один и тот же калиброванный путь без optional profileContext', async () => {
    const input = {
      rawComposition: 'Water, Unknown Extract, Another Mystery',
      productType: makeType('serum', 'Сыворотка'),
      profile: defaultProfile,
    };

    const withoutContext = await analyzeProductWithRouter(input);
    const withContext = await analyzeProductWithRouter({ ...input, profileContext: {} });

    expect(withoutContext.overallScore).toBe(withContext.overallScore);
  });
});
