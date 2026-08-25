/**
 * Тесты bagSlimFormat: slim-формат синхронизации косметички (H2).
 */

import { describe, it, expect, vi } from 'vitest';
import type { CosmeticBagItem, RoutineScenario } from '../types';
import {
  slimBagItemForSync,
  slimBagForSync,
  slimScenariosForSync,
  rehydrateBagItems,
  rehydrateScenarios,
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

describe('rehydrateBagItems', () => {
  it('recomputes ingredients from rawComposition for slim items', async () => {
    const slim = slimBagForSync([fullItem()])!;
    const re = await rehydrateBagItems(slim);
    expect(re).not.toBe(slim);
    expect(re[0].ingredients.map((i) => i.name)).toEqual(['Niacinamide', 'Glycerin']);
  });

  it('returns same reference when nothing to rehydrate', async () => {
    const full = [fullItem()];
    const re = await rehydrateBagItems(full);
    expect(re).toBe(full);
  });

  it('leaves legacy items (no rawComposition) untouched', async () => {
    const legacy = [{ ...fullItem(), rawComposition: undefined, ingredients: [] }];
    const re = await rehydrateBagItems(legacy);
    expect(re).toBe(legacy);
  });
});

describe('rehydrateScenarios', () => {
  it('returns same reference when all items are full', async () => {
    const scenarios: RoutineScenario[] = [
      {
        id: 's1',
        name: 'Основная',
        items: [fullItem()],
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    expect(await rehydrateScenarios(scenarios)).toBe(scenarios);
  });

  it('rehydrates slim card items', async () => {
    const scenarios: RoutineScenario[] = [
      {
        id: 's1',
        name: 'Основная',
        items: slimBagForSync([fullItem()])!,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    const re = await rehydrateScenarios(scenarios);
    expect(re).not.toBe(scenarios);
    expect(re[0].items[0].ingredients.map((i) => i.name)).toEqual(['Niacinamide', 'Glycerin']);
  });
});
