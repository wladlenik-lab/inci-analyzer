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
import type { SerumProfile } from '../../types/productAnalysis';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';

// ─── Helpers ───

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
const sensitiveProfile: UserProfile = {
  ...defaultProfile,
  sensitivity: 'high',
  skinType: 'sensitive',
};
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
  const activeSet = new Set(
    activeNames?.map((n) => n.toLowerCase()) ?? names.map((n) => n.toLowerCase()),
  );
  for (const name of names) {
    const key = name.toLowerCase().trim();
    const isActive = activeSet.has(key);
    map.set(key, {
      name,
      aliases: [],
      category: isActive ? ('active' as const) : ('base' as const),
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

    expect(
      analyzeSerum({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore,
    ).toBeGreaterThanOrEqual(0);
    expect(
      analyzeCleanser({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore,
    ).toBeGreaterThanOrEqual(0);
    expect(
      analyzeSPF({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore,
    ).toBeGreaterThanOrEqual(0);
    expect(
      analyzeMask({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore,
    ).toBeGreaterThanOrEqual(0);
    expect(
      analyzeToner({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore,
    ).toBeGreaterThanOrEqual(0);
    expect(
      analyzeCream({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore,
    ).toBeGreaterThanOrEqual(0);
    expect(
      analyzeEyeCream({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore,
    ).toBeGreaterThanOrEqual(0);
    expect(
      analyzeFaceOil({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore,
    ).toBeGreaterThanOrEqual(0);
    expect(
      analyzeExfoliant({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore,
    ).toBeGreaterThanOrEqual(0);
    expect(
      analyzeRetinol({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore,
    ).toBeGreaterThanOrEqual(0);
    expect(
      analyzeSpotTreatment({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore,
    ).toBeGreaterThanOrEqual(0);
    expect(
      analyzeEssence({ ingredients: empty, dbMap: db, profile: defaultProfile }).overallScore,
    ).toBeGreaterThanOrEqual(0);
  });

  it('handles unknown ingredients without crashing', () => {
    const unknown = buildIngredients(['MysteryIngredientX', 'UnknownCompound123']);
    const db = buildDbMap(['MysteryIngredientX', 'UnknownCompound123']);

    expect(() =>
      analyzeSerum({ ingredients: unknown, dbMap: db, profile: defaultProfile }),
    ).not.toThrow();
    expect(() =>
      analyzeCleanser({ ingredients: unknown, dbMap: db, profile: defaultProfile }),
    ).not.toThrow();
    expect(() =>
      analyzeSPF({ ingredients: unknown, dbMap: db, profile: defaultProfile }),
    ).not.toThrow();
  });

  it('returns valid score range for all analyzers', () => {
    const basic = buildIngredients(['Water', 'Glycerin']);
    const db = buildDbMap(['Water', 'Glycerin']);

    const analyzers = [
      {
        fn: () => analyzeSerum({ ingredients: basic, dbMap: db, profile: defaultProfile }),
        name: 'Serum',
      },
      {
        fn: () => analyzeCleanser({ ingredients: basic, dbMap: db, profile: defaultProfile }),
        name: 'Cleanser',
      },
      {
        fn: () => analyzeSPF({ ingredients: basic, dbMap: db, profile: defaultProfile }),
        name: 'SPF',
      },
      {
        fn: () => analyzeMask({ ingredients: basic, dbMap: db, profile: defaultProfile }),
        name: 'Mask',
      },
      {
        fn: () => analyzeToner({ ingredients: basic, dbMap: db, profile: defaultProfile }),
        name: 'Toner',
      },
      {
        fn: () => analyzeCream({ ingredients: basic, dbMap: db, profile: defaultProfile }),
        name: 'Cream',
      },
      {
        fn: () => analyzeEyeCream({ ingredients: basic, dbMap: db, profile: defaultProfile }),
        name: 'EyeCream',
      },
      {
        fn: () => analyzeFaceOil({ ingredients: basic, dbMap: db, profile: defaultProfile }),
        name: 'FaceOil',
      },
      {
        fn: () => analyzeExfoliant({ ingredients: basic, dbMap: db, profile: defaultProfile }),
        name: 'Exfoliant',
      },
      {
        fn: () => analyzeRetinol({ ingredients: basic, dbMap: db, profile: defaultProfile }),
        name: 'Retinol',
      },
      {
        fn: () => analyzeSpotTreatment({ ingredients: basic, dbMap: db, profile: defaultProfile }),
        name: 'SpotTreatment',
      },
      {
        fn: () => analyzeEssence({ ingredients: basic, dbMap: db, profile: defaultProfile }),
        name: 'Essence',
      },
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
      ingredients: buildIngredients([
        'Water',
        'Niacinamide',
        'Ascorbic Acid',
        'Zinc PCA',
        'Glycerin',
      ]),
      dbMap: buildDbMap(['Water', 'Niacinamide', 'Ascorbic Acid', 'Zinc PCA', 'Glycerin']),
      profile: defaultProfile,
    });
    expect(result.overallScore).toBeGreaterThan(0);
    expect(
      result.dimensions.some(
        (d) => d.name.toLowerCase().includes('актив') || d.name.toLowerCase().includes('active'),
      ),
    ).toBe(true);
  });

  it('flags low concentration vitamin C', () => {
    const db = buildDbMap(['Water', 'Ascorbic Acid', 'Glycerin']);
    db.set('ascorbic acid', {
      ...db.get('ascorbic acid')!,
      name: 'Ascorbic Acid',
      category: 'active' as const,
      minEffectivePct: 5,
    } as IngredientDBEntry);
    const ingredients = buildIngredients(['Water', 'Ascorbic Acid', 'Glycerin']);
    ingredients[1].concentration = '0.01%';

    const result = analyzeSerum({
      ingredients,
      dbMap: db,
      profile: defaultProfile,
    });
    const serumProfile = result.typeSpecificProfile as SerumProfile | undefined;
    expect(serumProfile?.activesConcentration?.activesBelowThreshold?.length).toBeGreaterThan(0);
  });

  it('treats low-threshold anti-aging actives as meaningful when evidence supports working range', () => {
    const db = buildDbMap(['Water', 'Retinol', 'Glycerin'], ['Retinol']);
    db.set('retinol', {
      ...db.get('retinol')!,
      name: 'Retinol',
      category: 'active' as const,
      functions: ['anti_aging'],
      minEffectivePct: 0.1,
    } as IngredientDBEntry);

    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'Retinol', 'Glycerin']),
      dbMap: db,
      profile: defaultProfile,
      concentrationAnalysis: {
        detected: [],
        keyActives: [
          {
            name: 'Retinol',
            concentrationLabel: '0.5%',
            source: 'declared_by_brand',
            confidence: 'high',
            verdict: 'above_effective_threshold',
            note: 'Процент заявлен брендом и выше рабочего порога.',
            minEffectivePct: 0.1,
            estimatedPctValue: 0.5,
          },
        ],
        confidenceScore: 1,
      },
    });

    const serumProfile = result.typeSpecificProfile as SerumProfile | undefined;
    expect(serumProfile?.activesConcentration?.activesBelowThreshold).toEqual([]);
    expect(serumProfile?.activesConcentration?.score).toBeGreaterThanOrEqual(55);
  });

  it('uses structured activeSignals as the primary concentration evidence source', () => {
    const db = buildDbMap(['Water', 'Retinol', 'Glycerin'], ['Retinol']);
    db.set('retinol', {
      ...db.get('retinol')!,
      name: 'Retinol',
      category: 'active' as const,
      functions: ['anti_aging'],
      minEffectivePct: 0.1,
    } as IngredientDBEntry);

    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'Retinol', 'Glycerin']),
      dbMap: db,
      profile: defaultProfile,
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        activeSignals: [
          {
            name: 'Retinol',
            concentrationLabel: '0.3%',
            source: 'declared_by_brand',
            confidence: 'high',
            verdict: 'above_effective_threshold',
            note: 'Структурированный сигнал подтверждает рабочую концентрацию.',
            minEffectivePct: 0.1,
            estimatedPctValue: 0.3,
            overallEvidenceScore: 28,
            categoryRelevanceScore: 0.95,
            concentrationEvidenceScore: 1,
            functionalEvidenceScore: 1,
            prominenceScore: 0.9,
            confidenceComponentScore: 1,
            role: 'core',
            tier: 'high',
            lowDoseActive: false,
            dbBacked: true,
            whyIncluded: 'Сильный signal для ретинола.',
          },
        ],
        coverage: {
          recognizedActives: 1,
          evidenceBackedActives: 1,
          workingRangeActives: 1,
          supportiveActives: 1,
          weakSignals: 0,
          coverageScore: 80,
          coverageLabel: 'strong',
          gaps: [],
          summary: 'Активное покрытие выглядит сильным.',
        },
        confidenceScore: 0.9,
      },
    });

    const serumProfile = result.typeSpecificProfile as SerumProfile | undefined;
    expect(serumProfile?.activesConcentration?.activesBelowThreshold).toEqual([]);
    expect(serumProfile?.activesConcentration?.score).toBeGreaterThanOrEqual(55);
  });

  it('builds serum verdict bestFor from dossier-aware evidence instead of coarse fallback buckets', () => {
    const names = ['Water', 'Bifida Ferment Lysate', 'Adenosine', 'Oligopeptide-32', 'Glycerin'];
    const db = buildDbMap(names, ['Bifida Ferment Lysate', 'Adenosine', 'Oligopeptide-32']);
    db.set('bifida ferment lysate', {
      ...db.get('bifida ferment lysate')!,
      name: 'Bifida Ferment Lysate',
      category: 'active' as const,
      functions: ['barrier_repair', 'soothing', 'anti_aging'],
      minEffectivePct: 0.1,
    } as IngredientDBEntry);
    db.set('adenosine', {
      ...db.get('adenosine')!,
      name: 'Adenosine',
      category: 'active' as const,
      functions: ['anti_aging'],
      minEffectivePct: 0.04,
    } as IngredientDBEntry);
    db.set('oligopeptide-32', {
      ...db.get('oligopeptide-32')!,
      name: 'Oligopeptide-32',
      category: 'peptide' as const,
      functions: ['anti_aging'],
      minEffectivePct: 0.01,
    } as IngredientDBEntry);

    const result = analyzeSerum({
      ingredients: buildIngredients(names),
      dbMap: db,
      profile: defaultProfile,
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        activeSignals: [
          {
            name: 'Bifida Ferment Lysate',
            concentrationLabel: 'middle INCI',
            source: 'inci_position_estimate',
            confidence: 'medium',
            verdict: 'possible_working_range',
            note: 'Ферментный сигнал поддерживает барьер и переносимость.',
            minEffectivePct: 0.1,
            estimatedPctValue: 0.15,
            overallEvidenceScore: 19,
            categoryRelevanceScore: 0.8,
            concentrationEvidenceScore: 0.45,
            functionalEvidenceScore: 0.8,
            prominenceScore: 0.55,
            confidenceComponentScore: 0.7,
            role: 'supportive',
            tier: 'medium',
            lowDoseActive: true,
            dbBacked: true,
            whyIncluded: 'Поддерживающий ferment-сигнал.',
          },
          {
            name: 'Adenosine',
            concentrationLabel: 'middle INCI',
            source: 'inci_position_estimate',
            confidence: 'medium',
            verdict: 'possible_working_range',
            note: 'Есть подтвержденный anti-age сигнал.',
            minEffectivePct: 0.04,
            estimatedPctValue: 0.05,
            overallEvidenceScore: 20,
            categoryRelevanceScore: 0.82,
            concentrationEvidenceScore: 0.5,
            functionalEvidenceScore: 0.9,
            prominenceScore: 0.6,
            confidenceComponentScore: 0.7,
            role: 'supportive',
            tier: 'medium',
            lowDoseActive: false,
            dbBacked: true,
            whyIncluded: 'Поддерживающий anti-age сигнал.',
          },
          {
            name: 'Oligopeptide-32',
            concentrationLabel: 'low-dose active',
            source: 'inci_position_estimate',
            confidence: 'medium',
            verdict: 'possible_working_range',
            note: 'Low-dose peptide family с anti-age профилем.',
            minEffectivePct: 0.01,
            estimatedPctValue: 0.01,
            overallEvidenceScore: 21,
            categoryRelevanceScore: 0.88,
            concentrationEvidenceScore: 0.55,
            functionalEvidenceScore: 0.95,
            prominenceScore: 0.45,
            confidenceComponentScore: 0.7,
            role: 'supportive',
            tier: 'medium',
            lowDoseActive: true,
            dbBacked: true,
            whyIncluded: 'Семейный peptide-сигнал.',
          },
        ],
        coverage: {
          recognizedActives: 3,
          evidenceBackedActives: 3,
          workingRangeActives: 0,
          supportiveActives: 3,
          weakSignals: 0,
          coverageScore: 62,
          coverageLabel: 'moderate',
          gaps: [],
          summary: 'Есть несколько подтвержденных low-dose сигналов.',
        },
        confidenceScore: 0.75,
      },
    });

    expect(result.verdict.bestFor).toContain('Антивозрастной уход');
    expect(result.verdict.bestFor).toContain('Упругость и мелкие морщины');
    expect(result.verdict.bestFor).not.toContain('Увлажнение');
    expect(result.verdict.bestFor).not.toContain('Восстановление барьера');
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
    expect(result.redFlags.some((f) => f.message?.includes('Конфликт'))).toBe(true);
    const serumProfile = result.typeSpecificProfile as SerumProfile | undefined;
    expect(serumProfile?.activesCompatibility?.conflicts?.length).toBeGreaterThan(0);
  });

  it('detects active synergies (niacinamide + zinc)', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'Niacinamide', 'Zinc PCA', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Niacinamide', 'Zinc PCA', 'Glycerin']),
      profile: defaultProfile,
    });
    const serumProfile = result.typeSpecificProfile as SerumProfile | undefined;
    expect(serumProfile?.activesCompatibility?.synergies?.length).toBeGreaterThan(0);
  });

  it('detects penetration enhancers', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'Niacinamide', 'Propylene Glycol', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Niacinamide', 'Propylene Glycol', 'Glycerin']),
      profile: defaultProfile,
    });
    const serumProfile = result.typeSpecificProfile as SerumProfile | undefined;
    expect(serumProfile?.penetrationSupport?.hasPenetrationEnhancers).toBe(true);
    expect(serumProfile?.penetrationSupport?.enhancersFound?.length).toBeGreaterThan(0);
  });

  it('flags unstable actives without stabilizers', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'L-Ascorbic Acid', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'L-Ascorbic Acid', 'Glycerin'], ['L-Ascorbic Acid']),
      profile: defaultProfile,
    });
    const serumProfile = result.typeSpecificProfile as SerumProfile | undefined;
    expect(serumProfile?.formulaStability?.unstableActives?.length).toBeGreaterThan(0);
    expect(serumProfile?.formulaStability?.stabilizersFound?.length).toBe(0);
    expect(result.redFlags.some((f) => f.message?.includes('окисл'))).toBe(true);
  });

  it('uses evidence-core in serum stability and verdict narrative', () => {
    const ingredients = buildIngredients(['Water', 'Retinol', 'Vitamin E', 'Glycerin']);
    const db = buildDbMap(['Water', 'Retinol', 'Vitamin E', 'Glycerin'], ['Retinol', 'Vitamin E']);
    db.set('retinol', {
      ...db.get('retinol')!,
      category: 'active' as const,
      functions: ['anti_aging', 'cell_renewal'],
      minEffectivePct: 0.1,
    } as IngredientDBEntry);
    db.set('vitamin e', {
      ...db.get('vitamin e')!,
      category: 'antioxidant' as const,
      functions: ['antioxidant'],
    } as IngredientDBEntry);

    const result = analyzeSerum({
      ingredients,
      dbMap: db,
      profile: defaultProfile,
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        activeSignals: [
          {
            name: 'Retinol',
            concentrationLabel: '0.3%',
            source: 'declared_by_brand',
            confidence: 'high',
            verdict: 'above_effective_threshold',
            note: 'Заявленная концентрация находится в рабочем диапазоне.',
            minEffectivePct: 0.1,
            estimatedPctValue: 0.3,
            overallEvidenceScore: 29,
            categoryRelevanceScore: 0.98,
            concentrationEvidenceScore: 1,
            functionalEvidenceScore: 1,
            prominenceScore: 1,
            confidenceComponentScore: 1,
            role: 'core',
            tier: 'high',
            lowDoseActive: false,
            dbBacked: true,
            whyIncluded: 'Сильный сигнал ретиноида.',
          },
        ],
        coverage: {
          recognizedActives: 1,
          evidenceBackedActives: 1,
          workingRangeActives: 1,
          supportiveActives: 1,
          weakSignals: 0,
          coverageScore: 82,
          coverageLabel: 'strong',
          gaps: [],
          summary: 'Активное покрытие выглядит сильным.',
        },
        confidenceScore: 0.9,
      },
    });

    const serumProfile = result.typeSpecificProfile as SerumProfile | undefined;
    expect(serumProfile?.formulaStability?.stabilizersFound?.length).toBeGreaterThan(0);
    expect(result.verdict.detailedExplanation).toMatch(/стабилизац|доставк|актив/i);
  });

  it('approves unstable actives with stabilizers', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'L-Ascorbic Acid', 'Vitamin E', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'L-Ascorbic Acid', 'Vitamin E', 'Glycerin'], ['L-Ascorbic Acid']),
      profile: defaultProfile,
    });
    const serumProfile = result.typeSpecificProfile as SerumProfile | undefined;
    expect(serumProfile?.formulaStability?.unstableActives?.length).toBeGreaterThan(0);
    expect(serumProfile?.formulaStability?.stabilizersFound?.length).toBeGreaterThan(0);
    expect(serumProfile?.formulaStability?.score).toBeGreaterThan(50);
  });

  it('flags too many actives', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients([
        'Water',
        'Niacinamide',
        'Retinol',
        'L-Ascorbic Acid',
        'Peptides',
        'Hyaluronic Acid',
        'Zinc PCA',
        'Ceramides',
        'Glycerin',
      ]),
      dbMap: buildDbMap([
        'Water',
        'Niacinamide',
        'Retinol',
        'L-Ascorbic Acid',
        'Peptides',
        'Hyaluronic Acid',
        'Zinc PCA',
        'Ceramides',
        'Glycerin',
      ]),
      profile: defaultProfile,
    });
    expect(result.redFlags.some((f) => f.id === 'too_many_actives')).toBe(true);
  });

  it('flags missing penetration enhancers for deep actives', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients(['Water', 'retinol', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'retinol', 'Glycerin'], ['retinol']),
      profile: defaultProfile,
    });
    expect(result.redFlags.some((f) => f.id === 'no_penetration')).toBe(true);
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
      ingredients: buildIngredients([
        'Water',
        'Retinol',
        'Peptides',
        'Hyaluronic Acid',
        'Glycerin',
      ]),
      dbMap: buildDbMap(
        ['Water', 'Retinol', 'Peptides', 'Hyaluronic Acid', 'Glycerin'],
        ['Retinol', 'Peptides'],
      ),
      profile: defaultProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(6);
  });

  it('anti-acne goal gets score for salicylic + niacinamide (baselineBonus 5)', () => {
    const result = analyzeSerum({
      ingredients: buildIngredients([
        'Water',
        'Salicylic Acid',
        'Niacinamide',
        'Zinc PCA',
        'Glycerin',
      ]),
      dbMap: buildDbMap(
        ['Water', 'Salicylic Acid', 'Niacinamide', 'Zinc PCA', 'Glycerin'],
        ['Salicylic Acid', 'Niacinamide'],
      ),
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
      ingredients: buildIngredients([
        'Water',
        'Ceramides',
        'Cholesterol',
        'Fatty Acids',
        'Niacinamide',
        'Glycerin',
      ]),
      dbMap: buildDbMap([
        'Water',
        'Ceramides',
        'Cholesterol',
        'Fatty Acids',
        'Niacinamide',
        'Glycerin',
      ]),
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

  it('does not treat avobenzone-only formula as having UVB protection', () => {
    const result = analyzeSPF({
      ingredients: buildIngredients(['Water', 'Avobenzone', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Avobenzone', 'Glycerin']),
      profile: defaultProfile,
    });
    expect(result.redFlags.some((flag) => flag.id === 'no_uvb')).toBe(true);
  });

  it('treats zinc oxide as UVA-capable broad-spectrum filter', () => {
    const result = analyzeSPF({
      ingredients: buildIngredients(['Water', 'Zinc Oxide', 'Glycerin']),
      dbMap: buildDbMap(['Water', 'Zinc Oxide', 'Glycerin']),
      profile: defaultProfile,
    });
    expect(result.redFlags.some((flag) => flag.id === 'no_uva1')).toBe(false);
  });

  it('treats butyl methoxydibenzoylmethane as avobenzone alias, not as UVB', () => {
    const db = buildDbMap(['Water', 'Butyl Methoxydibenzoylmethane', 'Glycerin']);
    db.set('butyl methoxydibenzoylmethane', {
      ...db.get('butyl methoxydibenzoylmethane')!,
      category: 'uv_filter' as const,
      uvFilterGeneration: 2,
    } as IngredientDBEntry);

    const result = analyzeSPF({
      ingredients: buildIngredients(['Water', 'Butyl Methoxydibenzoylmethane', 'Glycerin']),
      dbMap: db,
      profile: defaultProfile,
    });

    expect(result.redFlags.some((flag) => flag.id === 'no_uva1')).toBe(false);
    expect(result.redFlags.some((flag) => flag.id === 'no_uvb')).toBe(true);
  });

  it('recognizes db-only modern UVA + UVB filters as broad spectrum', () => {
    const names = [
      'Water',
      'Diethylamino Hydroxybenzoyl Hexyl Benzoate',
      'Diethylhexyl Butamido Triazone',
      'Glycerin',
    ];
    const db = buildDbMap(names);
    db.set('diethylamino hydroxybenzoyl hexyl benzoate', {
      ...db.get('diethylamino hydroxybenzoyl hexyl benzoate')!,
      category: 'uv_filter' as const,
      uvFilterGeneration: 3,
      aliases: ['Uvinul A Plus'],
    } as IngredientDBEntry);
    db.set('diethylhexyl butamido triazone', {
      ...db.get('diethylhexyl butamido triazone')!,
      category: 'uv_filter' as const,
      uvFilterGeneration: 3,
      aliases: ['Iscotrizinol'],
    } as IngredientDBEntry);

    const result = analyzeSPF({
      ingredients: buildIngredients(names),
      dbMap: db,
      profile: defaultProfile,
    });

    expect(result.redFlags.some((flag) => flag.id === 'no_uva1')).toBe(false);
    expect(result.redFlags.some((flag) => flag.id === 'no_uvb')).toBe(false);
    expect(result.verdict.category).toContain('Broad Spectrum');
  });
});

// ─── Cleanser Analyzer ───

describe('CleanserAnalyzer', () => {
  it('detects harsh sulfates (SLS)', () => {
    const result = analyzeCleanser({
      ingredients: buildIngredients([
        'Water',
        'Sodium Lauryl Sulfate',
        'Cocamidopropyl Betaine',
        'Glycerin',
      ]),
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
      ingredients: buildIngredients([
        'Water',
        'Mineral Oil',
        'Cetearyl Alcohol',
        'Glycerin',
        'PEG-40 Hydrogenated Castor Oil',
      ]),
      dbMap: buildDbMap([
        'Water',
        'Mineral Oil',
        'Cetearyl Alcohol',
        'Glycerin',
        'PEG-40 Hydrogenated Castor Oil',
      ]),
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
      ingredients: buildIngredients([
        'Water',
        'Hyaluronic Acid',
        'Glycerin',
        'Panthenol',
        'Ceramides',
      ]),
      dbMap: buildDbMap(['Water', 'Hyaluronic Acid', 'Glycerin', 'Panthenol', 'Ceramides']),
      profile: dryProfile,
    });
    expect(result.overallScore).toBeGreaterThan(0);
  });

  it('keeps shared fallback and dry-skin avoidIf for clay masks', () => {
    const result = analyzeMask({
      ingredients: buildIngredients(['Kaolin']),
      dbMap: buildDbMap(['Kaolin']),
      profile: dryProfile,
    });

    expect(result.verdict.detailedExplanation).toBe('Маска для усиленного ухода.');
    expect(result.verdict.bestFor).toContain('Жирная, проблемная кожа');
    expect(result.verdict.bestFor).toContain('Базовый уход');
    expect(result.verdict.avoidIf).toContain('Сухая кожа (может пересушить)');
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
      ingredients: buildIngredients([
        'Water',
        'Hyaluronic Acid',
        'Glycerin',
        'Panthenol',
        'Beta-Glucan',
      ]),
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
      ingredients: buildIngredients([
        'Water',
        'Centella Asiatica',
        'Aloe Vera',
        'Allantoin',
        'Bisabolol',
      ]),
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

  it('does not allow gentleness score to go below zero even for harsh toner', () => {
    const result = analyzeToner({
      ingredients: buildIngredients([
        'Alcohol Denat',
        'SD Alcohol',
        'Menthol',
        'Eucalyptus',
        'Parfum',
        'Peppermint',
      ]),
      dbMap: buildDbMap([
        'Alcohol Denat',
        'SD Alcohol',
        'Menthol',
        'Eucalyptus',
        'Parfum',
        'Peppermint',
      ]),
      profile: sensitiveProfile,
    });
    const gentleness = result.dimensions.find((d) => d.id === 'gentleness');
    expect(gentleness?.score).toBeGreaterThanOrEqual(0);
  });

  it('uses DB functions for toner typing even when ingredient names are not obvious', () => {
    const ingredients = buildIngredients(['Water', 'Complex X', 'Support Y']);
    const dbMap = new Map<string, IngredientDBEntry>([
      [
        'water',
        {
          name: 'Water',
          aliases: [],
          category: 'other',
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
          description: '',
          source: 'test',
          tier: 1,
          verified: true,
        },
      ],
      [
        'complex x',
        {
          name: 'Complex X',
          aliases: [],
          category: 'active',
          rating: 'good',
          pregnancySafe: true,
          comedogenic: 0,
          functions: ['hydration', 'soothing'],
          conflicts: [],
          synergies: [],
          skinTypeFit: { oily: 0, dry: 1, sensitive: 1, acne: 0 },
          uvFilterGeneration: null,
          minEffectivePct: null,
          maxSafePct: null,
          typicalConcentration: '',
          fungalAcneSafe: true,
          endocrineDisruptor: false,
          carcinogenFlag: false,
          allergenFlag: false,
          notes: '',
          description: '',
          source: 'test',
          tier: 1,
          verified: true,
        },
      ],
      [
        'support y',
        {
          name: 'Support Y',
          aliases: [],
          category: 'soothing',
          rating: 'good',
          pregnancySafe: true,
          comedogenic: 0,
          functions: ['anti_inflammatory'],
          conflicts: [],
          synergies: [],
          skinTypeFit: { oily: 0, dry: 1, sensitive: 1, acne: 0 },
          uvFilterGeneration: null,
          minEffectivePct: null,
          maxSafePct: null,
          typicalConcentration: '',
          fungalAcneSafe: true,
          endocrineDisruptor: false,
          carcinogenFlag: false,
          allergenFlag: false,
          notes: '',
          description: '',
          source: 'test',
          tier: 1,
          verified: true,
        },
      ],
    ]);

    const result = analyzeToner({
      ingredients,
      dbMap,
      profile: sensitiveProfile,
    });

    expect(result.verdict.category.toLowerCase()).toContain('успока');
    expect(result.overallScore).toBeGreaterThan(0);
  });
});

// ─── Cream Analyzer ───

describe('CreamAnalyzer', () => {
  it('detects occlusives and emollients', () => {
    const result = analyzeCream({
      ingredients: buildIngredients([
        'Water',
        'Ceramides',
        'Cholesterol',
        'Fatty Acids',
        'Glycerin',
      ]),
      dbMap: buildDbMap(['Water', 'Ceramides', 'Cholesterol', 'Fatty Acids', 'Glycerin']),
      profile: dryProfile,
    });
    expect(result).toBeDefined();
    expect(result.overallScore).toBeGreaterThan(0);
  });

  // Детерминированность: oneLiner выбирался через Math.random, и один и тот же
  // крем при каждой перезагрузке экрана подписывался по-разному.
  it('repeats the same verdict wording for the same composition', () => {
    const run = () =>
      analyzeCream({
        ingredients: buildIngredients([
          'Water',
          'Ceramides',
          'Cholesterol',
          'Glycerin',
          'Butyrospermum Parkii Butter',
        ]),
        dbMap: buildDbMap([
          'Water',
          'Ceramides',
          'Cholesterol',
          'Glycerin',
          'Butyrospermum Parkii Butter',
        ]),
        profile: defaultProfile,
      });

    const first = run();
    const second = run();
    expect(second.verdict.oneLiner).toBe(first.verdict.oneLiner);
    expect(second.verdict.category).toBe(first.verdict.category);
    expect(second.verdict.detailedExplanation).toBe(first.verdict.detailedExplanation);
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
      ingredients: buildIngredients([
        'Water',
        'Ceramides',
        'Cholesterol',
        'Fatty Acids',
        'Glycerin',
        'Niacinamide',
      ]),
      dbMap: buildDbMap([
        'Water',
        'Ceramides',
        'Cholesterol',
        'Fatty Acids',
        'Glycerin',
        'Niacinamide',
      ]),
      profile: sensitiveProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(6);
  });

  it('anti-aging goal gets score for retinol + peptides (baselineBonus 5)', () => {
    const result = analyzeCream({
      ingredients: buildIngredients([
        'Water',
        'Retinol',
        'Peptides',
        'Hyaluronic Acid',
        'Glycerin',
      ]),
      dbMap: buildDbMap(['Water', 'Retinol', 'Peptides', 'Hyaluronic Acid', 'Glycerin']),
      profile: dryProfile,
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(6);
  });

  it('nourishing goal gets score for rich oils + butters (baselineBonus 3)', () => {
    const result = analyzeCream({
      ingredients: buildIngredients([
        'Water',
        'Shea Butter',
        'Jojoba Oil',
        'Sweet Almond Oil',
        'Glycerin',
      ]),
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

  it('preserves heavy-cream avoidIf after shared verdict assembly', () => {
    const result = analyzeCream({
      ingredients: buildIngredients(['Petrolatum', 'Beeswax', 'Glycerin']),
      dbMap: buildDbMap(['Petrolatum', 'Beeswax', 'Glycerin']),
      profile: oilyProfile,
    });

    expect(result.verdict.detailedExplanation.length).toBeGreaterThan(0);
    expect(result.verdict.avoidIf).toContain('Жирная кожа (может утяжелять)');
  });
});

// ─── Eye Cream Analyzer ───

describe('EyeCreamAnalyzer', () => {
  it('detects peptides and caffeine', () => {
    const result = analyzeEyeCream({
      ingredients: buildIngredients([
        'Water',
        'Caffeine',
        'Peptides',
        'Hyaluronic Acid',
        'Glycerin',
      ]),
      dbMap: buildDbMap(['Water', 'Caffeine', 'Peptides', 'Hyaluronic Acid', 'Glycerin']),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.overallScore).toBeGreaterThan(0);
  });

  it('preserves unsafe-eye and edema caveats through shared builder', () => {
    const result = analyzeEyeCream({
      ingredients: buildIngredients(['Fragrance', 'Petrolatum', 'Mineral Oil', 'Retinol']),
      dbMap: buildDbMap(['Fragrance', 'Petrolatum', 'Mineral Oil', 'Retinol']),
      profile: defaultProfile,
    });

    expect(result.verdict.avoidIf).toContain('ВСЕ — небезопасно для глаз');
    expect(result.verdict.avoidIf).toContain('Склонность к отекам');
    expect(result.verdict.avoidIf).toContain('Беременность (ретиноиды)');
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

  it('detects an INCI-named oil via its injected common-name alias (F2 fix)', () => {
    const ingredients = buildIngredients(['Helianthus Annuus Seed Oil']);
    const db = buildDbMap(['Helianthus Annuus Seed Oil']);
    // Simulate cosingDecode's common-name alias injection on the canonical entry:
    db.get('helianthus annuus seed oil')!.aliases = ['sunflower oil'];

    const profile = analyzeFaceOil({ ingredients, dbMap: db, profile: oilyProfile })
      .typeSpecificProfile as any;
    // Sunflower (linoleic 65) is now detected from the INCI name via the alias.
    expect(profile.comedogenicity.nonComedogenicOils).toContain('sunflower oil');
  });

  it('misses the INCI-named oil WITHOUT the alias (proves the alias is the fix)', () => {
    const ingredients = buildIngredients(['Helianthus Annuus Seed Oil']);
    const db = buildDbMap(['Helianthus Annuus Seed Oil']); // aliases: [] — no injection
    const profile = analyzeFaceOil({ ingredients, dbMap: db, profile: oilyProfile })
      .typeSpecificProfile as any;
    expect(profile.comedogenicity.nonComedogenicOils).not.toContain('sunflower oil');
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

  it('uses structured acid signals to avoid underestimating exfoliant strength and conflicts', () => {
    const composition = [
      'Water',
      'Glycerin',
      'Butylene Glycol',
      'Panthenol',
      'Allantoin',
      'Retinol',
      'Centella Asiatica',
      'Betaine',
      'Sodium PCA',
      'Salicylic Acid',
    ];
    const db = buildDbMap(composition, ['Retinol', 'Salicylic Acid']);
    db.set('retinol', {
      ...db.get('retinol')!,
      category: 'active' as const,
      functions: ['anti_aging'],
      minEffectivePct: 0.1,
    } as IngredientDBEntry);
    db.set('salicylic acid', {
      ...db.get('salicylic acid')!,
      category: 'active' as const,
      functions: ['exfoliation', 'anti_acne'],
      minEffectivePct: 0.5,
    } as IngredientDBEntry);

    const result = analyzeExfoliant({
      ingredients: buildIngredients(composition),
      dbMap: db,
      profile: oilyProfile,
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        activeSignals: [
          {
            name: 'Salicylic Acid',
            concentrationLabel: '2%',
            source: 'declared_by_brand',
            confidence: 'high',
            verdict: 'above_effective_threshold',
            note: 'Сильный BHA-сигнал.',
            minEffectivePct: 0.5,
            estimatedPctValue: 2,
            overallEvidenceScore: 30,
            categoryRelevanceScore: 0.97,
            concentrationEvidenceScore: 1,
            functionalEvidenceScore: 1,
            prominenceScore: 0.95,
            confidenceComponentScore: 1,
            role: 'core',
            tier: 'high',
            lowDoseActive: false,
            dbBacked: true,
            whyIncluded: 'Evidence-backed BHA.',
          },
        ],
        coverage: {
          recognizedActives: 1,
          evidenceBackedActives: 1,
          workingRangeActives: 1,
          supportiveActives: 1,
          weakSignals: 0,
          coverageScore: 76,
          coverageLabel: 'strong',
          gaps: [],
          summary: 'Кислотное покрытие выглядит сильным.',
        },
        confidenceScore: 0.88,
      },
    });

    const exfoliantProfile = result.typeSpecificProfile as any;
    expect(exfoliantProfile?.acidProfile?.totalConcentration).not.toBe('low');
    expect(result.redFlags.some((flag) => flag.id === 'critical_conflict')).toBe(false);
    expect(result.dimensions.find((item) => item.id === 'safety_profile')?.description).toMatch(
      /конфликт|успокаива|увлаж/i,
    );
  });

  it('uses db-backed soothing and hydration support in exfoliant safety narrative', () => {
    const composition = ['Water', 'Salicylic Acid', 'Panthenol', 'Beta-Glucan', 'Dimethicone'];
    const db = buildDbMap(composition, ['Salicylic Acid']);
    db.set('salicylic acid', {
      ...db.get('salicylic acid')!,
      category: 'active' as const,
      functions: ['exfoliation', 'anti_acne'],
      minEffectivePct: 0.5,
    } as IngredientDBEntry);
    db.set('panthenol', {
      ...db.get('panthenol')!,
      category: 'soothing' as const,
      functions: ['soothing', 'barrier_repair'],
    } as IngredientDBEntry);
    db.set('beta-glucan', {
      ...db.get('beta-glucan')!,
      category: 'humectant' as const,
      functions: ['hydration', 'soothing'],
    } as IngredientDBEntry);
    db.set('dimethicone', {
      ...db.get('dimethicone')!,
      category: 'silicone' as const,
      functions: ['barrier_repair'],
    } as IngredientDBEntry);

    const result = analyzeExfoliant({
      ingredients: buildIngredients(composition),
      dbMap: db,
      profile: sensitiveProfile,
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        activeSignals: [
          {
            name: 'Salicylic Acid',
            concentrationLabel: '2%',
            source: 'declared_by_brand',
            confidence: 'high',
            verdict: 'above_effective_threshold',
            note: 'Подтвержденный BHA-сигнал.',
            minEffectivePct: 0.5,
            estimatedPctValue: 2,
            overallEvidenceScore: 30,
            categoryRelevanceScore: 0.97,
            concentrationEvidenceScore: 1,
            functionalEvidenceScore: 1,
            prominenceScore: 0.92,
            confidenceComponentScore: 1,
            role: 'core',
            tier: 'high',
            lowDoseActive: false,
            dbBacked: true,
            whyIncluded: 'Сильный BHA.',
          },
        ],
        coverage: {
          recognizedActives: 1,
          evidenceBackedActives: 1,
          workingRangeActives: 1,
          supportiveActives: 1,
          weakSignals: 0,
          coverageScore: 78,
          coverageLabel: 'strong',
          gaps: [],
          summary: 'Кислотное покрытие выглядит сильным.',
        },
        confidenceScore: 0.9,
      },
    });

    const exfoliantProfile = result.typeSpecificProfile as any;
    expect(exfoliantProfile?.soothingBalance?.score).toBeGreaterThanOrEqual(60);
    expect(result.dimensions.find((item) => item.id === 'safety_profile')?.description).toMatch(
      /увлажнение|барьер|успокаива/i,
    );
    expect(result.verdict.detailedExplanation).toMatch(/переносим|барьер|увлажн/i);
  });

  it('aligns verdict, red flags and recommendations for over-buffered acid formulas', () => {
    const composition = [
      'Water',
      'Glycolic Acid',
      'Sodium Hydroxide',
      'Triethanolamine',
      'Arginine',
      'Glycerin',
    ];
    const db = buildDbMap(composition, ['Glycolic Acid']);
    db.set('glycolic acid', {
      ...db.get('glycolic acid')!,
      category: 'active' as const,
      functions: ['exfoliation', 'cell_renewal'],
      minEffectivePct: 5,
    } as IngredientDBEntry);

    const result = analyzeExfoliant({
      ingredients: buildIngredients(composition),
      dbMap: db,
      profile: defaultProfile,
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        activeSignals: [
          {
            name: 'Glycolic Acid',
            concentrationLabel: '8%',
            source: 'declared_by_brand',
            confidence: 'high',
            verdict: 'above_effective_threshold',
            note: 'Сильный AHA-сигнал.',
            minEffectivePct: 5,
            estimatedPctValue: 8,
            overallEvidenceScore: 30,
            categoryRelevanceScore: 0.95,
            concentrationEvidenceScore: 1,
            functionalEvidenceScore: 1,
            prominenceScore: 0.95,
            confidenceComponentScore: 1,
            role: 'core',
            tier: 'high',
            lowDoseActive: false,
            dbBacked: true,
            whyIncluded: 'Evidence-backed AHA.',
          },
        ],
        coverage: {
          recognizedActives: 1,
          evidenceBackedActives: 1,
          workingRangeActives: 1,
          supportiveActives: 1,
          weakSignals: 0,
          coverageScore: 74,
          coverageLabel: 'strong',
          gaps: [],
          summary: 'Кислотное покрытие выглядит сильным.',
        },
        confidenceScore: 0.9,
      },
    });

    // ENG-07: без заявленного pH анализатор НЕ выдумывает число и не ставит
    // флаг «pH слишком высокий» — только качественный сигнал о буферах.
    expect(result.redFlags.some((flag) => flag.id === 'high_ph')).toBe(false);
    const profile = result.typeSpecificProfile as any;
    expect(profile?.acidProfile?.estimatedPh).toBeNull();
    expect(profile?.acidProfile?.summary).toMatch(/неизвестен/i);
    expect(profile?.acidProfile?.bufferingDirection).toBe('alkaline');

    // ENG-07: с ЗАЯВЛЕННЫМ брендом pH 5.5 флаг и рекомендации появляются —
    // это факт с этикетки, а не позиционная гадание.
    const declared = analyzeExfoliant({
      ingredients: buildIngredients(composition),
      dbMap: db,
      profile: defaultProfile,
      claimedPh: 5.5,
    });
    expect(declared.redFlags.some((flag) => flag.id === 'high_ph')).toBe(true);
    expect(declared.nextSteps.join(' ')).toMatch(/мягкий leave-on|не ждите агрессивной силы/i);
  });

  it('aligns low pH warning with short-contact onboarding recommendations', () => {
    const composition = ['Water', 'Glycolic Acid', 'Lactic Acid', 'Glycerin'];
    const db = buildDbMap(composition, ['Glycolic Acid', 'Lactic Acid']);
    db.set('glycolic acid', {
      ...db.get('glycolic acid')!,
      category: 'active' as const,
      functions: ['exfoliation', 'cell_renewal'],
      minEffectivePct: 5,
    } as IngredientDBEntry);
    db.set('lactic acid', {
      ...db.get('lactic acid')!,
      category: 'active' as const,
      functions: ['exfoliation', 'hydration'],
      minEffectivePct: 5,
    } as IngredientDBEntry);

    const result = analyzeExfoliant({
      ingredients: buildIngredients(composition),
      dbMap: db,
      profile: sensitiveProfile,
      claimedPh: 2.8,
    });

    expect(result.redFlags.some((flag) => flag.id === 'low_ph')).toBe(true);
    expect(result.nextSteps.join(' ')).toMatch(/короткого контакта|5-10 минут|3-5 минут/i);
    expect(result.verdict.detailedExplanation).toMatch(/риск раздражения/i);
  });

  it('keeps shared fallback for physical exfoliants without acid support', () => {
    const composition = ['Water', 'Sugar', 'Glycerin'];
    const result = analyzeExfoliant({
      ingredients: buildIngredients(composition),
      dbMap: buildDbMap(composition),
      profile: defaultProfile,
    });

    expect(result.verdict.category).toBe('Механический эксфолиант');
    expect(result.verdict.detailedExplanation).toMatch(/обновления кожи|жестче|переносимость/i);
    expect(result.verdict.bestFor).toContain('Все типы кожи');
    expect(result.verdict.avoidIf).toContain('Открытые раны, экзема');
  });

  it('keeps BHA-specific aspirin caveat after shared verdict assembly', () => {
    const composition = ['Water', 'Salicylic Acid', 'Glycerin'];
    const result = analyzeExfoliant({
      ingredients: buildIngredients(composition),
      dbMap: buildDbMap(composition),
      profile: oilyProfile,
    });

    expect(result.verdict.category).toBe('BHA эксфолиант');
    expect(result.verdict.bestFor).toContain('Жирная кожа, черные точки, акне');
    expect(result.verdict.avoidIf).toContain('Аллергия на аспирин');
  });

  it('keeps low-pH avoidIf in shared verdict assembly', () => {
    const composition = ['Water', 'Glycolic Acid', 'Glycerin'];
    const db = buildDbMap(composition, ['Glycolic Acid']);
    db.set('glycolic acid', {
      ...db.get('glycolic acid')!,
      category: 'active' as const,
      functions: ['exfoliation', 'cell_renewal'],
      minEffectivePct: 5,
    } as IngredientDBEntry);

    const result = analyzeExfoliant({
      ingredients: buildIngredients(composition),
      dbMap: db,
      profile: sensitiveProfile,
      claimedPh: 2.9,
    });

    expect(result.verdict.detailedExplanation).toMatch(/риск раздражения/i);
    expect(result.verdict.avoidIf).toContain('Очень чувствительная кожа (низкий pH)');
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

  it('keeps shared fallback for non-retinol formulas', () => {
    const result = analyzeRetinol({
      ingredients: buildIngredients(['Water', 'Glycerin', 'Squalane']),
      dbMap: buildDbMap(['Water', 'Glycerin', 'Squalane']),
      profile: defaultProfile,
    });

    expect(result.verdict.category).toBe('Не ретиноловое средство');
    expect(result.verdict.detailedExplanation).toMatch(/не содержит ретиноидов/i);
    expect(result.verdict.bestFor).toEqual(['Базовый уход без активов']);
    expect(result.verdict.avoidIf).toContain('Ожидание антивозрастного эффекта ретинола');
  });

  it('keeps conflict and high-strength warnings in shared verdict assembly', () => {
    const names = ['Water', 'Alcohol Denat', 'Retinol', 'Glycolic Acid', 'Glycerin'];
    const result = analyzeRetinol({
      ingredients: buildIngredients(names),
      dbMap: buildDbMap(names, ['Retinol', 'Glycolic Acid']),
      profile: defaultProfile,
    });

    expect(result.verdict.detailedExplanation).toMatch(/требует осторожности/i);
    expect(result.verdict.avoidIf).toContain('Одновременное использование с кислотами');
    expect(result.verdict.avoidIf).toContain('Новички без адаптации');
    expect(result.verdict.bestFor).toContain('Опытные пользователи');
  });

  it('keeps fragrance-free beginner guidance without empty verdict text', () => {
    const names = [
      'Water',
      'Glycerin',
      'Butylene Glycol',
      'Panthenol',
      'Betaine',
      'Allantoin',
      'Retinol',
      'Squalane',
    ];
    const result = analyzeRetinol({
      ingredients: buildIngredients(names),
      dbMap: buildDbMap(names, ['Retinol']),
      profile: defaultProfile,
    });

    expect(result.verdict.detailedExplanation).toMatch(/без отдушек/i);
    expect(result.verdict.detailedExplanation).toMatch(/содержит retinol\./i);
    expect(result.verdict.bestFor).toContain('Начинающие с ретинолом');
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

  it('keeps prescription and drying warnings in verdict assembly', () => {
    const result = analyzeSpotTreatment({
      ingredients: buildIngredients(['Adapalene', 'Alcohol Denat']),
      dbMap: buildDbMap(['Adapalene', 'Alcohol Denat']),
      profile: defaultProfile,
    });

    expect(result.verdict.detailedExplanation).toMatch(/сушки|точечно/i);
    expect(result.verdict.avoidIf).toContain('Сухая/поврежденная кожа');
    expect(result.verdict.avoidIf).toContain('Без назначения врача');
  });
});

// ─── Essence Analyzer ───

describe('EssenceAnalyzer', () => {
  it('detects ferments and light hydration', () => {
    const result = analyzeEssence({
      ingredients: buildIngredients([
        'Water',
        'Galactomyces Ferment Filtrate',
        'Glycerin',
        'Niacinamide',
      ]),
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
    const composition = [
      'Water',
      'Cocamidopropyl Betaine',
      'Sodium Lauroyl Methyl Isethionate',
      'Styrax Japonicus Branch/Fruit/Leaf Extract',
      'Saccharomyces Ferment',
    ];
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
    const composition = [
      'Water',
      'Glycerin',
      'Panthenol',
      'Copper Gluconate',
      'Zinc Gluconate',
      'Madecassoside',
    ];
    const result = analyzeCream({
      ingredients: buildIngredients(composition),
      dbMap: buildDbMap(composition),
      profile: sensitiveProfile,
    });
    expect(result).toBeDefined();
  });
});
