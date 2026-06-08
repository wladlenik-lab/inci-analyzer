/**
 * Dew Point & Weather Service Tests — Phase 5
 *
 * Tests for:
 * - calculateDewPoint (Magnus formula)
 * - analyzeDewPoint (categorization)
 * - checkProductWeatherCompatibility
 * - getSeasonalDewPointEstimate
 * - Weather data integration with analyzers
 */

import { describe, it, expect } from 'vitest';
import {
  calculateDewPoint,
  analyzeDewPoint,
  checkProductWeatherCompatibility,
  getSeasonalDewPointEstimate,
} from './dewPointService';
import {
  buildHairPhase5Extras,
  resolveCurlType,
  isHairProductType,
} from './curlAnalysisService';
import type { UserProfile } from '../../types';
import { analyzeConditioner, ConditionerAnalysisInput } from '../analyzers/ConditionerAnalyzer';
import { analyzeLeaveIn, LeaveInAnalysisInput } from '../analyzers/LeaveInAnalyzer';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';

// ─── Helpers ───

function buildIngredients(names: string[]) {
  return names.map((name, idx) => ({
    name,
    russianName: name,
    rating: 'unknown' as const,
    functions: [] as string[],
    concentration: '',
    isMarketing: false,
    position: idx,
  }));
}

function buildDbMap(names: string[]): Map<string, IngredientDBEntry> {
  const map = new Map<string, IngredientDBEntry>();
  for (const name of names) {
    const key = name.toLowerCase().trim();
    map.set(key, {
      name,
      description: key,
      aliases: [],
      category: 'emollient' as const,
      rating: 'unknown',
      pregnancySafe: null,
      comedogenic: null,
      functions: [],
      conflicts: [],
      synergies: [],
      skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
      uvFilterGeneration: null,
      minEffectivePct: null,
      maxSafePct: null,
      typicalConcentration: '',
      fungalAcneSafe: null,
      endocrineDisruptor: null,
      carcinogenFlag: null,
      allergenFlag: null,
      notes: '',
      source: 'supabase',
      tier: 'standard',
      verified: false,
    } as unknown as IngredientDBEntry);
  }
  return map;
}

// ─── calculateDewPoint ───

describe('calculateDewPoint', () => {
  it('calculates dew point for typical summer conditions', () => {
    // 75°F, 60% humidity → dew point around 60°F
    const dp = calculateDewPoint(75, 60);
    expect(dp).toBeGreaterThan(50);
    expect(dp).toBeLessThan(70);
  });

  it('calculates dew point for dry winter conditions', () => {
    // 35°F, 30% humidity → dew point around 10°F
    const dp = calculateDewPoint(35, 30);
    expect(dp).toBeLessThan(30);
  });

  it('calculates dew point for humid tropical conditions', () => {
    // 85°F, 90% humidity → dew point around 80°F
    const dp = calculateDewPoint(85, 90);
    expect(dp).toBeGreaterThan(70);
  });

  it('returns NaN for 0% humidity edge case (Magnus formula limit)', () => {
    const dp = calculateDewPoint(70, 0);
    expect(typeof dp).toBe('number');
    // log(0) = -Infinity, so dew point is NaN — acceptable edge case
    expect(Number.isNaN(dp)).toBe(true);
  });

  it('returns reasonable value for 100% humidity', () => {
    const dp = calculateDewPoint(70, 100);
    // At 100% humidity, dew point ≈ temperature
    expect(dp).toBeCloseTo(70, 0);
  });
});

// ─── analyzeDewPoint ───

describe('analyzeDewPoint', () => {
  it('categorizes very dry conditions (< 35°F dew point)', () => {
    const result = analyzeDewPoint(30, 50, 'Test');
    expect(result.category).toBe('very_dry');
    expect(result.humectantRecommendation).toBe('avoid');
    expect(result.frizzRisk).toBe('low');
  });

  it('categorizes optimal conditions (35-50°F dew point)', () => {
    const result = analyzeDewPoint(55, 70, 'Test');
    expect(result.category).toBe('optimal');
    expect(result.humectantRecommendation).toBe('excellent');
    expect(result.frizzRisk).toBe('low');
  });

  it('categorizes high humidity conditions (50-60°F dew point)', () => {
    const result = analyzeDewPoint(70, 65, 'Test');
    expect(result.category).toBe('high_humidity');
    expect(result.humectantRecommendation).toBe('caution');
    expect(result.frizzRisk).toBe('medium');
  });

  it('categorizes very humid conditions (> 60°F dew point)', () => {
    const result = analyzeDewPoint(85, 85, 'Test');
    expect(result.category).toBe('very_humid');
    expect(result.humectantRecommendation).toBe('avoid');
    expect(result.frizzRisk).toBe('very_high');
  });

  it('returns recommended and avoid humectant lists', () => {
    const result = analyzeDewPoint(50, 50, 'Test');
    expect(result.recommendedHumectants.length).toBeGreaterThan(0);
    expect(result.avoidHumectants.length).toBeGreaterThanOrEqual(0);
    expect(result.explanation.length).toBeGreaterThan(0);
  });
});

// ─── checkProductWeatherCompatibility ───

describe('checkProductWeatherCompatibility', () => {
  it('warns about glycerin in very humid weather', () => {
    const result = checkProductWeatherCompatibility(
      ['glycerin', 'panthenol', 'sorbitol'],
      85, 85
    );
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.recommendations.length).toBeGreaterThan(0);
  });

  it('approves glycerin in optimal weather', () => {
    const result = checkProductWeatherCompatibility(
      ['glycerin', 'honey'],
      55, 70
    );
    expect(result.warnings.length).toBe(0);
    expect(result.isCompatible).toBe(true);
  });

  it('handles empty humectant list', () => {
    const result = checkProductWeatherCompatibility([], 75, 60);
    expect(result.warnings.length).toBe(0);
    expect(result.recommendations.length).toBeGreaterThan(0);
  });

  it('handles unknown humectants gracefully', () => {
    const result = checkProductWeatherCompatibility(
      ['mystery ingredient', 'unknown humectant'],
      75, 60
    );
    expect(typeof result.warnings.length).toBe('number');
  });
});

// ─── getSeasonalDewPointEstimate ───

describe('getSeasonalDewPointEstimate', () => {
  it('returns winter estimate for December', () => {
    const result = getSeasonalDewPointEstimate('Any', 11); // December = 11
    expect(result.dewPoint).toBeDefined();
    expect(result.humidity).toBeDefined();
    expect(result.reliability).toBeDefined();
  });

  it('returns summer estimate for July', () => {
    const result = getSeasonalDewPointEstimate('Any', 6); // July = 6
    expect(result.dewPoint).toBeDefined();
    expect(result.humidity).toBeDefined();
  });
});

// ─── Analyzer Integration ───

describe('Dew Point Integration with Analyzers', () => {
  const defaultProfile = {
    firstName: '', lastName: '', age: undefined, gender: '',
    skinType: 'normal' as const, sensitivity: 'low' as const, concerns: [] as string[], allergies: [] as string[],
    pregnancy: false, strictMode: false,
    hairType: undefined, hairThickness: undefined, hairDensity: undefined,
    scalpType: undefined, hairPorosity: undefined, colorTreated: undefined,
    hairConcerns: [] as string[],
    showUnknownIngredients: true, concentrationUnit: 'percent' as const,
    showConflicts: true, language: 'ru' as const, theme: 'system' as const,
    notificationsEnabled: true, haptics: true,
    appLockEnabled: false, appLockPinHash: '',
  } as UserProfile;

  it('ConditionerAnalyzer accepts weatherData', () => {
    const ingredients = buildIngredients(['Water', 'Glycerin', 'Behentrimonium Chloride']);
    const result = analyzeConditioner({
      ingredients,
      dbMap: buildDbMap(['Water', 'Glycerin', 'Behentrimonium Chloride']),
      profile: defaultProfile,
      weatherData: {
        tempF: 75,
        tempC: 24,
        humidity: 85,
        dewPoint: 70,
        dewPointAnalysis: analyzeDewPoint(75, 85),
        location: 'Test',
        source: 'api',
      },
    });
    expect(result).toBeDefined();
    expect(result.verdict.category).toBeDefined();
    expect(result.overallScore).toBeGreaterThanOrEqual(0);
    expect(result.overallScore).toBeLessThanOrEqual(100);
  });

  it('LeaveInAnalyzer accepts weatherData', () => {
    const ingredients = buildIngredients(['Water', 'Glycerin', 'Panthenol']);
    const result = analyzeLeaveIn({
      ingredients,
      dbMap: buildDbMap(['Water', 'Glycerin', 'Panthenol']),
      profile: defaultProfile,
      weatherData: {
        tempF: 40,
        tempC: 4,
        humidity: 40,
        dewPoint: 20,
        dewPointAnalysis: analyzeDewPoint(40, 40),
        location: 'Test',
        source: 'api',
      },
    });
    expect(result).toBeDefined();
    expect(result.verdict.category).toBeDefined();
  });
});

describe('Phase 5 — buildHairPhase5Extras', () => {
  const baseProfile: UserProfile = {
    firstName: '',
    lastName: '',
    skinType: 'normal',
    sensitivity: 'low',
    concerns: [],
    pregnancy: false,
    strictMode: false,
    showUnknownIngredients: true,
    concentrationUnit: 'percent',
    showConflicts: true,
    language: 'ru',
    theme: 'system',
    notificationsEnabled: true,
    hairType: 'curly',
    hairPorosity: 'high',
  };

  it('isHairProductType recognizes hair categories', () => {
    expect(isHairProductType('conditioner')).toBe(true);
    expect(isHairProductType('serum')).toBe(false);
  });

  it('resolveCurlType maps curly + high porosity to 3c', () => {
    expect(resolveCurlType(baseProfile)).toBe('3c');
  });

  it('resolveCurlType prefers explicit curlType from profile', () => {
    expect(resolveCurlType({ ...baseProfile, curlType: '3b' })).toBe('3b');
  });

  it('buildHairPhase5Extras returns protein/moisture for keratin formula', () => {
    const names = ['Water', 'Hydrolyzed Keratin', 'Glycerin', 'Panthenol'];
    const ingredients = names.map((name, i) => ({
      name,
      rating: 'good' as const,
      functions: [],
      concentration: '',
      isMarketing: false,
      position: i,
    }));
    const dbMap = new Map();
    const extras = buildHairPhase5Extras({
      ingredients,
      dbMap,
      profile: baseProfile,
    });
    expect(extras.proteinMoisture.proteinIngredients.length).toBeGreaterThan(0);
    expect(extras.curlCompatibility?.userCurlType).toBe('3c');
  });
});
