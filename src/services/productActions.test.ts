import { describe, expect, it } from 'vitest';
import type { ActiveEvidenceSignal, Ingredient, ProductAction } from '../types';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import {
  computeProductActions,
  getActionDisplayStrength,
  getActionMetricScore,
} from './productActions';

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

function makeDbEntry(
  name: string,
  functions: string[],
  overrides: Partial<IngredientDBEntry> = {},
): IngredientDBEntry {
  return {
    name,
    aliases: [],
    category: 'active',
    rating: 'good',
    pregnancySafe: true,
    comedogenic: 0,
    functions,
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
  };
}

describe('productActions helpers', () => {
  it('keeps a late anti-aging signal visible as weak evidence', () => {
    const action: ProductAction = {
      axis: 'anti_aging',
      labelRu: 'Анти-эйдж',
      strength: 1,
      weight: 1.2,
      contributors: ['Adenosine'],
    };

    expect(getActionDisplayStrength(action)).toBe(1);
    expect(getActionMetricScore(action)).toBe(4.4);
  });

  it('Ф5: известный UV-фильтр без сигнала и без записи в БД питает ось sun_protection в signal-режиме', () => {
    // Signal-driven режим (activeSignals непуст) пропускает ингредиенты без
    // сигнала; известный UV-фильтр без записи в БД и без declared-дозы
    // обязан попасть в sun_protection через fallback isKnownUvFilter.
    const ingredients = [
      makeIngredient('Water', 0),
      makeIngredient('Niacinamide', 2),
      makeIngredient('Avobenzone', 5),
    ];

    // Avobenzone намеренно НЕТ в dbMap, и сигнала на него нет.
    const dbMap = new Map([
      ['water', makeDbEntry('Water', [])],
      ['niacinamide', makeDbEntry('Niacinamide', ['brightening'])],
    ]);

    const activeSignals: ActiveEvidenceSignal[] = [
      {
        name: 'Niacinamide',
        concentrationLabel: 'working dose',
        source: 'inci_position_estimate',
        confidence: 'medium',
        verdict: 'possible_working_range',
        note: '',
        minEffectivePct: 2,
        estimatedPctValue: 3,
        overallEvidenceScore: 20,
        categoryRelevanceScore: 0.8,
        concentrationEvidenceScore: 0.8,
        functionalEvidenceScore: 1,
        prominenceScore: 0.7,
        confidenceComponentScore: 0.65,
        role: 'core',
        tier: 'high',
        lowDoseActive: false,
        dbBacked: true,
        whyIncluded: '',
      },
    ];

    const actions = computeProductActions(
      ingredients,
      dbMap,
      (name) => name.toLowerCase(),
      false,
      activeSignals,
    );

    const sunProtection = actions.find((action) => action.axis === 'sun_protection');
    expect(sunProtection).toBeDefined();
    expect(sunProtection!.weight).toBeGreaterThan(0);
    expect(sunProtection!.contributors).toContain('Avobenzone');
  });

  it('does not fabricate sun protection from non-UV centella derivatives', () => {
    const ingredients = [
      makeIngredient('Water', 0),
      makeIngredient('Adenosine', 24),
      makeIngredient('Asiatic Acid', 25),
    ];

    const dbMap = new Map([
      ['water', makeDbEntry('Water', [])],
      ['adenosine', makeDbEntry('Adenosine', ['anti_aging'])],
      ['asiatic acid', makeDbEntry('Asiatic Acid', ['soothing', 'barrier_repair', 'antioxidant'])],
    ]);

    const actions = computeProductActions(ingredients, dbMap, (name) => name.toLowerCase());

    expect(actions.find((action) => action.axis === 'sun_protection')).toBeUndefined();

    const antiAging = actions.find((action) => action.axis === 'anti_aging');
    expect(antiAging).toBeDefined();
    expect(antiAging?.weight).toBe(1.2);
    expect(antiAging?.strength).toBe(1);
  });

  it('acid toner: отшелушивание не тонет в увлажнителях', () => {
    // Some By Mi AHA-BHA-PHA: три кислоты в середине списка, перед ними
    // гликоли/вода. До фикса топ осей был «увлажнение», а exfoliation — вне топ-5.
    const ingredients = [
      makeIngredient('Water', 0),
      makeIngredient('Butylene Glycol', 1),
      makeIngredient('Glycerin', 2),
      makeIngredient('Glycolic Acid', 3),
      makeIngredient('Salicylic Acid', 4),
      makeIngredient('Lactic Acid', 5),
      makeIngredient('Panthenol', 6),
    ];
    const dbMap = new Map([
      ['water', makeDbEntry('Water', [])],
      ['butylene glycol', makeDbEntry('Butylene Glycol', ['hydration'], { category: 'humectant' })],
      ['glycerin', makeDbEntry('Glycerin', ['hydration'], { category: 'humectant' })],
      [
        'glycolic acid',
        makeDbEntry('Glycolic Acid', ['exfoliation', 'brightening'], { category: 'active' }),
      ],
      [
        'salicylic acid',
        makeDbEntry('Salicylic Acid', ['exfoliation', 'anti_acne'], { category: 'active' }),
      ],
      ['lactic acid', makeDbEntry('Lactic Acid', ['exfoliation'], { category: 'active' })],
      ['panthenol', makeDbEntry('Panthenol', ['soothing', 'hydration'], { category: 'soothing' })],
    ]);
    const signal = (name: string, role: ActiveEvidenceSignal['role']): ActiveEvidenceSignal => ({
      name,
      concentrationLabel: '1-3%',
      source: 'inci_position_estimate',
      confidence: 'medium',
      verdict: 'possible_working_range',
      note: '',
      minEffectivePct: 1,
      estimatedPctValue: 2,
      overallEvidenceScore: 18,
      categoryRelevanceScore: 0.9,
      concentrationEvidenceScore: 0.6,
      functionalEvidenceScore: 1,
      prominenceScore: 0.6,
      confidenceComponentScore: 0.64,
      role,
      tier: 'medium',
      lowDoseActive: false,
      dbBacked: true,
      whyIncluded: '',
    });
    const signals = [
      signal('Butylene Glycol', 'core'),
      signal('Glycerin', 'core'),
      signal('Glycolic Acid', 'supportive'),
      signal('Salicylic Acid', 'supportive'),
      signal('Lactic Acid', 'supportive'),
      signal('Panthenol', 'supportive'),
    ];

    const actions = computeProductActions(
      ingredients,
      dbMap,
      (name) => name.toLowerCase(),
      false,
      signals,
    );
    expect(actions[0]?.axis).toBe('exfoliation');
  });

  it('prefers targeted anti-aging action over diffuse barrier noise when active signals are late and mixed', () => {
    const ingredients = [
      makeIngredient('Hydrolyzed Collagen', 4),
      makeIngredient('Sodium Hyaluronate', 13),
      makeIngredient('Allantoin', 17),
      makeIngredient('Bifida Ferment Lysate', 20),
      makeIngredient('Adenosine', 22),
      makeIngredient('Hydrolyzed Elastin', 25),
      makeIngredient('Copper Tripeptide-1', 30),
      makeIngredient('Acetyl Hexapeptide-8', 31),
      makeIngredient('Palmitoyl Pentapeptide-4', 34),
    ];

    const dbMap = new Map([
      [
        'hydrolyzed collagen',
        makeDbEntry('Hydrolyzed Collagen', ['barrier_repair'], { category: 'protein' }),
      ],
      [
        'sodium hyaluronate',
        makeDbEntry('Sodium Hyaluronate', ['hydration'], {
          category: 'humectant',
          minEffectivePct: 0.1,
        }),
      ],
      [
        'allantoin',
        makeDbEntry('Allantoin', ['soothing', 'barrier_repair'], {
          category: 'soothing',
          minEffectivePct: 0.1,
        }),
      ],
      [
        'bifida ferment lysate',
        makeDbEntry('Bifida Ferment Lysate', ['anti_aging', 'barrier_repair', 'soothing'], {
          category: 'active',
        }),
      ],
      ['adenosine', makeDbEntry('Adenosine', ['anti_aging'], { category: 'active' })],
      [
        'hydrolyzed elastin',
        makeDbEntry('Hydrolyzed Elastin', ['anti_aging', 'hydration'], { category: 'active' }),
      ],
      [
        'copper tripeptide-1',
        makeDbEntry('Copper Tripeptide-1', ['anti_aging', 'barrier_repair'], {
          category: 'peptide',
        }),
      ],
      [
        'acetyl hexapeptide-8',
        makeDbEntry('Acetyl Hexapeptide-8', ['anti_aging'], { category: 'peptide' }),
      ],
      [
        'palmitoyl pentapeptide-4',
        makeDbEntry('Palmitoyl Pentapeptide-4', ['anti_aging'], { category: 'peptide' }),
      ],
    ]);

    const activeSignals: ActiveEvidenceSignal[] = [
      {
        name: 'Sodium Hyaluronate',
        concentrationLabel: 'late inci',
        source: 'inci_position_estimate',
        confidence: 'medium',
        verdict: 'possible_working_range',
        note: '',
        minEffectivePct: 0.1,
        estimatedPctValue: 0.12,
        overallEvidenceScore: 19,
        categoryRelevanceScore: 0.7,
        concentrationEvidenceScore: 0.78,
        functionalEvidenceScore: 1,
        prominenceScore: 0.58,
        confidenceComponentScore: 0.64,
        role: 'supportive',
        tier: 'medium',
        lowDoseActive: false,
        dbBacked: true,
        whyIncluded: '',
      },
      {
        name: 'Allantoin',
        concentrationLabel: 'late inci',
        source: 'inci_position_estimate',
        confidence: 'low',
        verdict: 'below_likely_threshold',
        note: '',
        minEffectivePct: 0.1,
        estimatedPctValue: 0.05,
        overallEvidenceScore: 12,
        categoryRelevanceScore: 0.65,
        concentrationEvidenceScore: 0.34,
        functionalEvidenceScore: 1,
        prominenceScore: 0.38,
        confidenceComponentScore: 0.42,
        role: 'weak',
        tier: 'low',
        lowDoseActive: false,
        dbBacked: true,
        whyIncluded: '',
        whyLimited: '',
      },
      {
        name: 'Bifida Ferment Lysate',
        concentrationLabel: 'late inci',
        source: 'inci_position_estimate',
        confidence: 'medium',
        verdict: 'insufficient_data',
        note: '',
        minEffectivePct: null,
        estimatedPctValue: 0.04,
        overallEvidenceScore: 16,
        categoryRelevanceScore: 0.78,
        concentrationEvidenceScore: 0.22,
        functionalEvidenceScore: 0.82,
        prominenceScore: 0.38,
        confidenceComponentScore: 0.64,
        role: 'supportive',
        tier: 'medium',
        lowDoseActive: false,
        dbBacked: true,
        whyIncluded: '',
        whyLimited: '',
      },
      {
        name: 'Adenosine',
        concentrationLabel: 'late inci',
        source: 'inci_position_estimate',
        confidence: 'medium',
        verdict: 'insufficient_data',
        note: '',
        minEffectivePct: null,
        estimatedPctValue: 0.03,
        overallEvidenceScore: 17,
        categoryRelevanceScore: 0.86,
        concentrationEvidenceScore: 0.22,
        functionalEvidenceScore: 0.82,
        prominenceScore: 0.38,
        confidenceComponentScore: 0.64,
        role: 'supportive',
        tier: 'medium',
        lowDoseActive: false,
        dbBacked: true,
        whyIncluded: '',
        whyLimited: '',
      },
      {
        name: 'Hydrolyzed Elastin',
        concentrationLabel: 'trace',
        source: 'inci_position_estimate',
        confidence: 'low',
        verdict: 'insufficient_data',
        note: '',
        minEffectivePct: null,
        estimatedPctValue: 0.02,
        overallEvidenceScore: 10,
        categoryRelevanceScore: 0.74,
        concentrationEvidenceScore: 0.22,
        functionalEvidenceScore: 0.82,
        prominenceScore: 0.22,
        confidenceComponentScore: 0.42,
        role: 'weak',
        tier: 'low',
        lowDoseActive: false,
        dbBacked: true,
        whyIncluded: '',
        whyLimited: '',
      },
      {
        name: 'Copper Tripeptide-1',
        concentrationLabel: 'trace',
        source: 'inci_position_estimate',
        confidence: 'low',
        verdict: 'below_likely_threshold',
        note: '',
        minEffectivePct: null,
        estimatedPctValue: 0.001,
        overallEvidenceScore: 8,
        categoryRelevanceScore: 0.8,
        concentrationEvidenceScore: 0.34,
        functionalEvidenceScore: 0.82,
        prominenceScore: 0.22,
        confidenceComponentScore: 0.42,
        role: 'weak',
        tier: 'low',
        lowDoseActive: true,
        dbBacked: true,
        whyIncluded: '',
        whyLimited: '',
      },
      {
        name: 'Acetyl Hexapeptide-8',
        concentrationLabel: 'trace',
        source: 'inci_position_estimate',
        confidence: 'low',
        verdict: 'below_likely_threshold',
        note: '',
        minEffectivePct: null,
        estimatedPctValue: 0.001,
        overallEvidenceScore: 7,
        categoryRelevanceScore: 0.78,
        concentrationEvidenceScore: 0.34,
        functionalEvidenceScore: 0.82,
        prominenceScore: 0.22,
        confidenceComponentScore: 0.42,
        role: 'trace',
        tier: 'unsupported',
        lowDoseActive: false,
        dbBacked: true,
        whyIncluded: '',
        whyLimited: '',
      },
      {
        name: 'Palmitoyl Pentapeptide-4',
        concentrationLabel: 'trace',
        source: 'inci_position_estimate',
        confidence: 'low',
        verdict: 'below_likely_threshold',
        note: '',
        minEffectivePct: null,
        estimatedPctValue: 0.001,
        overallEvidenceScore: 7,
        categoryRelevanceScore: 0.78,
        concentrationEvidenceScore: 0.34,
        functionalEvidenceScore: 0.82,
        prominenceScore: 0.22,
        confidenceComponentScore: 0.42,
        role: 'trace',
        tier: 'unsupported',
        lowDoseActive: false,
        dbBacked: true,
        whyIncluded: '',
        whyLimited: '',
      },
    ];

    const actions = computeProductActions(
      ingredients,
      dbMap,
      (name) => name.toLowerCase(),
      false,
      activeSignals,
    );

    expect(actions[0]?.axis).toBe('anti_aging');
    expect(actions.find((action) => action.axis === 'anti_aging')?.weight).toBeGreaterThan(
      actions.find((action) => action.axis === 'barrier')?.weight ?? 0,
    );
  });
});

describe('productActions — функциональные агенты без active-сигнала', () => {
  it('мицеллярный ПАВ даёт ось «Очищение» в signal-driven режиме', () => {
    const ingredients = [
      makeIngredient('Aqua', 0),
      makeIngredient('Peg-6 Caprylic/Capric Glycerides', 1),
      makeIngredient('Glycerin', 2),
    ];
    const dbMap = new Map([
      ['aqua', makeDbEntry('Aqua', [])],
      [
        'peg-6 caprylic/capric glycerides',
        makeDbEntry('PEG-6 Caprylic/Capric Glycerides', ['cleansing'], {
          category: 'surfactant',
        }),
      ],
      ['glycerin', makeDbEntry('Glycerin', ['humectant'], { category: 'humectant' })],
    ]);
    const activeSignals: ActiveEvidenceSignal[] = [
      {
        name: 'Glycerin',
        concentrationLabel: 'working dose',
        source: 'inci_position_estimate',
        confidence: 'medium',
        verdict: 'above_effective_threshold',
        note: '',
        minEffectivePct: 2,
        estimatedPctValue: 3,
        overallEvidenceScore: 20,
        categoryRelevanceScore: 0.8,
        concentrationEvidenceScore: 0.8,
        functionalEvidenceScore: 1,
        prominenceScore: 0.7,
        confidenceComponentScore: 0.65,
        role: 'core',
        tier: 'high',
        lowDoseActive: false,
        dbBacked: true,
        whyIncluded: '',
        whyLimited: '',
      },
    ];

    const actions = computeProductActions(
      ingredients,
      dbMap,
      (name) => name.toLowerCase(),
      false,
      activeSignals,
    );

    const cleansing = actions.find((action) => (action.axis as string) === 'cleansing');
    expect(cleansing).toBeDefined();
    expect(cleansing?.weight).toBeGreaterThan(0);
  });
});
