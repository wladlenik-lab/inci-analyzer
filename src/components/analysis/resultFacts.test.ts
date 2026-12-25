import { describe, expect, it } from 'vitest';
import type { ActiveEvidenceSignal, AnalysisResult } from '../../types';
import type { NarrativeModel } from '../../services/narrative';
import { buildFormulaFacts, summarizeFormulaComposition } from './resultFacts';
import { collectFormulaCitations } from '../../data/regulatoryCitations';

const baseNarrative = {
  personal: {
    goal: 'Увлажнение',
    goalTone: 'normal',
    pregnancy: 'Ограничений не найдено',
    pregnancyTone: 'ok',
    sensitive: 'Известных нюансов нет',
    sensitiveTone: 'ok',
  },
  attention: [],
} as unknown as NarrativeModel;

function makeAnalysis(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    id: 'test-1',
    date: '2026-12-21',
    productType: 'serum',
    productTypeRu: 'Сыворотка',
    rawComposition: 'Aqua, Glycerin, Niacinamide',
    overallScore: 8,
    algorithmVerdict: '',
    ingredients: [
      {
        name: 'Aqua',
        rating: 'good',
        functions: ['solvent'],
        concentration: '',
        isMarketing: false,
        position: 0,
      },
      {
        name: 'Glycerin',
        rating: 'good',
        functions: ['humectant'],
        concentration: '',
        isMarketing: false,
        position: 1,
      },
      {
        name: 'Niacinamide',
        rating: 'good',
        functions: ['brightening'],
        concentration: '5%',
        isMarketing: false,
        position: 2,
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
    ...overrides,
  } as AnalysisResult;
}

describe('resultFacts & regulatoryCitations', () => {
  it('separates working actives from base & texture ingredients', () => {
    const analysis = makeAnalysis({
      concentrationAnalysis: {
        detected: [],
        keyActives: [],
        confidenceScore: 0.9,
        activeSignals: [
          {
            name: 'Niacinamide',
            concentrationLabel: '5%',
            verdict: 'above_effective_threshold',
            overallEvidenceScore: 28,
            role: 'core',
          } as unknown as ActiveEvidenceSignal,
        ],
      },
      marketingIngredients: ['Centella Asiatica Extract'],
    });
    const split = summarizeFormulaComposition(analysis);
    expect(split.workingActives).toEqual(['Niacinamide (5%)']);
    expect(split.traceActives).toEqual(['Centella Asiatica Extract']);
    expect(split.baseCount).toBe(1);

    const facts = buildFormulaFacts(analysis, baseNarrative, 'ru');
    expect(facts.length).toBeGreaterThanOrEqual(2);
    expect(facts[0].id).toBe('key-actives');
    expect(facts[0].body).toContain('Niacinamide');
    expect(facts[1].id).toBe('tolerance-clean');
    // Parser telemetry ("Распознано X из Y", "не лабораторный тест") stays out of Hero
    expect(facts.some((f) => f.id === 'transparency')).toBe(false);
  });

  it('surfaces EU Annex II prohibited stop-fact and EUR-Lex link first', () => {
    const analysis = makeAnalysis({
      prohibited: ['Hydroquinone'],
      ingredients: [
        {
          name: 'Aqua',
          rating: 'good',
          functions: [],
          concentration: '',
          isMarketing: false,
          position: 0,
        },
        {
          name: 'Hydroquinone',
          rating: 'bad',
          functions: ['brightening'],
          concentration: '',
          isMarketing: false,
          position: 1,
          prohibited: true,
        },
        {
          name: 'Limonene',
          rating: 'warning',
          functions: ['fragrance'],
          concentration: '',
          isMarketing: false,
          position: 2,
        },
      ],
    });
    const facts = buildFormulaFacts(analysis, baseNarrative, 'en');
    expect(facts[0].id).toBe('prohibited');
    expect(facts[0].tone).toBe('danger');
    expect(facts[0].body).toContain('Hydroquinone');

    const refs = collectFormulaCitations(analysis);
    expect(refs.length).toBe(2);
    expect(refs[0].ingredientName).toBe('Hydroquinone');
    expect(refs[0].authority).toBe('EU_ANNEX_II');
    expect(refs[0].url).toContain('eur-lex.europa.eu');
    expect(refs[1].ingredientName).toBe('Limonene');
  });

  it('reports UV filter generations cleanly and does not substring-match innocent ingredients', () => {
    const analysis = makeAnalysis({
      productType: 'spf',
      ingredients: [
        {
          name: 'Aqua',
          rating: 'good',
          functions: [],
          concentration: '',
          isMarketing: false,
          position: 0,
        },
        {
          name: 'Polyquaternium-15',
          rating: 'good',
          functions: [],
          concentration: '',
          isMarketing: false,
          position: 1,
        },
        {
          name: 'Retinol',
          rating: 'good',
          functions: ['anti_aging'],
          concentration: '0.2%',
          isMarketing: false,
          position: 2,
        },
      ],
      uvProtection: {
        hasUVFilters: true,
        filters: [
          {
            name: 'Uvinul A Plus',
            generation: 3,
            type: 'chemical',
            uvb: false,
            uva: true,
            stable: true,
            reefSafe: true,
            endocrineRisk: false,
          },
          {
            name: 'Homosalate',
            generation: 1,
            type: 'chemical',
            uvb: true,
            uva: false,
            stable: true,
            reefSafe: false,
            endocrineRisk: true,
          },
        ],
        coverage: 'broad_spectrum',
        stability: 'stable',
        hasMineral: false,
        hasChemical: true,
        badFilters: ['Homosalate'],
        summary: '',
      },
    });
    const split = summarizeFormulaComposition(analysis);
    expect(split.uvSummary?.modernCount).toBe(1);
    expect(split.uvSummary?.legacyCount).toBe(1);

    const facts = buildFormulaFacts(analysis, baseNarrative, 'ru');
    expect(facts[0].id).toBe('uv-filters');
    expect(facts[0].title).toContain('новых: 1');

    const refs = collectFormulaCitations(analysis);
    expect(refs.map((r) => r.ingredientName)).toEqual(['Retinol']);
    expect(refs[0].code).toContain('2024/996');
  });
});
