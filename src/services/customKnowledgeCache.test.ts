import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCustomKnowledgeCache, invalidateCustomKnowledgeCache } from './customKnowledgeCache';

describe('shared custom knowledge cache', () => {
  beforeEach(() => {
    invalidateCustomKnowledgeCache();
  });

  it('coalesces requests and returns the same normalized map to both services', async () => {
    const loadRows = vi.fn(async () => [
      { name: 'Retinol', data: { pregnancySafe: false } },
      { name: 'invalid', data: [] },
    ]);
    const [serviceMap, overlayMap] = await Promise.all([
      getCustomKnowledgeCache(loadRows),
      getCustomKnowledgeCache(loadRows),
    ]);
    expect(loadRows).toHaveBeenCalledTimes(1);
    expect(serviceMap).toBe(overlayMap);
    expect(serviceMap.get('retinol')).toEqual({ pregnancySafe: false });
    expect(serviceMap.has('invalid')).toBe(false);
  });

  it('invalidates after publishing', async () => {
    const first = vi.fn(async () => [{ name: 'retinol', data: { pregnancySafe: false } }]);
    const second = vi.fn(async () => [{ name: 'retinol', data: { pregnancySafe: true } }]);
    expect((await getCustomKnowledgeCache(first)).get('retinol')).toEqual({ pregnancySafe: false });
    invalidateCustomKnowledgeCache();
    expect((await getCustomKnowledgeCache(second)).get('retinol')).toEqual({ pregnancySafe: true });
    expect(second).toHaveBeenCalledTimes(1);
  });

  describe('плохая связь', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    const good = async () => [{ name: 'retinol', data: { pregnancySafe: false } }];

    it('ошибка сервера не стирает правки, а повтор — через полминуты, не через десять', async () => {
      await getCustomKnowledgeCache(good);
      vi.advanceTimersByTime(11 * 60 * 1000);
      const failing = vi.fn(async () => {
        throw new Error('offline');
      });
      expect((await getCustomKnowledgeCache(failing)).get('retinol')).toEqual({
        pregnancySafe: false,
      });
      await getCustomKnowledgeCache(failing);
      expect(failing).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(31 * 1000);
      await getCustomKnowledgeCache(failing);
      expect(failing).toHaveBeenCalledTimes(2);
    });

    it('после перезапуска без сети берётся копия прошлого раза', async () => {
      await getCustomKnowledgeCache(good);
      vi.resetModules();
      const fresh = await import('./customKnowledgeCache');
      const map = await fresh.getCustomKnowledgeCache(async () => {
        throw new Error('offline');
      });
      expect(map.get('retinol')).toEqual({ pregnancySafe: false });
    });

    it('молчащий сервер держит разбор не дольше полутора секунд, поздний ответ не пропадает', async () => {
      let answer: (rows: Array<{ name: string; data: unknown }>) => void = () => {};
      const silent = vi.fn(() => new Promise<never>((resolve) => (answer = resolve as never)));
      const waiting = getCustomKnowledgeCache(silent);
      await vi.advanceTimersByTimeAsync(1500);
      expect((await waiting).size).toBe(0);
      answer([{ name: 'retinol', data: { pregnancySafe: false } }]);
      await vi.advanceTimersByTimeAsync(0);
      expect((await getCustomKnowledgeCache(silent)).get('retinol')).toEqual({
        pregnancySafe: false,
      });
      expect(silent).toHaveBeenCalledTimes(1);
    });
  });
});
