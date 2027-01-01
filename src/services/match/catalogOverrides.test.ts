import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MatchProduct } from './types';

const remote = vi.hoisted(() => ({ data: [] as unknown, error: null as object | null }));
const calls = vi.hoisted(() => [] as unknown[][]);
vi.mock('../../lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    from: () => ({
      select: () => ({ limit: async () => remote }),
      upsert: async (row: object) => (calls.push(['upsert', row]), { error: null }),
      delete: () => ({
        eq: async (_: string, id: string) => (calls.push(['delete', id]), { error: null }),
      }),
    }),
  },
}));

import { applyOverrides, refreshOverrides, savedOverrides, saveOverride } from './catalogOverrides';

const product = (i: string, t = 1) => ({ i, t }) as MatchProduct;

describe('правки каталога', () => {
  beforeEach(() => {
    localStorage.clear();
    calls.length = 0;
    remote.data = [];
    remote.error = null;
  });

  it('скрытое исчезает, класс цены меняется, остальное то же самое', () => {
    const untouched = product('a');
    const out = applyOverrides(
      [untouched, product('b'), product('c')],
      [
        { id: 'b', hidden: true, tier: null },
        { id: 'c', hidden: false, tier: 3 },
      ],
    );
    expect(out).toEqual([untouched, { i: 'c', t: 3 }]);
    expect(out[0]).toBe(untouched);
  });

  it('свежие правки запоминаются до следующего запуска', async () => {
    remote.data = [{ product_id: 'b', hidden: true, price_tier: null }];
    await refreshOverrides();
    expect(savedOverrides()).toEqual([{ id: 'b', hidden: true, tier: null }]);
  });

  it('ошибка сервера прежние правки не стирает', async () => {
    remote.data = [{ product_id: 'b', hidden: true, price_tier: null }];
    await refreshOverrides();
    remote.error = { code: '42P01' };
    await refreshOverrides();
    expect(savedOverrides()).toHaveLength(1);
  });

  it('мусор в хранилище и в ответе не ломает каталог', async () => {
    localStorage.setItem('inci-catalog-overrides', '{oops');
    expect(savedOverrides()).toEqual([]);
    remote.data = [null, { product_id: 5 }, { product_id: 'x', price_tier: 9 }];
    await refreshOverrides();
    expect(savedOverrides()).toEqual([]);
  });

  it('пустая правка удаляет строку', async () => {
    await saveOverride({ id: 'b', hidden: false, tier: null });
    await saveOverride({ id: 'b', hidden: false, tier: 0 });
    expect(calls).toEqual([
      ['delete', 'b'],
      ['upsert', { product_id: 'b', hidden: false, price_tier: 0 }],
    ]);
  });
});
