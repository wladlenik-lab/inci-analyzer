import { describe, expect, it } from 'vitest';
import type { Ingredient } from '../types';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import { buildConcentrationAnalysis } from './concentrationService';
import { isLowDosePerformanceActive, scoreActiveEvidence } from './scoring/activeEvidenceScoring';
import { buildComedogenicAnalysis } from './unifiedAnalysis';
import { loadCosingData } from './cosingLoader';
import { resolveIngredientsByNames } from './ingredientDbService';
import { analyzeSerum } from './analyzers/SerumAnalyzer';
import { normalizeIngredientName } from '../data/ingestRegistry';

function makeIngredient(name: string, position: number): Ingredient {
  return {
    name,
    rating: 'good',
    functions: [],
    concentration: '',
    isMarketing: false,
    position,
  };
}

function makeEntry(name: string, overrides: Partial<IngredientDBEntry> = {}): IngredientDBEntry {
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
    source: 'test',
    tier: 1,
    verified: true,
    ...overrides,
  };
}

describe('analysis foundation calibration', () => {
  it('keeps low-dose peptides visible in concentration analysis without inventing a fake threshold', () => {
    const ingredients = [
      makeIngredient('Water', 0),
      makeIngredient('Glycerin', 1),
      makeIngredient('Copper Tripeptide-1', 7),
    ];
    const db = new Map<string, IngredientDBEntry>([
      ['water', makeEntry('Water', { category: 'other' })],
      ['glycerin', makeEntry('Glycerin', { category: 'humectant' })],
      [
        'copper tripeptide-1',
        makeEntry('Copper Tripeptide-1', { category: 'peptide', functions: ['anti_aging'] }),
      ],
    ]);

    const result = buildConcentrationAnalysis(
      ingredients,
      ingredients.map((item) => item.name),
      db,
      (name) => name.toLowerCase(),
    );

    const peptide = result.keyActives.find((item) => item.name === 'Copper Tripeptide-1');
    expect(peptide).toBeDefined();
    expect(peptide?.verdict).toBe('insufficient_data');
    expect(peptide?.note).toMatch(/low-dose/i);
    expect(['weak', 'supportive']).toContain(
      result.activeSignals?.find((item) => item.name === 'Copper Tripeptide-1')?.role,
    );
  });

  it('gives moderate evidence credit to low-dose actives instead of treating them as fully unsupported', () => {
    const item = {
      name: 'Copper Tripeptide-1',
      concentrationLabel: '0.03-0.3%',
      source: 'inci_position_estimate' as const,
      confidence: 'medium' as const,
      verdict: 'insufficient_data' as const,
      note: '',
      minEffectivePct: null,
      estimatedPctValue: 0.12,
    };

    const score = scoreActiveEvidence(
      item,
      makeEntry('Copper Tripeptide-1', { category: 'peptide', functions: ['anti_aging'] }),
    );

    expect(score.points).toBeGreaterThanOrEqual(10);
    expect(score.tier).toBe('medium');
  });

  it('marks sparse comedogenic data as low-confidence instead of pretending the product is fully non-comedogenic', () => {
    // «Mystery Ester» намеренно отсутствует в БД: комедогенность известна
    // лишь для 1 из 4 компонентов — данных слишком мало для уверенного вердикта.
    const ingredients = [
      makeIngredient('Water', 0),
      makeIngredient('Mystery Ester', 1),
      makeIngredient('Mystery Oil', 2),
      makeIngredient('Glycerin', 3),
    ];
    const db = new Map<string, IngredientDBEntry>([
      ['water', makeEntry('Water', { category: 'other', comedogenic: null })],
      ['glycerin', makeEntry('Glycerin', { category: 'humectant', comedogenic: 0 })],
    ]);

    const analysis = buildComedogenicAnalysis(ingredients, db);

    expect(analysis.confidence?.level).toBe('low');
    expect(analysis.summary).toMatch(/данных/i);
  });

  it('raises comedogenic risk when a strong pore-clogging ester sits high in the formula', () => {
    const ingredients = [
      makeIngredient('Water', 0),
      makeIngredient('Isopropyl Myristate', 1),
      makeIngredient('Glycerin', 2),
    ];
    const db = new Map<string, IngredientDBEntry>([
      ['water', makeEntry('Water', { category: 'other', comedogenic: null })],
      [
        'isopropyl myristate',
        makeEntry('Isopropyl Myristate', { category: 'emollient', comedogenic: 5 }),
      ],
      ['glycerin', makeEntry('Glycerin', { category: 'humectant', comedogenic: 0 })],
    ]);

    const analysis = buildComedogenicAnalysis(ingredients, db);

    expect(analysis.productIndex).toBeGreaterThanOrEqual(3);
    expect(['high', 'very_high']).toContain(analysis.riskLevel);
  });

  it('does not treat niacinamide as a low-dose active when threshold is 2%', () => {
    const entry = makeEntry('Niacinamide', {
      category: 'active',
      functions: ['brightening', 'sebum_control', 'barrier_repair'],
      minEffectivePct: 2,
    });

    expect(isLowDosePerformanceActive(entry)).toBe(false);
  });

  it('treats growth-factor peptides as low-dose performance actives even without a numeric threshold', () => {
    const entry = makeEntry('sh-Oligopeptide-1', {
      category: 'other',
      functions: [],
      minEffectivePct: null,
    });

    const item = {
      name: 'sh-Oligopeptide-1',
      concentrationLabel: '0.02-0.08%',
      source: 'inci_position_estimate' as const,
      confidence: 'medium' as const,
      verdict: 'insufficient_data' as const,
      note: '',
      minEffectivePct: null,
      estimatedPctValue: 0.03,
    };

    expect(isLowDosePerformanceActive(entry)).toBe(true);

    const score = scoreActiveEvidence(item, entry);
    expect(score.points).toBeGreaterThanOrEqual(10);
    expect(score.tier).toBe('medium');
  });

  it('scores a focused niacinamide + zinc serum in the strong band using real COSING data', async () => {
    await loadCosingData();

    const rawInci =
      'Water, Niacinamide, Pentylene Glycol, Zinc PCA, Dimethyl Isosorbide, Phenoxyethanol';
    const names = rawInci.split(', ').map((s) => s.trim());
    const dbMap = await resolveIngredientsByNames(names);
    const ingredients = names.map((name, i) => makeIngredient(name, i));
    const concentrationAnalysis = buildConcentrationAnalysis(
      ingredients,
      names,
      dbMap,
      normalizeIngredientName,
    );

    const niacinamide = concentrationAnalysis.keyActives.find((item) =>
      item.name.toLowerCase().includes('niacinamide'),
    );
    expect(niacinamide?.verdict).not.toBe('below_likely_threshold');
    expect(
      concentrationAnalysis.keyActives.some((item) => item.name.toLowerCase() === 'water'),
    ).toBe(false);

    const serum = analyzeSerum({
      ingredients,
      dbMap,
      profile: { skinType: 'normal', concerns: [], allergies: [] } as any,
      concentrationAnalysis,
    });

    const profile = serum.typeSpecificProfile as {
      activesConcentration?: { activesBelowThreshold?: string[]; summary?: string };
    };
    expect(profile.activesConcentration?.activesBelowThreshold).toEqual([]);
    expect(profile.activesConcentration?.summary).toMatch(/рабочую|evidence-поддержку|концентрац/i);
    expect(Math.round(serum.overallScore / 10)).toBeGreaterThanOrEqual(8);
    expect(serum.overallScore).toBeGreaterThanOrEqual(80);
  });

  it('builds active coverage summary and ranks strong signals above weak support', () => {
    const ingredients = [
      makeIngredient('Water', 0),
      makeIngredient('Niacinamide', 1),
      makeIngredient('Panthenol', 3),
      makeIngredient('Copper Tripeptide-1', 8),
    ];
    ingredients[1].concentration = '5%';

    const db = new Map<string, IngredientDBEntry>([
      ['water', makeEntry('Water', { category: 'other' })],
      [
        'niacinamide',
        makeEntry('Niacinamide', {
          category: 'active',
          functions: ['brightening', 'barrier_repair', 'sebum_control'],
          minEffectivePct: 2,
        }),
      ],
      [
        'panthenol',
        makeEntry('Panthenol', {
          category: 'active',
          functions: ['hydration', 'soothing'],
          minEffectivePct: 0.5,
        }),
      ],
      [
        'copper tripeptide-1',
        makeEntry('Copper Tripeptide-1', {
          category: 'peptide',
          functions: ['anti_aging'],
        }),
      ],
    ]);

    const result = buildConcentrationAnalysis(
      ingredients,
      ingredients.map((item) => item.name),
      db,
      (name) => name.toLowerCase(),
      'serum',
    );

    expect(result.activeSignals?.[0].name).toBe('Niacinamide');
    expect(result.coverage?.coverageScore).toBeGreaterThan(0);
    expect(result.coverage?.workingRangeActives).toBeGreaterThanOrEqual(1);
    expect(result.coverage?.supportiveActives).toBeGreaterThanOrEqual(1);
  });
});
