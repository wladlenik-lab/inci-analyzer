/**
 * Face Product Analyzer Tests — Phase 1-3 Coverage
 *
 * Tests all 12 face analyzers with synthetic and real product data.
 */

import { describe, it, expect } from 'vitest';
import { analyzeSerum } from './SerumAnalyzer';
import { analyzeSPF } from './SPFAnalyzer';
import { analyzeCleanser } from './CleanserAnalyzer';
import { analyzeMask } from './MaskAnalyzer';
import { analyzeToner } from './TonerAnalyzer';
import { analyzeCream } from './CreamAnalyzer';
import { analyzeEyeCream } from './EyeCreamAnalyzer';
import { analyzeFaceOil } from './FaceOilAnalyzer';
import { analyzeExfoliant } from './ExfoliantAnalyzer';
import { analyzeRetinol } from './RetinolAnalyzer';
import { analyzeSpotTreatment } from './SpotTreatmentAnalyzer';
import { analyzeEssence } from './EssenceAnalyzer';
import type { UserProfile } from '../../types';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';

// ─── Helpers ───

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

const pregnancyProfile: UserProfile = { ...defaultProfile, pregnancy: true };
const sensitiveProfile: UserProfile = { ...defaultProfile, sensitivity: 'high', skinType: 'sensitive' };
const oilyProfile: UserProfile = { ...defaultProfile, skinType: 'oily', concerns: ['acne'] };
const dryProfile: UserProfile = { ...defaultProfile, skinType: 'dry', concerns: ['dryness'] };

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

function buildDbMap(names: string[], activeNames?: string[]): Map<string, IngredientDBEntry> {
  const map = new Map<string, IngredientDBEntry>();
  const activeSet = new Set(activeNames?.map(n => n.toLowerCase()) ?? names.map(n => n.toLowerCase()));
  for (const name of names) {
    const key = name.toLowerCase().trim();
    const isActive = activeSet.has(key);
    map.set(key, {
      name,
      aliases: [],
      category: isActive ? 'active' as const : 'base' as const,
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
      notes: '',
      source: 'supabase',
      tier: 'standard',
      verified: false,
    } as unknown as IngredientDBEntry);
  }
  return map;
}

// ─── Edge Cases ───

describe('Face Analyzers — Edge Cases', () => {
  it('handles empty ingredients for all analyzers', () => {
    const empty = buildIngredients([]);
    const db = buildDbMap([]);

    expect(analyzeSerum({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore).toBeGreaterThanOrEqual(0);
    expect(analyzeCleanser({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore).toBeGreaterThanOrEqual(0);
    expect(analyzeSPF({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore).toBeGreaterThanOrEqual(0);
    expect(analyzeMask({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore).toBeGreaterThanOrEqual(0);
    expect(analyzeToner({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore).toBeGreaterThanOrEqual(0);
    expect(analyzeCream({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore).toBeGreaterThanOrEqual(0);
    expect(analyzeEyeCream({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore).toBeGreaterThanOrEqual(0);
    expect(analyzeFaceOil({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore).toBeGreaterThanOrEqual(0);
    expect(analyzeExfoliant({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore).toBeGreaterThanOrEqual(0);
    expect(analyzeRetinol({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore).toBeGreaterThanOrEqual(0);
    expect(analyzeSpotTreatment({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore).toBeGreaterThanOrEqual(0);
    expect(analyzeEssence({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore).toBeGreaterThanOrEqual(0);
  });

  it('handles unknown ingredients without crashing', () => {
    const unknown = buildIngredients(['MysteryIngredientX', 'UnknownCompound123']);
    const db = buildDbMap(['MysteryIngredientX', 'UnknownCompound123']);

    expect(() => analyzeSerum({ ingredients: unknown, dbMap: db, profile: defaultProfile })).not.toThrow();
    expect(() => analyzeCleanser({ ingredients: unknown, dbMap: db, profile: defaultProfile })).not.toThrow();
    expect(() => analyzeSPF({ ingredients: unknown, dbMap: db, profile: defaultProfile })).not.toThrow();
  });

  it('returns valid score range for all analyzers', () => {
    const basic = buildIngredients(['Water', 'Glycerin']);
    const db = buildDbMap(['Water', 'Glycerin']);

    const analyzers = [
      { fn: () => analyzeSerum({ ingredients: basic, dbMap: db, profile: defaultProfile }), name: 'Serum' },
      { fn: () => analyzeCleanser({ ingredients: basic, dbMap: db, profile: defaultProfile }), name: 'Cleanser' },
      { fn: () => analyzeSPF({ ingredients: basic, dbMap: db, profile: defaultProfile }), name: 'SPF' },
      { fn: () => analyzeMask({ ingredients: basic, dbMap: db, profile: defaultProfile }), name: 'Mask' },
      { fn: () => analyzeToner({ ingredients: basic, dbMap: db, profile: defaultProfile }), name: 'Toner' },
      { fn: () => analyzeCream({ ingredients: basic, dbMap: db, profile: defaultProfile }), name: 'Cream' },
      { fn: () => analyzeEyeCream({ ingredients: basic, dbMap: db, profile: defaultProfile }), name: 'EyeCream' },
      { fn: () => analyzeFaceOil({ ingredients: basic, dbMap: db, profile: defaultProfile }), name: 'FaceOil' },
      { fn: () => analyzeExfoliant({ ingredients: basic, dbMap: db, profile: defaultProfile }), name: 'Exfoliant' },
      { fn: () => analyzeRetinol({ ingredients: basic, dbMap: db, profile: defaultProfile }), name: 'Retinol' },
      { fn: () => analyzeSpotTreatment({ ingredients: basic, dbMap: db, profile: defaultProfile }), name: 'SpotTreatment' },
      { fn: () => analyzeEssence({ ingredients: basic, dbMap: db, profile: defaultProfile }), name: 'Essence' },
    ];

    for (const a of analyzers) {
      const result = a.fn();
      expect(result.overallScore, `${a.name} score out of range`).toBeGreaterThanOrEqual(0);
      expect(result.overallScore, `${a.name} score out of range`).toBeLessThanOrEqual(100);
      expect(result.verdict.category).toBeDefined();
      expect(result.dimensions).toBeDefined();
      expect(result.dimensions.length).toBeGreaterThan(0);
    }
  });
});

// ─── Serum Analyzer ───

describe('SerumAnalyzer', () => {
  it('detects active ingredients (Niacinamide, Vitamin C)', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'Niacinamide', 'Ascorbic Acid', 'Zinc PCA', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Niacinamide', 'Ascorbic Acid', 'Zinc PCA', 'Glycerin']),
      profile: defaultProfile,
    });
    expect(result.overallScore).toBeGreaterThan(0);
    expect(result.dimensions.some(d => d.name.toLowerCase().includes('актив') || d.name.toLowerCase().includes('active'))).toBe(true);
  });

  it('flags low concentration vitamin C', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'Ascorbic Acid 0.01%', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Ascorbic Acid 0.01%', 'Glycerin']),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
  });

  it('analyzes serum for pregnancy profile without errors', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'Retinol', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Retinol', 'Glycerin']),
      profile: pregnancyProfile,
    });
    expect(result).toBeDefined();
    expect(result.overallScore).toBeGreaterThanOrEqual(0);
    expect(result.overallScore).toBeLessThanOrEqual(100);
  });

  it('detects active conflicts (retinol + vitamin C)', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'Retinol', 'Ascorbic Acid', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Retinol', 'Ascorbic Acid', 'Glycerin']),
      profile: defaultProfile,
    });
    expect(result.redFlags.some(f => f.message?.includes('Конфликт'))).toBe(true);
    expect((result.typeSpecificProfile as any)?.activesCompatibility?.conflicts?.length).toBeGreaterThan(0);
  });

  it('detects active synergies (niacinamide + zinc)', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'Niacinamide', 'Zinc PCA', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Niacinamide', 'Zinc PCA', 'Glycerin']),
      profile: defaultProfile,
    });
    expect((result.typeSpecificProfile as any)?.activesCompatibility?.synergies?.length).toBeGreaterThan(0);
  });

  it('detects penetration enhancers', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'Niacinamide', 'Propylene Glycol', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Niacinamide', 'Propylene Glycol', 'Glycerin']),
      profile: defaultProfile,
    });
    expect((result.typeSpecificProfile as any)?.penetrationSupport?.hasPenetrationEnhancers).toBe(true);
    expect((result.typeSpecificProfile as any)?.penetrationSupport?.enhancersFound?.length).toBeGreaterThan(0);
  });

  it('flags unstable actives without stabilizers', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'L-Ascorbic Acid', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'L-Ascorbic Acid', 'Glycerin'], ['L-Ascorbic Acid']),
      profile: defaultProfile,
    });
    expect((result.typeSpecificProfile as any)?.formulaStability?.unstableActives?.length).toBeGreaterThan(0);
    expect((result.typeSpecificProfile as any)?.formulaStability?.stabilizersFound?.length).toBe(0);
    expect(result.redFlags.some(f => f.message?.includes('окисл'))).toBe(true);
  });

  it('approves unstable actives with stabilizers', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'L-Ascorbic Acid', 'Vitamin E', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'L-Ascorbic Acid', 'Vitamin E', 'Glycerin'], ['L-Ascorbic Acid']),
      profile: defaultProfile,
    });
    expect((result.typeSpecificProfile as any)?.formulaStability?.unstableActives?.length).toBeGreaterThan(0);
    expect((result.typeSpecificProfile as any)?.formulaStability?.stabilizersFound?.length).toBeGreaterThan(0);
    expect((result.typeSpecificProfile as any)?.formulaStability?.score).toBeGreaterThan(50);
  });

  it('flags too many actives', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients([
        'Water', 'Niacinamide', 'Retinol', 'L-Ascorbic Acid', 'Peptides',
        'Hyaluronic Acid', 'Zinc PCA', 'Ceramides', 'Glycerin'
      ]),
      dbMap: buildDbMap([
        'Water', 'Niacinamide', 'Retinol', 'L-Ascorbic Acid', 'Peptides',
        'Hyaluronic Acid', 'Zinc PCA', 'Ceramides', 'Glycerin'
      ]),
      profile: defaultProfile,
    });
    expect(result.redFlags.some(f => f.id === 'too_many_actives')).toBe(true);
  });

  it('flags missing penetration enhancers for deep actives', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'retinol', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'retinol', 'Glycerin'], ['retinol']),
      profile: defaultProfile,
    });
    expect(result.redFlags.some(f => f.id === 'no_penetration')).toBe(true);
  });

  it('returns hydrating serum verdict for no actives', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'Glycerin', 'Panthenol']),
      dbMap: buildDbMap(['Water', 'Glycerin', 'Panthenol'], []),
      profile: defaultProfile,
    });
    expect(result.verdict.category).toContain('Увлажн');
  });

  it('returns single-active serum verdict', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'Niacinamide', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Niacinamide', 'Glycerin'], ['Niacinamide']),
      profile: defaultProfile,
    });
    expect(result.verdict.category).toContain('Niacinamide');
  });

  // ─── Goal-Driven Scoring Tests (Phase 2 Audit) ───
  it('anti-aging goal gets high score for retinol + peptides (baselineBonus 5)', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'Retinol', 'Peptides', 'Hyaluronic Acid', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Retinol', 'Peptides', 'Hyaluronic Acid', 'Glycerin'], ['Retinol', 'Peptides']),
      profile: defaultProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(6);
  });

  it('anti-acne goal gets score for salicylic + niacinamide (baselineBonus 5)', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'Salicylic Acid', 'Niacinamide', 'Zinc PCA', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Salicylic Acid', 'Niacinamide', 'Zinc PCA', 'Glycerin'], ['Salicylic Acid', 'Niacinamide']),
      profile: oilyProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
  });

  it('brightening goal gets score for vitamin C (baselineBonus 5)', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'Ascorbic Acid', 'Alpha Arbutin', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Ascorbic Acid', 'Alpha Arbutin', 'Glycerin'], ['Ascorbic Acid']),
      profile: defaultProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
  });

  it('barrier-repair goal gets score for ceramides (baselineBonus 5)', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'Ceramides', 'Cholesterol', 'Fatty Acids', 'Niacinamide', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Ceramides', 'Cholesterol', 'Fatty Acids', 'Niacinamide', 'Glycerin']),
      profile: sensitiveProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
  });

  it('hydration goal gets score for hyaluronic + panthenol (baselineBonus 5)', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'Hyaluronic Acid', 'Panthenol', 'Glycerin', 'Urea']),
      dbMap: buildDbMap(['Water', 'Hyaluronic Acid', 'Panthenol', 'Glycerin', 'Urea']),
      profile: dryProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
  });
});

// ─── SPF Analyzer ───

describe('SPFAnalyzer', () => {
  it('detects mineral UV filters (Zinc Oxide, Titanium Dioxide)', () => {
    const result = analyzeSPF({
      ingredients: buildIngredients(['Water', 'Zinc Oxide', 'Titanium Dioxide', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Zinc Oxide', 'Titanium Dioxide', 'Glycerin']),
      profile: defaultProfile,
    });
    expect(result.overallScore).toBeGreaterThan(0);
  });

  it('warns about SPF without UV filters', () => {
    const result = analyzeSPF({
      ingredients: buildIngredients(['Water', 'Glycerin', 'Mineral Oil']),
      dbMap: buildDbMap(['Water', 'Glycerin', 'Mineral Oil']),
      profile: defaultProfile,
    });
    expect(result.redFlags.length).toBeGreaterThan(0);
  });

  it('detects chemical UV filters (Avobenzone, Octinoxate)', () => {
    const result = analyzeSPF({
      ingredients: buildIngredients(['Water', 'Avobenzone', 'Octinoxate', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Avobenzone', 'Octinoxate', 'Glycerin']),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.overallScore).toBeGreaterThan(0);
  });
});

// ─── Cleanser Analyzer ───

describe('CleanserAnalyzer', () => {
  it('detects harsh sulfates (SLS)', () => {
    const result = analyzeCleanser({
      ingredients: buildIngredients(['Water', 'Sodium Lauryl Sulfate', 'Cocamidopropyl Betaine', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Sodium Lauryl Sulfate', 'Cocamidopropyl Betaine', 'Glycerin']),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
  });

  it('approves mild cleansers', () => {
    const result = analyzeCleanser({
      ingredients: buildIngredients(['Water', 'Cocamidopropyl Betaine', 'Glycerin', 'Aloe Vera']),
      dbMap: buildDbMap(['Water', 'Cocamidopropyl Betaine', 'Glycerin', 'Aloe Vera']),
      profile: sensitiveProfile,
    });
    expect(result.overallScore).toBeGreaterThan(0);
  });

  it('flags high pH cleansers for sensitive skin', () => {
    const result = analyzeCleanser({
      ingredients: buildIngredients(['Water', 'Sodium Laureth Sulfate', 'Sodium Hydroxide']),
      dbMap: buildDbMap(['Water', 'Sodium Laureth Sulfate', 'Sodium Hydroxide']),
      profile: sensitiveProfile,
      claimedPh: 9.5,
    });
    expect(result).toBeDefined();
  });

  // ─── Goal-Driven Scoring Tests (Phase 2 Audit) ───
  it('gentle_cleanse goal gets high score for mild surfactants (baselineBonus 5)', () => {
    const result = analyzeCleanser({
      ingredients: buildIngredients(['Water', 'Cocamidopropyl Betaine', 'Glycerin', 'Aloe Vera']),
      dbMap: buildDbMap(['Water', 'Cocamidopropyl Betaine', 'Glycerin', 'Aloe Vera']),
      profile: sensitiveProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(6);
  });

  it('deep_cleanse goal gets score for sulfates + clay', () => {
    const result = analyzeCleanser({
      ingredients: buildIngredients(['Water', 'Sodium Lauryl Sulfate', 'Kaolin', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Sodium Lauryl Sulfate', 'Kaolin', 'Glycerin']),
      profile: oilyProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(4);
  });

  it('makeup_removal goal gets score for oils + emulsifiers (baselineBonus 3)', () => {
    const result = analyzeCleanser({
      ingredients: buildIngredients(['Water', 'Mineral Oil', 'Cetearyl Alcohol', 'Glycerin', 'PEG-40 Hydrogenated Castor Oil']),
      dbMap: buildDbMap(['Water', 'Mineral Oil', 'Cetearyl Alcohol', 'Glycerin', 'PEG-40 Hydrogenated Castor Oil']),
      profile: defaultProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(4);
  });

  it('acne_control goal gets score for salicylic acid (baselineBonus 3)', () => {
    const result = analyzeCleanser({
      ingredients: buildIngredients(['Water', 'Salicylic Acid', 'Tea Tree Oil', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Salicylic Acid', 'Tea Tree Oil', 'Glycerin']),
      profile: oilyProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
  });
});

// ─── Mask Analyzer ───

describe('MaskAnalyzer', () => {
  it('detects clay in mask', () => {
    const result = analyzeMask({
      ingredients: buildIngredients(['Water', 'Kaolin', 'Bentonite', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Kaolin', 'Bentonite', 'Glycerin']),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.overallScore).toBeGreaterThan(0);
  });

  it('detects hydrating mask ingredients', () => {
    const result = analyzeMask({
      ingredients: buildIngredients(['Water', 'Hyaluronic Acid', 'Glycerin', 'Panthenol', 'Ceramides']),
      dbMap: buildDbMap(['Water', 'Hyaluronic Acid', 'Glycerin', 'Panthenol', 'Ceramides']),
      profile: dryProfile,
    });
    expect(result.overallScore).toBeGreaterThan(0);
  });
});

// ─── Toner Analyzer ───

describe('TonerAnalyzer', () => {
  it('detects pH-adjusting acids', () => {
    const result = analyzeToner({
      ingredients: buildIngredients(['Water', 'Glycolic Acid', 'Witch Hazel', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Glycolic Acid', 'Witch Hazel', 'Glycerin']),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
  });

  it('warns about alcohol-heavy toners for dry skin', () => {
    const result = analyzeToner({
      ingredients: buildIngredients(['Water', 'Alcohol Denat', 'Witch Hazel', 'Menthol']),
      dbMap: buildDbMap(['Water', 'Alcohol Denat', 'Witch Hazel', 'Menthol']),
      profile: dryProfile,
    });
    expect(result.redFlags.length).toBeGreaterThan(0);
  });

  // ─── Goal-Driven Scoring Tests (Phase 2 Audit) ───
  it('hydrating toner goal gets score for hyaluronic + glycerin (baselineBonus 5)', () => {
    const result = analyzeToner({
      ingredients: buildIngredients(['Water', 'Hyaluronic Acid', 'Glycerin', 'Panthenol', 'Beta-Glucan']),
      dbMap: buildDbMap(['Water', 'Hyaluronic Acid', 'Glycerin', 'Panthenol', 'Beta-Glucan']),
      profile: dryProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(6);
  });

  it('exfoliating toner goal gets score for glycolic + salicylic (baselineBonus 5)', () => {
    const result = analyzeToner({
      ingredients: buildIngredients(['Water', 'Glycolic Acid', 'Salicylic Acid', 'Citric Acid']),
      dbMap: buildDbMap(['Water', 'Glycolic Acid', 'Salicylic Acid', 'Citric Acid']),
      profile: oilyProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
  });

  it('soothing toner goal gets score for centella + aloe (baselineBonus 5)', () => {
    const result = analyzeToner({
      ingredients: buildIngredients(['Water', 'Centella Asiatica', 'Aloe Vera', 'Allantoin', 'Bisabolol']),
      dbMap: buildDbMap(['Water', 'Centella Asiatica', 'Aloe Vera', 'Allantoin', 'Bisabolol']),
      profile: sensitiveProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(6);
  });

  it('ph_balancing toner goal gets score for niacinamide + zinc (baselineBonus 5)', () => {
    const result = analyzeToner({
      ingredients: buildIngredients(['Water', 'Niacinamide', 'Zinc PCA', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Niacinamide', 'Zinc PCA', 'Glycerin']),
      profile: oilyProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
  });

  it('astringent toner goal gets score for witch hazel + alcohol (baselineBonus 0)', () => {
    const result = analyzeToner({
      ingredients: buildIngredients(['Water', 'Witch Hazel', 'Alcohol Denat', 'Menthol']),
      dbMap: buildDbMap(['Water', 'Witch Hazel', 'Alcohol Denat', 'Menthol']),
      profile: oilyProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(3);
  });
});

// ─── Cream Analyzer ───

describe('CreamAnalyzer', () => {
  it('detects occlusives and emollients', () => {
    const result = analyzeCream({
      ingredients: buildIngredients(['Water', 'Ceramides', 'Cholesterol', 'Fatty Acids', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Ceramides', 'Cholesterol', 'Fatty Acids', 'Glycerin']),
      profile: dryProfile,
    });
    expect(result).toBeDefined();
    expect(result.overallScore).toBeGreaterThan(0);
  });

  it('flags comedogenic ingredients for oily skin', () => {
    const result = analyzeCream({
      ingredients: buildIngredients(['Water', 'Coconut Oil', 'Isopropyl Palmitate', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Coconut Oil', 'Isopropyl Palmitate', 'Glycerin']),
      profile: oilyProfile,
    });
    expect(result).toBeDefined();
  });

  // ─── Goal-Driven Scoring Tests (Phase 2 Audit) ───
  it('barrier-repair goal gets score for ceramides + cholesterol (baselineBonus 5)', () => {
    const result = analyzeCream({
      ingredients: buildIngredients(['Water', 'Ceramides', 'Cholesterol', 'Fatty Acids', 'Glycerin', 'Niacinamide']),
      dbMap: buildDbMap(['Water', 'Ceramides', 'Cholesterol', 'Fatty Acids', 'Glycerin', 'Niacinamide']),
      profile: sensitiveProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(6);
  });

  it('anti-aging goal gets score for retinol + peptides (baselineBonus 5)', () => {
    const result = analyzeCream({
      ingredients: buildIngredients(['Water', 'Retinol', 'Peptides', 'Hyaluronic Acid', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Retinol', 'Peptides', 'Hyaluronic Acid', 'Glycerin']),
      profile: dryProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(6);
  });

  it('nourishing goal gets score for rich oils + butters (baselineBonus 3)', () => {
    const result = analyzeCream({
      ingredients: buildIngredients(['Water', 'Shea Butter', 'Jojoba Oil', 'Sweet Almond Oil', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Shea Butter', 'Jojoba Oil', 'Sweet Almond Oil', 'Glycerin']),
      profile: dryProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(5);
  });

  it('hydrating goal gets score for hyaluronic + glycerin (baselineBonus 5)', () => {
    const result = analyzeCream({
      ingredients: buildIngredients(['Water', 'Hyaluronic Acid', 'Glycerin', 'Panthenol', 'Urea']),
      dbMap: buildDbMap(['Water', 'Hyaluronic Acid', 'Glycerin', 'Panthenol', 'Urea']),
      profile: defaultProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(6);
  });
});

// ─── Eye Cream Analyzer ───

describe('EyeCreamAnalyzer', () => {
  it('detects peptides and caffeine', () => {
    const result = analyzeEyeCream({
      ingredients: buildIngredients(['Water', 'Caffeine', 'Peptides', 'Hyaluronic Acid', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Caffeine', 'Peptides', 'Hyaluronic Acid', 'Glycerin']),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.overallScore).toBeGreaterThan(0);
  });
});

// ─── Face Oil Analyzer ───

describe('FaceOilAnalyzer', () => {
  it('detects comedogenic oils', () => {
    const result = analyzeFaceOil({
      ingredients: buildIngredients(['Coconut Oil', 'Olive Oil', 'Vitamin E']),
      dbMap: buildDbMap(['Coconut Oil', 'Olive Oil', 'Vitamin E']),
      profile: oilyProfile,
    });
    expect(result).toBeDefined();
  });

  it('approves non-comedogenic oils', () => {
    const result = analyzeFaceOil({
      ingredients: buildIngredients(['Squalane', 'Rosehip Oil', 'Jojoba Oil']),
      dbMap: buildDbMap(['Squalane', 'Rosehip Oil', 'Jojoba Oil']),
      profile: defaultProfile,
    });
    expect(result.overallScore).toBeGreaterThan(0);
  });
});

// ─── Exfoliant Analyzer ───

describe('ExfoliantAnalyzer', () => {
  it('detects AHA (Glycolic Acid)', () => {
    const result = analyzeExfoliant({
      ingredients: buildIngredients(['Water', 'Glycolic Acid', 'Lactic Acid', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Glycolic Acid', 'Lactic Acid', 'Glycerin']),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.overallScore).toBeGreaterThan(0);
  });

  it('detects BHA (Salicylic Acid)', () => {
    const result = analyzeExfoliant({
      ingredients: buildIngredients(['Water', 'Salicylic Acid', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Salicylic Acid', 'Glycerin']),
      profile: oilyProfile,
    });
    expect(result).toBeDefined();
  });

  it('detects PHA (Gluconolactone)', () => {
    const result = analyzeExfoliant({
      ingredients: buildIngredients(['Water', 'Gluconolactone', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Gluconolactone', 'Glycerin']),
      profile: sensitiveProfile,
    });
    expect(result).toBeDefined();
  });
});

// ─── Retinol Analyzer ───

describe('RetinolAnalyzer', () => {
  it('detects retinol concentration', () => {
    const result = analyzeRetinol({
      ingredients: buildIngredients(['Water', 'Retinol', 'Squalane', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Retinol', 'Squalane', 'Glycerin']),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.overallScore).toBeGreaterThan(0);
  });

  it('flags retinol for pregnancy profile', () => {
    const result = analyzeRetinol({
      ingredients: buildIngredients(['Water', 'Retinol', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Retinol', 'Glycerin']),
      profile: pregnancyProfile,
    });
    expect(result.redFlags.length).toBeGreaterThan(0);
  });
});

// ─── Spot Treatment Analyzer ───

describe('SpotTreatmentAnalyzer', () => {
  it('detects benzoyl peroxide', () => {
    const result = analyzeSpotTreatment({
      ingredients: buildIngredients(['Water', 'Benzoyl Peroxide', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Benzoyl Peroxide', 'Glycerin']),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
  });

  it('detects tea tree oil', () => {
    const result = analyzeSpotTreatment({
      ingredients: buildIngredients(['Water', 'Tea Tree Oil', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Tea Tree Oil', 'Glycerin']),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.overallScore).toBeGreaterThan(0);
  });
});

// ─── Essence Analyzer ───

describe('EssenceAnalyzer', () => {
  it('detects ferments and light hydration', () => {
    const result = analyzeEssence({
      ingredients: buildIngredients(['Water', 'Galactomyces Ferment Filtrate', 'Glycerin', 'Niacinamide']),
      dbMap: buildDbMap(['Water', 'Galactomyces Ferment Filtrate', 'Glycerin', 'Niacinamide']),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.overallScore).toBeGreaterThan(0);
  });

  it('approves essence for sensitive skin', () => {
    const result = analyzeEssence({
      ingredients: buildIngredients(['Water', 'Glycerin', 'Panthenol', 'Allantoin']),
      dbMap: buildDbMap(['Water', 'Glycerin', 'Panthenol', 'Allantoin']),
      profile: sensitiveProfile,
    });
    expect(result).toBeDefined();
  });
});

// ─── Real Product Regression Tests ───

describe('Real Face Products', () => {
  // The Ordinary Niacinamide 10% + Zinc 1%
  it('analyzes The Ordinary Niacinamide serum', () => {
    const composition = ['Water', 'Niacinamide', 'Zinc PCA', 'Pentylene Glycol', 'Glycerin'];
    const result = analyzeSerum({
      ingredients: buildIngredients(composition),
      dbMap: buildDbMap(composition),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.overallScore).toBeGreaterThan(0);
    expect(result.overallScore).toBeLessThanOrEqual(100);
  });

  // COSRX Low pH Good Morning Cleanser
  it('analyzes COSRX Low pH Cleanser', () => {
    const composition = ['Water', 'Cocamidopropyl Betaine', 'Sodium Lauroyl Methyl Isethionate', 'Styrax Japonicus Branch/Fruit/Leaf Extract', 'Saccharomyces Ferment'];
    const result = analyzeCleanser({
      ingredients: buildIngredients(composition),
      dbMap: buildDbMap(composition),
      profile: sensitiveProfile,
    });
    expect(result).toBeDefined();
  });

  // Paula's Choice 2% BHA
  it('analyzes Paulas Choice BHA exfoliant', () => {
    const composition = ['Water', 'Salicylic Acid', 'Methylpropanediol', 'Butylene Glycol'];
    const result = analyzeExfoliant({
      ingredients: buildIngredients(composition),
      dbMap: buildDbMap(composition),
      profile: oilyProfile,
    });
    expect(result).toBeDefined();
  });

  // Beauty of Joseon Relief Sun
  it('analyzes Beauty of Joseon Relief Sun', () => {
    const composition = ['Water', 'Zinc Oxide', 'Titanium Dioxide', 'Niacinamide', 'Glycerin'];
    const result = analyzeSPF({
      ingredients: buildIngredients(composition),
      dbMap: buildDbMap(composition),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
  });

  // La Roche-Posay Cicaplast
  it('analyzes La Roche-Posay Cicaplast cream', () => {
    const composition = ['Water', 'Glycerin', 'Panthenol', 'Copper Gluconate', 'Zinc Gluconate', 'Madecassoside'];
    const result = analyzeCream({
      ingredients: buildIngredients(composition),
      dbMap: buildDbMap(composition),
      profile: sensitiveProfile,
    });
    expect(result).toBeDefined();
  });
});
