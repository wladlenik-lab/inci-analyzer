/**
 * cosingLoader — Worker fast-path + lifecycle tests.
 *
 * The sibling cosingLoader.test.ts covers the main-thread fallback against real
 * data. Here we mock Worker + the decode/JSON deps and reset the module registry
 * per test (the loader has `initialized`/`loadPromise` singletons with no reset
 * hook), so the Worker branches and idempotency are exercised deterministically.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { adoptMock, decodeMock, indexMock } = vi.hoisted(() => ({
  adoptMock: vi.fn(),
  decodeMock: vi.fn(() => [{ name: 'Water' }]),
  indexMock: vi.fn(() => ({ cache: new Map(), index: new Map() })),
}));

vi.mock('./cosingResolver', () => ({ adoptIngredientsCache: adoptMock }));
vi.mock('./cosingDecode', () => ({ decodeAll: decodeMock, buildIndexes: indexMock }));
vi.mock('../data/cosing-compiled.json', () => ({ default: [] }));
vi.mock('../data/ingredient-knowledge.json', () => ({ default: {} }));

/** A controllable Worker stand-in: tests drive onmessage/onerror manually. */
class MockWorker {
  static last: MockWorker | null = null;
  onmessage: ((e: { data?: unknown }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  terminated = false;
  constructor(_url: unknown, _opts: unknown) {
    MockWorker.last = this;
  }
  terminate() {
    this.terminated = true;
  }
  postMessage() {}
}

async function freshLoader() {
  return import('./cosingLoader');
}

beforeEach(() => {
  vi.resetModules();
  adoptMock.mockClear();
  decodeMock.mockClear();
  indexMock.mockClear();
  MockWorker.last = null;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('cosingLoader — Worker fast path', () => {
  it('adopts the cache/index from a successful worker message', async () => {
    vi.stubGlobal('Worker', MockWorker);
    const { loadCosingData, isCosingLoaded } = await freshLoader();

    const p = loadCosingData();
    const cache = new Map([['water', { name: 'Water' }]]);
    const index = new Map([['water', { name: 'Water' }]]);
    MockWorker.last!.onmessage!({ data: { cache, index } });
    await p;

    expect(adoptMock).toHaveBeenCalledWith(cache, index);
    expect(isCosingLoaded()).toBe(true);
    expect(MockWorker.last!.terminated).toBe(true); // worker is cleaned up
    expect(decodeMock).not.toHaveBeenCalled(); // main-thread fallback NOT used
  });

  it('rejects an empty worker cache and falls back to the main thread', async () => {
    vi.stubGlobal('Worker', MockWorker);
    const { loadCosingData, isCosingLoaded } = await freshLoader();

    const p = loadCosingData();
    MockWorker.last!.onmessage!({ data: {} }); // no cache/index → reject → fallback
    await p;

    expect(decodeMock).toHaveBeenCalledTimes(1); // loadOnMainThread ran
    expect(adoptMock).toHaveBeenCalled();
    expect(isCosingLoaded()).toBe(true);
  });

  it('falls back to the main thread when the worker errors', async () => {
    vi.stubGlobal('Worker', MockWorker);
    const { loadCosingData, isCosingLoaded } = await freshLoader();

    const p = loadCosingData();
    MockWorker.last!.onerror!(new Error('worker boom'));
    await p;

    expect(MockWorker.last!.terminated).toBe(true);
    expect(decodeMock).toHaveBeenCalledTimes(1); // fallback
    expect(isCosingLoaded()).toBe(true);
  });

  it('times out and falls back to the main thread when the worker never responds', async () => {
    vi.stubGlobal('Worker', MockWorker);
    const { loadCosingData, isCosingLoaded } = await freshLoader();

    vi.useFakeTimers();
    const p = loadCosingData();
    await vi.advanceTimersByTimeAsync(30_000); // WORKER_TIMEOUT_MS
    await p;

    expect(MockWorker.last!.terminated).toBe(true);
    expect(decodeMock).toHaveBeenCalledTimes(1); // fallback after timeout
    expect(isCosingLoaded()).toBe(true);
  });
});

describe('cosingLoader — no Worker environment', () => {
  it('loads on the main thread when Worker is undefined', async () => {
    vi.stubGlobal('Worker', undefined);
    const { loadCosingData, isCosingLoaded } = await freshLoader();

    await loadCosingData();
    expect(decodeMock).toHaveBeenCalledTimes(1);
    expect(isCosingLoaded()).toBe(true);
  });
});

describe('cosingLoader — lifecycle / idempotency', () => {
  it('isCosingLoaded is false before load and true after', async () => {
    vi.stubGlobal('Worker', undefined);
    const { isCosingLoaded, loadCosingData } = await freshLoader();
    expect(isCosingLoaded()).toBe(false);
    await loadCosingData();
    expect(isCosingLoaded()).toBe(true);
  });

  it('ensureCosingLoaded resolves and initializes', async () => {
    vi.stubGlobal('Worker', undefined);
    const { ensureCosingLoaded, isCosingLoaded } = await freshLoader();
    await ensureCosingLoaded();
    expect(isCosingLoaded()).toBe(true);
  });

  it('initializes only once — later calls do not re-decode', async () => {
    vi.stubGlobal('Worker', undefined);
    const { loadCosingData, ensureCosingLoaded } = await freshLoader();

    await loadCosingData();
    expect(decodeMock).toHaveBeenCalledTimes(1);

    decodeMock.mockClear();
    await loadCosingData(); // initialized → early return
    await ensureCosingLoaded();
    expect(decodeMock).not.toHaveBeenCalled();
  });

  it('deduplicates concurrent loads into a single decode', async () => {
    vi.stubGlobal('Worker', undefined);
    const { loadCosingData } = await freshLoader();

    await Promise.all([loadCosingData(), loadCosingData(), loadCosingData()]);
    expect(decodeMock).toHaveBeenCalledTimes(1); // shared loadPromise
  });
});
