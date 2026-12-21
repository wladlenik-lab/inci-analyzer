import { describe, it, expect, vi, beforeAll } from 'vitest';
import type { AnalysisResult, Ingredient } from '../types';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import { scoreProductTypeRelevance } from './productTypeRelevance';
import { fetchIngredientKnowledge } from './cosingDataFetch';

beforeAll(async () => {
  await fetchIngredientKnowledge();
});

vi.mock('./cosingResolver', () => ({
  getIngredientsCache: () =>
    new Map([
      [
        'panthenol',
        {
          name: 'Panthenol',
          aliases: [],
          category: 'active',
          rating: 'good',
          pregnancySafe: true,
          comedogenic: 0,
          functions: ['hydration', 'soothing'],
          conflicts: [],
          synergies: ['Allantoin'],
          skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
          uvFilterGeneration: null,
          minEffectivePct: 0.5,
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
        'allantoin',
        {
          name: 'Allantoin',
          aliases: [],
          category: 'active',
          rating: 'good',
          pregnancySafe: true,
          comedogenic: 0,
          functions: ['soothing'],
          conflicts: [],
          synergies: ['Panthenol'],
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
        'niacinamide',
        {
          name: 'Niacinamide',
          aliases: [],
          category: 'active',
          rating: 'good',
          pregnancySafe: true,
          comedogenic: 0,
          functions: ['brightening', 'barrier_repair', 'sebum_control'],
          conflicts: [],
          synergies: [],
          skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
          uvFilterGeneration: null,
          minEffectivePct: 2,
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
        'alcohol denat.',
        {
          name: 'Alcohol Denat.',
          aliases: [],
          category: 'other',
          rating: 'warning',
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
        },
      ],
      [
        'oligopeptide-32',
        {
          name: 'Oligopeptide-32',
          aliases: [],
          category: 'peptide',
          rating: 'good',
          pregnancySafe: true,
          comedogenic: 0,
          functions: ['anti_aging', 'sebum_control'],
          conflicts: ['Strong acids (pH < 3.5)'],
          synergies: ['Niacinamide'],
          skinTypeFit: { oily: 0, dry: 1, sensitive: 1, acne: 0 },
          uvFilterGeneration: null,
          minEffectivePct: 0.01,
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
        'bifida ferment lysate',
        {
          name: 'Bifida Ferment Lysate',
          aliases: [],
          category: 'active',
          rating: 'good',
          pregnancySafe: true,
          comedogenic: 0,
          functions: ['barrier_repair', 'soothing', 'anti_aging'],
          conflicts: [],
          synergies: ['Niacinamide', 'Ceramides'],
          skinTypeFit: { oily: 0, dry: 1, sensitive: 1, acne: 1 },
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
        },
      ],
    ]),
}));

import {
  analyzeConcentration,
  analyzeSynergiesConflicts,
  getProAnalysis,
} from './proAnalysisService';

function makeDbEntry(name: string, overrides: Partial<IngredientDBEntry> = {}): IngredientDBEntry {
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

function makeAnalysis(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    id: 'test',
    date: new Date().toISOString(),
    productType: 'cream',
    productTypeRu: 'Крем',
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

describe('proAnalysisService', () => {
  it('deduplicates mirrored synergies and exposes a concrete benefit', () => {
    const db = new Map<string, IngredientDBEntry>([
      ['panthenol', makeDbEntry('Panthenol', { synergies: ['Allantoin'] })],
      ['allantoin', makeDbEntry('Allantoin', { synergies: ['Panthenol'] })],
    ]);

    const ingredients: Ingredient[] = [
      {
        name: 'Panthenol',
        position: 0,
        rating: 'good',
        functions: [],
        concentration: '',
        isMarketing: false,
      },
      {
        name: 'Allantoin',
        position: 1,
        rating: 'good',
        functions: [],
        concentration: '',
        isMarketing: false,
      },
    ];
    const analysis = makeAnalysis({ ingredients });

    const result = analyzeSynergiesConflicts(analysis, ingredients, db);

    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('synergy');
    expect(result[0].benefit).toMatch(/восстанов|зажив|увлаж/iu);
  });

  it('uses structured concentrationAnalysis and drops insufficient-data noise', () => {
    const analysis = makeAnalysis({
      ingredients: [
        {
          name: 'Water',
          position: 0,
          rating: 'good',
          functions: [],
          concentration: '',
          isMarketing: false,
        },
        {
          name: 'Panthenol',
          position: 4,
          rating: 'good',
          functions: [],
          concentration: '',
          isMarketing: false,
        },
      ],
      concentrationAnalysis: {
        detected: [],
        keyActives: [
          {
            name: 'Water',
            concentrationLabel: '>50%',
            source: 'inci_position_estimate',
            confidence: 'high',
            verdict: 'insufficient_data',
            note: 'Для уверенного вывода данных недостаточно.',
            minEffectivePct: null,
            estimatedPctValue: 80,
          },
          {
            name: 'Panthenol',
            concentrationLabel: '1-5%',
            source: 'inci_position_estimate',
            confidence: 'medium',
            verdict: 'possible_working_range',
            note: 'Возможен рабочий уровень.',
            minEffectivePct: 0.5,
            estimatedPctValue: 2,
          },
        ],
        confidenceScore: 0.7,
      },
    });

    const db = new Map<string, IngredientDBEntry>([
      ['water', makeDbEntry('Water', { category: 'other' })],
      ['panthenol', makeDbEntry('Panthenol', { minEffectivePct: 0.5 })],
    ]);

    const result = analyzeConcentration(analysis, db);

    expect(result).toHaveLength(1);
    expect(result[0].ingredient).toBe('Panthenol');
    expect(result[0].status).toBe('effective');
  });

  it('builds active profiles from structured evidence for PRO output', () => {
    const analysis = makeAnalysis({
      ingredients: [
        {
          name: 'Panthenol',
          position: 1,
          rating: 'good',
          functions: [],
          concentration: '',
          isMarketing: false,
        },
      ],
      concentrationAnalysis: {
        detected: [],
        keyActives: [
          {
            name: 'Panthenol',
            concentrationLabel: '1-5%',
            source: 'inci_position_estimate',
            confidence: 'medium',
            verdict: 'possible_working_range',
            note: 'Возможен рабочий уровень.',
            minEffectivePct: 0.5,
            estimatedPctValue: 2,
          },
        ],
        confidenceScore: 0.7,
      },
    });

    const result = getProAnalysis(analysis);

    expect(result.activeProfiles).toHaveLength(1);
    expect(result.activeProfiles[0].name).toBe('Panthenol');
    expect(result.activeProfiles[0].effect).toMatch(/увлаж|успока/i);
    expect(result.keyActives[0].scientificEvidence).toMatch(/рабочий порог/i);
  });

  it('uses family dossiers for peptide effects and richer PRO explanations', () => {
    const analysis = makeAnalysis({
      productType: 'serum',
      ingredients: [
        {
          name: 'Oligopeptide-32',
          position: 12,
          rating: 'good',
          functions: [],
          concentration: '',
          isMarketing: false,
        },
      ],
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        activeSignals: [
          {
            name: 'Oligopeptide-32',
            concentrationLabel: '0.02-0.05%',
            source: 'inci_position_estimate',
            confidence: 'medium',
            verdict: 'possible_working_range',
            note: 'Low-dose peptide signal.',
            minEffectivePct: 0.01,
            estimatedPctValue: 0.03,
            overallEvidenceScore: 18,
            categoryRelevanceScore: 0.88,
            concentrationEvidenceScore: 0.72,
            functionalEvidenceScore: 0.92,
            prominenceScore: 0.38,
            confidenceComponentScore: 0.64,
            role: 'supportive',
            tier: 'medium',
            lowDoseActive: true,
            dbBacked: true,
            whyIncluded: 'Peptide family detected.',
          },
        ],
        coverage: {
          recognizedActives: 1,
          evidenceBackedActives: 1,
          workingRangeActives: 1,
          supportiveActives: 1,
          weakSignals: 0,
          coverageScore: 70,
          coverageLabel: 'moderate',
          gaps: [],
          summary: 'Test coverage.',
        },
        confidenceScore: 0.8,
      },
    });

    const result = getProAnalysis(analysis);

    expect(result.activeProfiles[0].effect).toMatch(/антивозраст/i);
    expect(result.activeProfiles[0].scientificEvidence).toMatch(/low-dose|пептид/i);
    expect(result.concentration[0].whyItMatters).toMatch(/пептид|anti-age|сигнал/i);
    expect(result.suitability.bestFor).toContain('Упругость и мелкие морщины');
  });

  it('keeps legacy concentrationAnalysis compatible by reconstructing active signals', () => {
    const analysis = makeAnalysis({
      ingredients: [
        {
          name: 'Panthenol',
          position: 1,
          rating: 'good',
          functions: [],
          concentration: '',
          isMarketing: false,
        },
      ],
      concentrationAnalysis: {
        detected: [],
        keyActives: [
          {
            name: 'Panthenol',
            concentrationLabel: '1-5%',
            source: 'inci_position_estimate',
            confidence: 'medium',
            verdict: 'possible_working_range',
            note: 'Возможен рабочий уровень.',
            minEffectivePct: 0.5,
            estimatedPctValue: 2,
          },
        ],
        confidenceScore: 0.7,
      },
    });

    const result = getProAnalysis(analysis);

    expect(result.activeProfiles).toHaveLength(1);
    expect(result.activeCoverage?.recognizedActives).toBe(1);
  });

  it('adds concentration-aware explanation fields for PRO concentration cards', () => {
    const analysis = makeAnalysis({
      ingredients: [
        {
          name: 'Niacinamide',
          position: 1,
          rating: 'good',
          functions: [],
          concentration: '5%',
          isMarketing: false,
        },
      ],
      concentrationAnalysis: {
        detected: [
          {
            ingredient: 'Niacinamide',
            rawValue: '5%',
            numericValue: 5,
            unit: '%',
            confidence: 'high',
            source: 'declared_by_brand',
            note: 'Концентрация явно указана производителем.',
          },
        ],
        keyActives: [
          {
            name: 'Niacinamide',
            concentrationLabel: '5%',
            source: 'declared_by_brand',
            confidence: 'high',
            verdict: 'above_effective_threshold',
            note: 'Процент заявлен брендом. Порог эффективности в базе: от 2%.',
            minEffectivePct: 2,
            estimatedPctValue: 5,
          },
        ],
        confidenceScore: 1,
      },
    });

    const result = getProAnalysis(analysis);
    const item = result.concentration[0];

    expect(item.role.length).toBeGreaterThan(0);
    expect(item.intensitySummary).toMatch(/эффект/i);
    expect(item.provenance).toMatch(/брендом|надежност/i);
    expect(item.evidenceRank).toBeGreaterThan(0);
  });

  it('uses ingredient-specific expert copy for niacinamide based on working range', () => {
    const analysis = makeAnalysis({
      ingredients: [
        {
          name: 'Niacinamide',
          position: 1,
          rating: 'good',
          functions: [],
          concentration: '5%',
          isMarketing: false,
        },
      ],
      concentrationAnalysis: {
        detected: [
          {
            ingredient: 'Niacinamide',
            rawValue: '5%',
            numericValue: 5,
            unit: '%',
            confidence: 'high',
            source: 'declared_by_brand',
            note: 'Концентрация явно указана производителем.',
          },
        ],
        keyActives: [
          {
            name: 'Niacinamide',
            concentrationLabel: '5%',
            source: 'declared_by_brand',
            confidence: 'high',
            verdict: 'above_effective_threshold',
            note: 'Процент заявлен брендом. Порог эффективности в базе: от 2%.',
            minEffectivePct: 2,
            estimatedPctValue: 5,
          },
        ],
        confidenceScore: 1,
      },
    });

    const db = new Map<string, IngredientDBEntry>([
      [
        'niacinamide',
        makeDbEntry('Niacinamide', {
          functions: ['brightening', 'barrier_repair', 'sebum_control'],
          minEffectivePct: 2,
        }),
      ],
    ]);

    const result = analyzeConcentration(analysis, db);
    expect(result[0].whyItMatters).toMatch(/ниацинамид|барьер|себум|тон/i);
  });

  it('exposes ranked weak signals and coverage summary from structured active signals', () => {
    const analysis = makeAnalysis({
      productType: 'serum',
      ingredients: [
        {
          name: 'Niacinamide',
          position: 1,
          rating: 'good',
          functions: [],
          concentration: '5%',
          isMarketing: false,
        },
        {
          name: 'Copper Tripeptide-1',
          position: 8,
          rating: 'good',
          functions: [],
          concentration: '',
          isMarketing: false,
        },
        {
          name: 'Plant Extract',
          position: 12,
          rating: 'good',
          functions: [],
          concentration: '',
          isMarketing: false,
        },
      ],
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        activeSignals: [
          {
            name: 'Niacinamide',
            concentrationLabel: '5%',
            source: 'declared_by_brand',
            confidence: 'high',
            verdict: 'above_effective_threshold',
            note: 'Процент заявлен брендом.',
            minEffectivePct: 2,
            estimatedPctValue: 5,
            overallEvidenceScore: 30,
            categoryRelevanceScore: 0.98,
            concentrationEvidenceScore: 1,
            functionalEvidenceScore: 1,
            prominenceScore: 1,
            confidenceComponentScore: 1,
            role: 'core',
            tier: 'high',
            lowDoseActive: false,
            dbBacked: true,
            whyIncluded: 'Сильный DB-backed актив.',
          },
          {
            name: 'Copper Tripeptide-1',
            concentrationLabel: '0.03-0.3%',
            source: 'inci_position_estimate',
            confidence: 'medium',
            verdict: 'insufficient_data',
            note: 'Low-dose сигнал.',
            minEffectivePct: null,
            estimatedPctValue: 0.12,
            overallEvidenceScore: 14,
            categoryRelevanceScore: 0.9,
            concentrationEvidenceScore: 0.35,
            functionalEvidenceScore: 0.9,
            prominenceScore: 0.42,
            confidenceComponentScore: 0.64,
            role: 'weak',
            tier: 'medium',
            lowDoseActive: true,
            dbBacked: true,
            whyIncluded: 'Low-dose актив не должен теряться.',
          },
          {
            name: 'Plant Extract',
            concentrationLabel: '<0.5%',
            source: 'inci_position_estimate',
            confidence: 'low',
            verdict: 'below_likely_threshold',
            note: 'Слабый поздний сигнал.',
            minEffectivePct: null,
            estimatedPctValue: 0.2,
            overallEvidenceScore: 6,
            categoryRelevanceScore: 0.35,
            concentrationEvidenceScore: 0.1,
            functionalEvidenceScore: 0.25,
            prominenceScore: 0.2,
            confidenceComponentScore: 0.42,
            role: 'trace',
            tier: 'low',
            lowDoseActive: false,
            dbBacked: false,
            whyIncluded: 'Поздний следовой сигнал.',
            whyLimited: 'DB-опора слабая.',
          },
        ],
        coverage: {
          recognizedActives: 3,
          evidenceBackedActives: 2,
          workingRangeActives: 1,
          supportiveActives: 1,
          weakSignals: 2,
          coverageScore: 68,
          coverageLabel: 'moderate',
          gaps: ['Слабых и следовых сигналов пока больше, чем хорошо подтвержденных активов.'],
          summary:
            'Активная часть формулы выглядит осмысленной, но часть сигналов остается ограниченно подтвержденной.',
        },
        confidenceScore: 0.82,
      },
    });

    const result = getProAnalysis(analysis);

    expect(result.activeCoverage?.coverageLabel).toBe('moderate');
    expect(result.weakSignals).toHaveLength(2);
    expect(result.weakSignals[0].ingredient).toBe('Copper Tripeptide-1');
    expect(
      result.formulaQuality.find((item) => item.category === 'active_backbone')?.comment,
    ).toMatch(/актив|ядро|сигнал/i);
    expect(result.formulaQuality.map((item) => item.category)).toEqual([
      'active_backbone',
      'support_system',
      'tolerance',
      'delivery',
    ]);
  });

  it('derives bestFor and avoidIf from the same evidence-core used by coverage and formula quality', () => {
    const analysis = makeAnalysis({
      productType: 'serum',
      ingredients: [
        {
          name: 'Niacinamide',
          position: 1,
          rating: 'good',
          functions: [],
          concentration: '5%',
          isMarketing: false,
        },
        {
          name: 'Panthenol',
          position: 2,
          rating: 'good',
          functions: [],
          concentration: '2%',
          isMarketing: false,
        },
        {
          name: 'Alcohol Denat.',
          position: 3,
          rating: 'warning',
          functions: [],
          concentration: '',
          isMarketing: false,
        },
      ],
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        activeSignals: [
          {
            name: 'Niacinamide',
            concentrationLabel: '5%',
            source: 'declared_by_brand',
            confidence: 'high',
            verdict: 'above_effective_threshold',
            note: 'Сильный brightening/barrier сигнал.',
            minEffectivePct: 2,
            estimatedPctValue: 5,
            overallEvidenceScore: 30,
            categoryRelevanceScore: 0.98,
            concentrationEvidenceScore: 1,
            functionalEvidenceScore: 1,
            prominenceScore: 1,
            confidenceComponentScore: 1,
            role: 'core',
            tier: 'high',
            lowDoseActive: false,
            dbBacked: true,
            whyIncluded: 'Сильный DB-backed актив.',
          },
          {
            name: 'Panthenol',
            concentrationLabel: '2%',
            source: 'declared_by_brand',
            confidence: 'high',
            verdict: 'above_effective_threshold',
            note: 'Сильный soothing/barrier сигнал.',
            minEffectivePct: 0.5,
            estimatedPctValue: 2,
            overallEvidenceScore: 24,
            categoryRelevanceScore: 0.92,
            concentrationEvidenceScore: 1,
            functionalEvidenceScore: 0.9,
            prominenceScore: 0.95,
            confidenceComponentScore: 1,
            role: 'supportive',
            tier: 'high',
            lowDoseActive: false,
            dbBacked: true,
            whyIncluded: 'Поддерживающий DB-backed актив.',
          },
        ],
        coverage: {
          recognizedActives: 2,
          evidenceBackedActives: 2,
          workingRangeActives: 2,
          supportiveActives: 2,
          weakSignals: 0,
          coverageScore: 82,
          coverageLabel: 'strong',
          gaps: [],
          summary: 'Активное покрытие выглядит сильным и собранным.',
        },
        confidenceScore: 0.95,
      },
    });

    const result = getProAnalysis(analysis);

    expect(result.suitability.bestFor.join(' ')).toMatch(/пост-акне|барьер|чувств/i);
    expect(result.suitability.avoidIf.join(' ')).toMatch(/адаптац|барьер|отдачи|концентрац/i);
  });

  it('scores product-type relevance differently for serum and cleanser contexts', () => {
    const niacinamide = makeDbEntry('Niacinamide', {
      category: 'active',
      functions: ['brightening', 'barrier_repair', 'sebum_control'],
      minEffectivePct: 2,
    });
    const basicHumectant = makeDbEntry('Glycerin', {
      category: 'humectant',
      functions: ['hydration'],
    });

    expect(scoreProductTypeRelevance('serum', niacinamide)).toBeGreaterThan(
      scoreProductTypeRelevance('cleanser', niacinamide),
    );
    expect(scoreProductTypeRelevance('cream', basicHumectant)).toBeGreaterThanOrEqual(0.7);
  });
});
