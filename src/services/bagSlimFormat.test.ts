/**
 * Тесты bagSlimFormat: slim-формат синхронизации косметички (H2).
 */

import { describe, it, expect, vi } from 'vitest';
import type { CosmeticBagItem, RoutineScenario } from '../types';
import {
  slimBagItemForSync,
  slimBagForSync,
  slimScenariosForSync,
  parseMissingIngredients,
  withIngredients,
} from './bagSlimFormat';

vi.mock('./localAnalysisService', () => ({
  parseRawCompositionLocally: vi.fn(async (raw: string) => ({
    ingredients: raw.split(', ').map((name, i) => ({
      name,
      rating: 'good',
      functions: [],
      concentration: '',
      isMarketing: false,
      position: i + 1,
    })),
    summary: { total: 2, known: 2 },
  })),
}));

function fullItem(): CosmeticBagItem {
  return {
    id: 'a',
    name: 'Serum',
    productType: 'serum',
    ingredients: [
      {
        name: 'Niacinamide',
        rating: 'good',
        functions: [],
        concentration: '5%',
        isMarketing: false,
        position: 1,
      },
    ],
    rawComposition: 'Niacinamide, Glycerin',
    addedAt: '2026-01-01T00:00:00.000Z',
    timeOfDay: 'pm',
  };
}

describe('slimBagItemForSync', () => {
  it('strips ingredients when rawComposition present', () => {
    const slim = slimBagItemForSync(fullItem()) as unknown as Record<string, unknown>;
    expect(slim.ingredients).toBeUndefined();
    expect(slim.rawComposition).toBe('Niacinamide, Glycerin');
    expect(slim.name).toBe('Serum');
  });

  it('keeps ingredients for legacy items without rawComposition', () => {
    const legacy = { ...fullItem(), rawComposition: undefined };
    const slim = slimBagItemForSync(legacy) as unknown as Record<string, unknown>;
    expect(Array.isArray(slim.ingredients)).toBe(true);
  });

  it('does not mutate the source item', () => {
    const item = fullItem();
    slimBagItemForSync(item);
    expect(item.ingredients).toHaveLength(1);
  });
});

describe('slimScenariosForSync', () => {
  it('slims nested card items', () => {
    const scenario: RoutineScenario = {
      id: 's1',
      name: 'Основная',
      items: [fullItem()],
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const [slim] = slimScenariosForSync([scenario]);
    expect((slim.items[0] as unknown as Record<string, unknown>).ingredients).toBeUndefined();
    // исходный сценарий не тронут
    expect(scenario.items[0].ingredients).toHaveLength(1);
  });
});

describe('досчёт состава после синхронизации', () => {
  const names = (item: CosmeticBagItem) => item.ingredients.map((entry) => entry.name);

  it('считает ингредиенты для средств, пришедших без разбора', async () => {
    const slim = slimBagForSync([fullItem()])!;
    const [item] = withIngredients(slim, await parseMissingIngredients(slim));
    expect(names(item)).toEqual(['Niacinamide', 'Glycerin']);
  });

  it('возвращает тот же массив, если считать нечего', async () => {
    const full = [fullItem()];
    const legacy = [{ ...fullItem(), rawComposition: undefined, ingredients: [] }];
    expect(withIngredients(full, await parseMissingIngredients(full))).toBe(full);
    expect(withIngredients(legacy, await parseMissingIngredients(legacy))).toBe(legacy);
  });

  it('не трогает средство, состав которого исправили во время расчёта', async () => {
    const slim = slimBagForSync([fullItem()])!;
    const parsed = await parseMissingIngredients(slim);
    const edited = [{ ...slim[0], rawComposition: 'Aqua, Retinol' }];
    expect(withIngredients(edited, parsed)).toBe(edited);
  });
});
