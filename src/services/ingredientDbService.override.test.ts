/**
 * ingredientDbService — custom-override (Волна 3).
 * Проверяет, что журнал знаний (ingredient_knowledge_custom) работает как
 * field-level OVERRIDE поверх COSING с единым приоритетом, а не только как
 * gap-fill для новых имён.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockSelect = vi.fn();
vi.mock('../lib/supabase', () => ({
  supabase: { from: () => ({ select: mockSelect }) },
}));

vi.mock('./cosingResolver', () => ({
  resolveIngredients: vi.fn(() => new Map()),
  resolveIngredientsByNames: vi.fn(async () => new Map()),
  searchIngredientFuzzy: vi.fn(async () => []),
  findIngredientByName: vi.fn(async () => null),
  advancedSearchIngredients: vi.fn(async () => []),
  clearCache: vi.fn(),
  initializeIngredientsCache: vi.fn(),
  adoptIngredientsCache: vi.fn(),
}));

import {
  loadCustomKnowledge,
  resolveIngredientsByNamesSync,
  invalidateCustomKnowledgeCache,
} from './ingredientDbService';
import { resolveIngredients as cosingResolveSync } from './cosingResolver';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';

const cosingNiacinamide = {
  name: 'Niacinamide',
  aliases: [],
  category: 'active',
  rating: 'good',
  pregnancySafe: true,
  comedogenic: 0,
  functions: ['brightening', 'barrier_repair'],
  conflicts: [],
  synergies: [],
  skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
  uvFilterGeneration: null,
  minEffectivePct: null,
  maxSafePct: null,
  typicalConcentration: '5%',
  fungalAcneSafe: null,
  endocrineDisruptor: null,
  carcinogenFlag: null,
  allergenFlag: null,
  description: 'COSING description',
  notes: '',
  source: 'cosing',
  tier: 2,
  verified: false,
  evidenceTier: 'registry_only',
} as IngredientDBEntry;

describe('custom knowledge override (Волна 3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invalidateCustomKnowledgeCache();
  });

  it('переопределяет заданные поля, но НЕ выдаёт публикацию без источника за экспертную', async () => {
    mockSelect.mockResolvedValue({
      data: [{ name: 'niacinamide', data: { pregnancySafe: false, comedogenic: 3 } }],
    });
    await loadCustomKnowledge();
    (cosingResolveSync as any).mockReturnValue(new Map([['niacinamide', cosingNiacinamide]]));

    const result = resolveIngredientsByNamesSync(['Niacinamide']);
    const entry = result.get('niacinamide');

    expect(entry?.pregnancySafe).toBe(false); // custom override
    expect(entry?.comedogenic).toBe(3); // custom override
    // Значение применено, а бейдж «подтверждено экспертом» — нет. Инвариант
    // `verified ⟺ expert` важнее удобства: раньше любой тап «Сохранить»
    // (хоть с пустой формой) ставил expert всем пользователям.
    expect(entry?.evidenceTier).toBe('registry_only');
    expect(entry?.verified).toBe(false);
    expect(entry?.name).toBe('Niacinamide'); // COSING-имя сохранено
    // Незаполненные в custom поля остаются из COSING:
    expect(entry?.functions).toEqual(['brightening', 'barrier_repair']);
    expect(entry?.typicalConcentration).toBe('5%');
  });

  it('публикация с источником — экспертная, и provenance доезжает до записи', async () => {
    mockSelect.mockResolvedValue({
      data: [
        {
          name: 'niacinamide',
          data: {
            pregnancySafe: false,
            source: 'SCCS/1625/21 — opinion on niacinamide',
            evidenceGrade: 'A',
            lastReviewed: '2026-09-01',
          },
        },
      ],
    });
    await loadCustomKnowledge();
    (cosingResolveSync as any).mockReturnValue(new Map([['niacinamide', cosingNiacinamide]]));

    const entry = resolveIngredientsByNamesSync(['Niacinamide']).get('niacinamide');
    expect(entry?.evidenceTier).toBe('expert');
    expect(entry?.verified).toBe(true);
    expect(entry?.provenance?.source).toContain('SCCS');
    expect(entry?.provenance?.evidenceGrade).toBe('A');
  });

  it('применяет рейтинг, bestFor и структурированные взаимодействия с причинами', async () => {
    mockSelect.mockResolvedValue({
      data: [
        {
          name: 'niacinamide',
          data: {
            rating: 'warning',
            bestFor: ['acne', 'dullness'],
            conflicts: [{ with: 'ascorbic acid', reason: 'нет доказательств', severity: 'low' }],
            synergies: [{ with: 'zinc pca', reason: 'барьер' }],
            workingConcentrations: { min: 2, max: 10, typical: '4–5%' },
          },
        },
      ],
    });
    await loadCustomKnowledge();
    (cosingResolveSync as any).mockReturnValue(new Map([['niacinamide', cosingNiacinamide]]));

    const entry = resolveIngredientsByNamesSync(['Niacinamide']).get('niacinamide');
    // Раньше эти поля не читал никто: форма писала их в БД мёртвым грузом.
    expect(entry?.rating).toBe('warning');
    expect(entry?.bestFor).toEqual(['acne', 'dullness']);
    expect(entry?.minEffectivePct).toBe(2);
    expect(entry?.maxSafePct).toBe(10);
    // Причина и тяжесть сохраняются, а не схлопываются в голое имя.
    expect(entry?.interactions?.conflicts[0]).toMatchObject({
      with: 'ascorbic acid',
      reason: 'нет доказательств',
      severity: 'low',
    });
    expect(entry?.interactions?.synergies[0]?.reason).toBe('барьер');
  });

  it('создаёт запись из журнала знаний, если COSING её не знает', async () => {
    mockSelect.mockResolvedValue({
      data: [{ name: 'novel peptide x', data: { pregnancySafe: true } }],
    });
    await loadCustomKnowledge();
    (cosingResolveSync as any).mockReturnValue(new Map());

    const result = resolveIngredientsByNamesSync(['Novel Peptide X']);
    const entry = result.get('novel peptide x');

    expect(entry?.pregnancySafe).toBe(true);
    expect(entry?.source).toBe('custom-overlay');
    // Без источника созданная запись остаётся непроверенной.
    expect(entry?.evidenceTier).toBe('registry_only');
    expect(entry?.verified).toBe(false);
  });

  it('созданная с источником запись получает экспертный бейдж', async () => {
    mockSelect.mockResolvedValue({
      data: [{ name: 'novel peptide y', data: { pregnancySafe: true, source: 'CIR 2025' } }],
    });
    await loadCustomKnowledge();
    (cosingResolveSync as any).mockReturnValue(new Map());

    const entry = resolveIngredientsByNamesSync(['Novel Peptide Y']).get('novel peptide y');
    expect(entry?.evidenceTier).toBe('expert');
    expect(entry?.verified).toBe(true);
  });

  it('без custom-слоя возвращает чистый COSING (offline-фолбэк)', () => {
    (cosingResolveSync as any).mockReturnValue(new Map([['niacinamide', cosingNiacinamide]]));
    const result = resolveIngredientsByNamesSync(['Niacinamide']);
    expect(result.get('niacinamide')?.pregnancySafe).toBe(true);
    expect(result.get('niacinamide')?.evidenceTier).toBe('registry_only');
  });
});
