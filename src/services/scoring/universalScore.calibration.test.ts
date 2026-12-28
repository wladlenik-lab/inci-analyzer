/**
 * universalScore.calibration.test.ts — регрессия калибровки фазы 14 (шаг 14-4).
 *
 * Фиксирует два правила, введённые при калибровке на реальных продуктах
 * (Bioderma/A'pieu, см. docs/calibration-2026-08.md):
 *   1. составные слэш-имена INCI («Caprylic/Capric Triglyceride») не
 *      обрезаются до первого синонима, в отличие от списков-синонимов
 *      («Aqua/Water/Eau» → «aqua»);
 *   2. бонус «чистой мягкой формулы»: ноль штрафных сигналов + богатая
 *      база поддержки → +8, чтобы минималистичные аптечные формулы не
 *      застревали внизу шкалы без «hero»-активов.
 */
import { describe, it, expect } from 'vitest';
import { normalizeIngredientName } from '../../data/ingestRegistry';
import { computeUniversalOverallScoreBreakdown } from './universalScore';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';

function makeEntry(partial: Partial<IngredientDBEntry>): IngredientDBEntry {
  return {
    id: partial.name?.toLowerCase() || '',
    name: partial.name || '',
    aliases: [],
    category: (partial.category || 'other') as any,
    rating: (partial.rating || 'good') as any,
    pregnancySafe: partial.pregnancySafe ?? null,
    comedogenic: partial.comedogenic ?? null,
    functions: partial.functions || [],
    conflicts: [],
    synergies: [],
    skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
    uvFilterGeneration: null,
    minEffectivePct: null,
    maxSafePct: null,
    typicalConcentration: '',
    notes: '',
    fungalAcneSafe: null,
    endocrineDisruptor: null,
    carcinogenFlag: null,
    allergenFlag: null,
    source: 'mock',
    tier: 2,
    verified: true,
    description: '',
    ...partial,
  } as IngredientDBEntry;
}

describe('Калибровка 14-4: нормализация слэш-имён INCI', () => {
  it('сохраняет составные химические имена (триглицериды/глицериды/кроссполимеры)', () => {
    expect(normalizeIngredientName('Caprylic/Capric Triglyceride')).toBe(
      'caprylic/capric triglyceride',
    );
    expect(normalizeIngredientName('PEG-6 Caprylic/Capric Glycerides')).toBe(
      'peg-6 caprylic/capric glycerides',
    );
    expect(normalizeIngredientName('Vinyl Dimethicone/Methicone Silsesquioxane Crosspolymer')).toBe(
      'vinyl dimethicone/methicone silsesquioxane crosspolymer',
    );
  });

  it('по-прежнему сводит списки синонимов к первому имени', () => {
    expect(normalizeIngredientName('Aqua/Water/Eau')).toBe('aqua');
    expect(normalizeIngredientName('Butyrospermum Parkii Butter/Shea Butter')).toBe(
      'butyrospermum parkii butter',
    );
  });

  it('сохраняет имена с числовыми долями вокруг слэша', () => {
    expect(normalizeIngredientName('PEG/PPG-18/18 Dimethicone')).toBe('peg/ppg-18/18 dimethicone');
  });
});

describe('Калибровка 14-4: бонус «чистой мягкой формулы»', () => {
  const dbMap = new Map<string, IngredientDBEntry>([
    ['water', makeEntry({ name: 'Water', category: 'other' })],
    ['glycerin', makeEntry({ name: 'Glycerin', category: 'humectant' })],
    ['butylene glycol', makeEntry({ name: 'Butylene Glycol', category: 'humectant' })],
    ['panthenol', makeEntry({ name: 'Panthenol', category: 'soothing' })],
    ['fragrance', makeEntry({ name: 'Fragrance', category: 'fragrance' })],
  ]);

  const ing = (name: string, position: number) => ({ name, position, isMarketing: false }) as any;

  it('даёт +8 мягкой формуле без единого штрафного сигнала', () => {
    const result = computeUniversalOverallScoreBreakdown(
      [ing('Water', 0), ing('Glycerin', 1), ing('Butylene Glycol', 2), ing('Panthenol', 3)],
      dbMap,
    );
    expect(result.parts.gentle).toBe(8);
  });

  it('не даёт бонус формуле с отдушкой', () => {
    const result = computeUniversalOverallScoreBreakdown(
      [
        ing('Water', 0),
        ing('Glycerin', 1),
        ing('Butylene Glycol', 2),
        ing('Panthenol', 3),
        ing('Fragrance', 4),
      ],
      dbMap,
    );
    expect(result.parts.gentle).toBe(0);
    expect(result.parts.irritants).toBeLessThan(0);
  });
});

describe('Гидролизованные ингредиенты: протеин — только настоящий протеин', () => {
  const dbMap = new Map<string, IngredientDBEntry>([
    ['water', makeEntry({ name: 'Water', category: 'other' })],
    ['glycerin', makeEntry({ name: 'Glycerin', category: 'humectant' })],
    [
      'hydrolyzed hyaluronic acid',
      makeEntry({ name: 'Hydrolyzed Hyaluronic Acid', category: 'humectant' }),
    ],
    ['sodium hyaluronate', makeEntry({ name: 'Sodium Hyaluronate', category: 'humectant' })],
    [
      'hydrolyzed wheat protein',
      makeEntry({ name: 'Hydrolyzed Wheat Protein', category: 'protein' }),
    ],
  ]);
  const ing = (name: string, position: number) => ({ name, position, isMarketing: false }) as any;

  it('гиалуроновая кислота в гидролизате не даёт протеиновый барьер', () => {
    const result = computeUniversalOverallScoreBreakdown(
      [
        ing('Water', 0),
        ing('Glycerin', 1),
        ing('Hydrolyzed Hyaluronic Acid', 2),
        ing('Sodium Hyaluronate', 3),
      ],
      dbMap,
    );
    expect(result.parts.barrier).toBe(0);
  });

  it('гидролизованный пшеничный протеин даёт протеиновый бонус', () => {
    const result = computeUniversalOverallScoreBreakdown(
      [ing('Water', 0), ing('Glycerin', 1), ing('Hydrolyzed Wheat Protein', 2)],
      dbMap,
    );
    expect(result.parts.barrier).toBeGreaterThanOrEqual(6);
  });
});

describe('Моющая система (mildSystem): не даёт бонус санскринам и диспергаторам в хвосте', () => {
  const dbMap = new Map<string, IngredientDBEntry>([
    ['water', makeEntry({ name: 'Water', category: 'other' })],
    ['glycerin', makeEntry({ name: 'Glycerin', category: 'humectant' })],
    [
      'ethylhexyl triazone',
      makeEntry({
        name: 'Ethylhexyl Triazone',
        category: 'uv_filter',
        functions: ['uv_protection'],
      }),
    ],
    [
      'diethylamino hydroxybenzoyl hexyl benzoate',
      makeEntry({
        name: 'Diethylamino Hydroxybenzoyl Hexyl Benzoate',
        category: 'uv_filter',
        functions: ['uv_protection'],
      }),
    ],
    ['decyl glucoside', makeEntry({ name: 'Decyl Glucoside', category: 'surfactant' })],
  ]);
  const ing = (name: string, position: number) => ({ name, position, isMarketing: false }) as any;

  it('не даёт mildSystem=8 санскрину с Decyl Glucoside при наличии UV-фильтров', () => {
    const result = computeUniversalOverallScoreBreakdown(
      [
        ing('Water', 0),
        ing('Glycerin', 1),
        ing('Ethylhexyl Triazone', 2),
        ing('Diethylamino Hydroxybenzoyl Hexyl Benzoate', 3),
        ing('Decyl Glucoside', 4),
      ],
      dbMap,
      { productType: 'universal' },
    );
    expect(result.parts.uv).toBeGreaterThan(0);
    expect(result.parts.mildSystem).toBe(0);
  });

  it('не даёт mildSystem=8 при productType="spf" даже без распознанных UV-фильтров', () => {
    const result = computeUniversalOverallScoreBreakdown(
      [ing('Water', 0), ing('Decyl Glucoside', 1), ing('Glycerin', 2)],
      dbMap,
      { productType: 'spf' },
    );
    expect(result.parts.mildSystem).toBe(0);
  });

  it('не даёт mildSystem=8 leave-on крему с эмульгатором Decyl Glucoside в хвосте (позиция > 5)', () => {
    const result = computeUniversalOverallScoreBreakdown(
      [
        ing('Water', 0),
        ing('Glycerin', 1),
        ing('Glycerin', 2),
        ing('Glycerin', 3),
        ing('Glycerin', 4),
        ing('Glycerin', 5),
        ing('Decyl Glucoside', 6),
      ],
      dbMap,
      { productType: 'cream' },
    );
    expect(result.parts.mildSystem).toBe(0);
  });

  it('сохраняет mildSystem=8 для мягкого очищающего средства', () => {
    const result = computeUniversalOverallScoreBreakdown(
      [ing('Water', 0), ing('Decyl Glucoside', 1), ing('Glycerin', 2)],
      dbMap,
      { productType: 'cleanser' },
    );
    expect(result.parts.mildSystem).toBe(8);
  });
});
