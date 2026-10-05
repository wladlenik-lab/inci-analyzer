import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import {
  useRoutinePlan,
  getRoutinePlanCached,
  computePlanCacheKey,
  clearRoutinePlanCache,
  routinePlanCache,
  MAX_PLAN_CACHE_SIZE,
} from './useRoutinePlan';
import type { PlanCacheKeyInput } from './useRoutinePlan';
import type { RoutinePlan } from '../services/routine';

const h = vi.hoisted(() => ({
  buildRoutinePlan: vi.fn(),
  getUvIndex: vi.fn(),
}));

const state = {
  scenarios: [
    {
      id: 's1',
      name: 'Main',
      items: [
        {
          id: '1',
          name: 'Cleanser',
          productType: 'cleanser',
          ingredients: [],
          addedAt: '2024-01-01',
          timeOfDay: 'am',
        },
      ],
      createdAt: '',
      goals: ['hydration'],
      manualOverrides: {},
    },
  ],
  activeScenarioId: 's1',
  cosmeticBag: [] as unknown[],
  pregnancy: false,
  sensitivity: 'low' as const,
  skinType: 'normal' as const,
  allergies: [] as string[],
};

vi.mock('../store', () => ({
  useAppStore: Object.assign(() => state, { getState: () => state }),
}));
vi.mock('../services/routine', () => ({ buildRoutinePlan: h.buildRoutinePlan }));
vi.mock('../services/hair/weatherService', () => ({ getUvIndex: h.getUvIndex }));

const planFixture: RoutinePlan = {
  am: [],
  pm: [],
  weekly: [],
  warnings: [{ key: 'cosmeticBag.mentor.spfDailyReminder', params: { uv: 4 }, severity: 'info' }],
  tips: [],
};

const baseKeyInput = (): PlanCacheKeyInput => ({
  items: [
    {
      id: '1',
      name: 'Cleanser',
      productType: 'cleanser',
      ingredients: [],
      addedAt: '2024-01-01',
      timeOfDay: 'am',
    },
  ] as PlanCacheKeyInput['items'],
  goals: ['hydration'],
  overrides: {},
  pregnancy: false,
  sensitivity: 'low',
  skinType: 'normal',
  allergies: [],
  uvValue: 4,
  uvEstimated: false,
});

describe('computePlanCacheKey', () => {
  it('is deterministic and order-independent for items/goals', () => {
    const a = baseKeyInput();
    const b = baseKeyInput();
    b.items = [...b.items].reverse();
    expect(computePlanCacheKey(a)).toBe(computePlanCacheKey(b));
  });

  it('changes when goals, overrides or profile differ', () => {
    const a = baseKeyInput();
    const withGoals = { ...baseKeyInput(), goals: ['acne'] as PlanCacheKeyInput['goals'] };
    const withOverride = { ...baseKeyInput(), overrides: { 'am:spf': '9' } };
    const withPregnancy = { ...baseKeyInput(), pregnancy: true };
    expect(computePlanCacheKey(withGoals)).not.toBe(computePlanCacheKey(a));
    expect(computePlanCacheKey(withOverride)).not.toBe(computePlanCacheKey(a));
    expect(computePlanCacheKey(withPregnancy)).not.toBe(computePlanCacheKey(a));
  });

  it('buckets UV value (low <= 2 / high) instead of rounding, and honours the estimated flag', () => {
    // Math.round пересекал порог SPF-стража: 1.6 и 2.4 давали один ключ.
    const lowA = { ...baseKeyInput(), uvValue: 1.4 };
    const lowB = { ...baseKeyInput(), uvValue: 1.9 };
    const highA = { ...baseKeyInput(), uvValue: 2.4 };
    const highB = { ...baseKeyInput(), uvValue: 4.6 };
    const est = { ...baseKeyInput(), uvValue: 1.4, uvEstimated: true };
    expect(computePlanCacheKey(lowA)).toBe(computePlanCacheKey(lowB));
    expect(computePlanCacheKey(highA)).toBe(computePlanCacheKey(highB));
    expect(computePlanCacheKey(lowA)).not.toBe(computePlanCacheKey(highA));
    expect(computePlanCacheKey(lowA)).not.toBe(computePlanCacheKey(est));
  });

  it('changes when item content (name/productType/rawComposition/ingredients) changes', () => {
    const base = baseKeyInput();
    const item = base.items[0] as any;
    const renamed = { ...base, items: [{ ...item, name: 'Other Cleanser' }] };
    const retyped = { ...base, items: [{ ...item, productType: 'toner' }] };
    const reComposed = { ...base, items: [{ ...item, rawComposition: 'Water, Glycerin' }] };
    const reIngredients = {
      ...base,
      items: [{ ...item, ingredients: [{ name: 'Glycerin' }] }],
    };
    const key = computePlanCacheKey(base);
    expect(computePlanCacheKey(renamed)).not.toBe(key);
    expect(computePlanCacheKey(retyped)).not.toBe(key);
    expect(computePlanCacheKey(reComposed)).not.toBe(key);
    expect(computePlanCacheKey(reIngredients)).not.toBe(key);
  });
});

describe('getRoutinePlanCached (module-level cache)', () => {
  beforeEach(() => {
    clearRoutinePlanCache();
    vi.clearAllMocks();
    h.buildRoutinePlan.mockReturnValue(planFixture);
  });

  it('computes once for identical inputs (cache hit)', () => {
    const input = baseKeyInput();
    const p1 = getRoutinePlanCached(input, { value: 4, estimated: false });
    const p2 = getRoutinePlanCached(baseKeyInput(), { value: 4, estimated: false });
    expect(h.buildRoutinePlan).toHaveBeenCalledTimes(1);
    expect(p1).toBe(p2);
  });

  it('recomputes when content hash changes', () => {
    getRoutinePlanCached(baseKeyInput(), { value: 4, estimated: false });
    getRoutinePlanCached({ ...baseKeyInput(), goals: ['acne'] }, { value: 4, estimated: false });
    expect(h.buildRoutinePlan).toHaveBeenCalledTimes(2);
  });

  it('evicts oldest entries beyond the limit (~8)', () => {
    // UV теперь бакетизируется (low/high), поэтому разные ключи
    // создаём контентом элементов, а не uvValue.
    for (let i = 0; i < 12; i++) {
      const input = baseKeyInput();
      input.items = [{ ...(input.items[0] as any), id: String(i), name: `Cleanser ${i}` }];
      getRoutinePlanCached(input, { value: 4, estimated: false });
    }
    expect(routinePlanCache.size).toBeLessThanOrEqual(MAX_PLAN_CACHE_SIZE);
    expect(routinePlanCache.size).toBe(MAX_PLAN_CACHE_SIZE);
  });
});

describe('useRoutinePlan', () => {
  beforeEach(() => {
    clearRoutinePlanCache();
    vi.clearAllMocks();
    h.buildRoutinePlan.mockReturnValue(planFixture);
    h.getUvIndex.mockResolvedValue({ value: 4, estimated: false });
  });

  it('builds the plan from the active card and UV, exposing loading flag', async () => {
    const { result } = renderHook(() => useRoutinePlan());

    // Синхронно доступен план (с uv=null), UV ещё грузится
    expect(result.current.plan).toBeTruthy();
    expect(h.buildRoutinePlan).toHaveBeenCalledWith(
      expect.objectContaining({ goals: ['hydration'], uv: null }),
    );

    await waitFor(() => {
      expect(result.current.uvLoading).toBe(false);
    });
    expect(result.current.uv).toEqual({ value: 4, estimated: false });
    // После загрузки UV план пересобран с реальным значением
    expect(h.buildRoutinePlan).toHaveBeenCalledWith(
      expect.objectContaining({ uv: { value: 4, estimated: false } }),
    );
  });

  it('survives UV fetch failure (plan stays available)', async () => {
    h.getUvIndex.mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useRoutinePlan());
    await waitFor(() => {
      expect(result.current.uvLoading).toBe(false);
    });
    expect(result.current.uv).toBeNull();
    expect(result.current.plan).toBeTruthy();
  });

  it('не держит «Уточняем UV-индекс…» вечно, если запрос завис', async () => {
    // Геолокация и погода ограничены по отдельности (8 с + 6 с), но идут
    // последовательно: без общего потолка подсказка висела бы до ~14 с, а на
    // сети без доступа к api.open-meteo.com — и того дольше.
    vi.useFakeTimers();
    h.getUvIndex.mockReturnValue(new Promise(() => {}) as never);
    const { result } = renderHook(() => useRoutinePlan());
    expect(result.current.uvLoading).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000);
    });

    expect(result.current.uvLoading).toBe(false);
    // План при этом остаётся доступным — потолок ждёт только подсказку.
    expect(result.current.plan).toBeTruthy();
    vi.useRealTimers();
  });
});
