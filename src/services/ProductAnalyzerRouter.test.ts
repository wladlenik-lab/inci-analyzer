/**
 * ProductAnalyzerRouter Tests
 *
 * Tests routing of all 22+ product types to correct analyzers.
 */

import { describe, it, expect, vi } from 'vitest';
import { analyzeProductWithRouter } from './ProductAnalyzerRouter';
import type { UserProfile, Subcategory } from '../types';

const defaultProfile: UserProfile = {
  firstName: '', lastName: '', age: undefined, gender: '',
  skinType: 'normal', sensitivity: 'low', concerns: [], allergies: [],
  pregnancy: false, strictMode: false,
  hairType: undefined, hairThickness: undefined, hairDensity: undefined,
  scalpType: undefined, hairPorosity: undefined, colorTreated: undefined,
  hairConcerns: [],
  showUnknownIngredients: true, concentrationUnit: 'percent',
  showConflicts: true, language: 'ru', theme: 'system',
  notificationsEnabled: true, haptics: true,
  appLockEnabled: false, appLockPinHash: '',
};

vi.mock('./ingredientDbService', () => ({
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
    id: 'legacy', date: new Date().toISOString(), productType: 'unknown',
    productTypeRu: 'Неизвестно', rawComposition: '', overallScore: 50,
    algorithmVerdict: 'neutral', ingredients: [], scales: [], comedogenic: [],
    warnings: [], conflicts: [], synergies: [], hasMarketingDoses: false,
    marketingIngredients: [], marketingDoseCount: 0,
    structuredReport: { flash_verdict: '', findings: [], skin_match: [], conclusion: '' },
    scoreBreakdown: [], nextSteps: [], productProfile: undefined,
  })),
}));

vi.mock('../utils/inciParser', () => ({
  normalizeInci: vi.fn((text: string) => text.split(',').map((s: string) => s.trim()).filter(Boolean)),
  extractConcentration: vi.fn(() => ''),
}));

vi.mock('./cosingLoader', () => ({
  isCosingLoaded: vi.fn(() => true),
  loadCosingData: vi.fn(async () => {}),
}));

vi.mock('./concentrationService', () => ({
  estimateConcentrationByPosition: vi.fn(() => []),
}));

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
    curlCompatibility: null,
    humectantAnalysis: { weatherContext: null, humectantsFound: [] },
  })),
  isHairProductType: vi.fn((type: string) => ['shampoo','conditioner','hair_mask','hair_oil','hair_serum','leave_in','scalp_care','hair_spf','styling','scalp_scrub'].includes(type)),
}));

function makeType(id: string, title: string = 'Test'): Subcategory {
  return { id, title, description: 'Test', icon: 'test', type: 'face' };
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

  it('attaches Phase 5 hair extras for conditioner with curly profile', async () => {
    // For this test, override the hair mock to return curl data
    const { buildHairPhase5Extras } = await import('./hair');
    (buildHairPhase5Extras as any).mockReturnValueOnce({
      extraWarnings: [],
      proteinMoisture: { balance: 'protein-heavy', score: 40, recommendation: 'Add moisture' },
      proteinMoistureExplanation: 'High porosity hair needs protein balance',
      schedule: null,
      curlCompatibility: {
        userCurlType: '3c',
        compatibleTypes: ['3a', '3b', '3c', '4a'],
        score: 85,
        warnings: [],
        recommendations: ['Use lightweight oils'],
      },
      humectantAnalysis: { weatherContext: null, humectantsFound: ['Glycerin'] },
    });
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, Glycerin, Hydrolyzed Keratin, Behentrimonium Chloride',
      productType: makeType('conditioner', 'Кондиционер'),
      profile: {
        ...defaultProfile,
        hairType: 'curly',
        hairPorosity: 'high',
      },
    });
    expect(result.proteinMoistureAnalysis).toBeDefined();
    expect(result.weatherContext).toBeDefined();
    expect(result.curlCompatibility?.userCurlType).toBe('3c');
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
});
