import { beforeEach, describe, expect, it, vi } from 'vitest';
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
});
