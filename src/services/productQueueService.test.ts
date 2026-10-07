/**
 * productQueueService — очередь средств, которых нет в каталоге (миграция 013),
 * и различие причин в очереди ингредиентов.
 *
 * Проверяем то, за что очередь платит доверием: одинаковый спрос схлопывается в
 * один счётчик, рост ограничен, на сервер уходит один пакет, сбой сети НЕ
 * сжирает гостевой агрегат, и «нет в реестре» не перетирается «есть, но тоще».
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';

const rpc = vi.fn();

vi.mock('../lib/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}));

import {
  clearProductQueue,
  flushProductQueue,
  normalizeQueryKey,
  productQueueSize,
  readProductQueue,
  reportUnmatchedSearch,
} from './productQueueService';
import {
  readVerificationQueue,
  reportThinIngredients,
  reportUnknownIngredients,
} from './verificationQueueService';

beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ error: null });
  localStorage.clear();
});

describe('productQueueService', () => {
  it('нормализует ключ: регистр, пробелы и хвостовые пробросы — один спрос', () => {
    expect(normalizeQueryKey('  Mamonde   УМЫВАЛКА ')).toBe('mamonde умывалка');
  });

  it('одно и то же слово считает один раз, а не плодит записи', () => {
    reportUnmatchedSearch('Крем Nivea', 'Nivea');
    reportUnmatchedSearch(' крем nivea ');
    expect(productQueueSize()).toBe(1);
    const entry = Object.values(readProductQueue())[0];
    expect(entry.count).toBe(2);
    // Марка из первого запроса не теряется, если второй её не назвал.
    expect(entry.brand).toBe('nivea');
  });

  it('короткие строки в очередь не попадают', () => {
    reportUnmatchedSearch('мы');
    reportUnmatchedSearch('');
    expect(productQueueSize()).toBe(0);
  });

  it('отправляет один пакет и очищает очередь только при успехе', async () => {
    reportUnmatchedSearch('глиняная барыня умывалка', 'глиняная барыня');
    reportUnmatchedSearch('средство от купероза');

    await expect(flushProductQueue()).resolves.toBe(true);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('report_unknown_products', {
      entries: [
        { query: 'глиняная барыня умывалка', count: 1, brand: 'глиняная барыня' },
        { query: 'средство от купероза', count: 1, brand: null },
      ],
    });
    expect(productQueueSize()).toBe(0);
  });

  it('сбой сети оставляет агрегат до следующей попытки', async () => {
    reportUnmatchedSearch('крем с муцином улитки');
    rpc.mockResolvedValueOnce({ error: { message: 'offline' } });

    await expect(flushProductQueue()).resolves.toBe(false);
    expect(productQueueSize()).toBe(1);
  });

  it('пустая очередь не создаёт запрос на сервер', async () => {
    await expect(flushProductQueue()).resolves.toBe(true);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('держит cap и вытесняет редкое, а не частое', () => {
    for (let i = 0; i < 320; i++) {
      // Одно частое слово + 319 редких: вытеснить должны редкие.
      reportUnmatchedSearch(`редкий запрос ${i}`);
    }
    for (let i = 0; i < 40; i++) reportUnmatchedSearch('частый запрос');

    const map = readProductQueue();
    expect(Object.keys(map).length).toBeLessThanOrEqual(300);
    expect(map['частый запрос'].count).toBe(40);
  });
});

describe('verificationQueueService — причина постановки', () => {
  it('различает «нет в реестре» и «есть, но без экспертных данных»', () => {
    reportThinIngredients(['Bifida ferment lysate']);
    expect(readVerificationQueue()['bifida ferment lysate']?.reason).toBe('thin');

    reportUnknownIngredients(['Bifida ferment lysate']);
    expect(readVerificationQueue()['bifida ferment lysate']?.reason).toBe('unknown');
  });

  it('«нет в реестре» не перетирается более поздним «thin»', () => {
    reportUnknownIngredients(['Xylitylglucoside anhydroxylitol']);
    reportThinIngredients(['Xylitylglucoside anhydroxylitol']);
    expect(readVerificationQueue()['xylitylglucoside anhydroxylitol']?.reason).toBe('unknown');
  });

  it('причину везём на сервер в payload', async () => {
    clearProductQueue();
    reportThinIngredients(['Tretinoin']);
    const { flushVerificationQueue } = await import('./verificationQueueService');
    await flushVerificationQueue();
    expect(rpc).toHaveBeenCalledWith(
      'report_unknown_ingredients',
      expect.objectContaining({
        entries: [expect.objectContaining({ name: 'tretinoin', reason: 'thin' })],
      }),
    );
  });
});
