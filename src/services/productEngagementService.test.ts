/**
 * productEngagementService.test.ts — локальный агрегат отклика (миграция 014).
 *
 * Проверяется не «отправилось ли» (сеть — заглушка), а то, что делает этот счёт
 * честным:
 *  1. карточка с тем же id и тем же действием в тот же день — ОДИН ключ с
 *     растущим счётчиком: иначе «популярность» росла бы от числа рендеров;
 *  2. разные действия одной карточки не сливаются в одну запись;
 *  3. мусор (короткий id) не записывается;
 *  4. потолок записей на устройстве соблюдён и отсекается наименее частое;
 *  5. на сервер уходит только (productKey, event, day, count) — без user id и
 *     без строки запроса, и ошибка сети НЕ стирает агрегат.
 */
import { describe, expect, it, beforeEach, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: (name: string, args: unknown) => rpc(name, args),
  },
}));

import {
  clearEngagement,
  engagementSize,
  flushEngagement,
  readEngagement,
  recordEngagement,
} from './productEngagementService';

describe('productEngagementService', () => {
  beforeEach(() => {
    localStorage.clear();
    rpc.mockReset();
  });

  it('суммирует одно и то же действие по одной карточке', () => {
    recordEngagement('obf:1234', 'card_view', 'Nivea');
    recordEngagement('obf:1234', 'card_view', 'Nivea');
    const map = readEngagement();
    expect(Object.keys(map)).toHaveLength(1);
    expect(map['card_view|obf:1234'].count).toBe(2);
    expect(map['card_view|obf:1234'].brand).toBe('Nivea');
  });

  it('разные действия — разные записи', () => {
    recordEngagement('obf:1234', 'card_view');
    recordEngagement('obf:1234', 'add_bag');
    expect(engagementSize()).toBe(2);
  });

  it('не пишет карточку без внятного id', () => {
    recordEngagement('a', 'card_view');
    recordEngagement('   ', 'wishlist');
    expect(engagementSize()).toBe(0);
  });

  it('держит не больше потолка записей, отбрасывая наименее частое', () => {
    for (let i = 0; i < 420; i++) recordEngagement(`obf:key${i}`, 'card_view');
    for (let i = 0; i < 5; i++) recordEngagement('obf:hot', 'card_view');
    expect(engagementSize()).toBeLessThanOrEqual(400);
    expect(readEngagement()['card_view|obf:hot'].count).toBe(5);
  });

  it('отправляет плоский агрегат и чистит его только при успехе', async () => {
    recordEngagement('obf:1234', 'wishlist', 'Anua');
    rpc.mockResolvedValue({ error: null });
    expect(await flushEngagement()).toBe(true);
    expect(rpc).toHaveBeenCalledTimes(1);
    const [name, args] = rpc.mock.calls[0] as unknown as [string, { entries: unknown[] }];
    expect(name).toBe('report_product_events');
    expect(args.entries).toEqual([
      {
        productKey: 'obf:1234',
        event: 'wishlist',
        count: 1,
        day: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        brand: 'Anua',
      },
    ]);
    expect(engagementSize()).toBe(0);
  });

  it('ошибка сети сохраняет счёт до следующей попытки', async () => {
    recordEngagement('obf:1234', 'add_bag');
    rpc.mockResolvedValue({ error: { message: 'offline' } });
    expect(await flushEngagement()).toBe(false);
    expect(engagementSize()).toBe(1);
  });

  it('пустой агрегат не идёт в сеть', async () => {
    expect(await flushEngagement()).toBe(true);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('битое хранилище не роняет чтение', () => {
    localStorage.setItem('inci-product-engagement-v1', '{ this is not json');
    expect(readEngagement()).toEqual({});
    expect(engagementSize()).toBe(0);
    clearEngagement();
  });
});
