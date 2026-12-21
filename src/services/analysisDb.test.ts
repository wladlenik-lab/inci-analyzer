/**
 * analysisDb Tests — IndexedDB persistence for analysis history.
 *
 * Uses fake-indexeddb/auto to provide a real in-memory IndexedDB so the CRUD,
 * date-sorted metadata, on-load migration and TTL/maxEntries pruning logic are
 * exercised end-to-end. ProductAnalyzerRouter is mocked to drive the migration
 * path deterministically.
 */

import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./ProductAnalyzerRouter', () => ({
  analyzeProductWithRouter: vi.fn(),
}));

import {
  toMeta,
  initAnalysisDB,
  saveAnalysis,
  getAnalysis,
  getAllMeta,
  deleteAnalysis,
  deleteAllAnalyses,
  deleteAllAnalysesForAllOwners,
  pruneEntries,
  migrateFromLocalStorage,
  getAnalysisCount,
  setAnalysisOwner,
  getAnalysisOwner,
  adoptUnownedAnalyses,
} from './analysisDb';
import { analyzeProductWithRouter } from './ProductAnalyzerRouter';
import type { AnalysisResult } from '../types';

const DAY = 86_400_000;
const isoDaysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString();

/** A complete record — needsMigration() === false. */
function fullAnalysis(over: Record<string, unknown> = {}): AnalysisResult {
  return {
    id: 'a1',
    date: isoDaysAgo(0),
    productType: 'cream',
    productTypeRu: 'Крем',
    productName: 'Test Cream',
    overallScore: 80,
    algorithmVerdict: 'good',
    rawComposition: 'water, glycerin',
    skinTypeFit: { oily: 0 },
    comedogenicAnalysis: { score: 0 },
    uvProtection: { level: 'none' },
    fungalAcne: { safe: true },
    endocrine: { flags: [] },
    concentrationAnalysis: { items: [] },
    ...over,
  } as unknown as AnalysisResult;
}

/** An old record missing all structured sections — needsMigration() === true. */
function oldAnalysis(over: Record<string, unknown> = {}): AnalysisResult {
  return {
    id: 'old1',
    date: isoDaysAgo(0),
    productType: 'serum',
    productTypeRu: 'Сыворотка',
    productName: 'Old Serum',
    overallScore: 70,
    algorithmVerdict: 'ok',
    rawComposition: 'water, niacinamide',
    ...over,
  } as unknown as AnalysisResult;
}

beforeEach(async () => {
  vi.clearAllMocks();
  setAnalysisOwner(null);
  await deleteAllAnalysesForAllOwners(); // isolate ALL owner buckets between tests
});

// ─── toMeta (pure) ─────────────────────────────────────────────────────────────

describe('toMeta', () => {
  it('extracts lightweight metadata from a full analysis', () => {
    const m = toMeta(fullAnalysis());
    expect(m).toEqual({
      id: 'a1',
      date: expect.any(String),
      productType: 'cream',
      productTypeRu: 'Крем',
      name: 'Test Cream',
      overallScore: 80,
      algorithmVerdict: 'good',
      rawComposition: 'water, glycerin',
      scoreWithheld: false,
    });
  });

  it("defaults algorithmVerdict/rawComposition to '' and name to undefined when absent", () => {
    const m = toMeta({
      id: 'x',
      date: 'd',
      productType: 't',
      productTypeRu: 'tr',
      overallScore: 5,
    } as unknown as AnalysisResult);
    expect(m.algorithmVerdict).toBe('');
    expect(m.rawComposition).toBe('');
    expect(m.name).toBeUndefined();
  });
});

// ─── init ──────────────────────────────────────────────────────────────────────

describe('initAnalysisDB', () => {
  it('opens the DB and is safe to call repeatedly', async () => {
    await expect(initAnalysisDB()).resolves.toBeUndefined();
    await expect(initAnalysisDB()).resolves.toBeUndefined();
  });
});

// ─── CRUD round-trips ──────────────────────────────────────────────────────────

describe('saveAnalysis / getAnalysis', () => {
  it('round-trips a full record by id', async () => {
    await saveAnalysis(fullAnalysis({ id: 'rt1' }));
    const got = await getAnalysis('rt1');
    expect(got?.id).toBe('rt1');
    expect(got?.overallScore).toBe(80);
    expect(got?.productName).toBe('Test Cream');
  });

  it('returns null for a missing id', async () => {
    expect(await getAnalysis('does-not-exist')).toBeNull();
  });

  it('updates in place on re-save (put semantics)', async () => {
    await saveAnalysis(fullAnalysis({ id: 'u1', overallScore: 50 }));
    await saveAnalysis(fullAnalysis({ id: 'u1', overallScore: 90 }));
    expect((await getAnalysis('u1'))?.overallScore).toBe(90);
    expect(await getAnalysisCount()).toBe(1);
  });
});

// ─── On-load migration ─────────────────────────────────────────────────────────

describe('getAnalysis — on-load migration', () => {
  it('returns a complete record unchanged (no re-analysis)', async () => {
    await saveAnalysis(fullAnalysis({ id: 'full1' }));
    const got = await getAnalysis('full1');
    expect(got?.id).toBe('full1');
    expect(analyzeProductWithRouter).not.toHaveBeenCalled();
  });

  it('fills missing structured sections but PRESERVES stored score/verdict', async () => {
    (analyzeProductWithRouter as any).mockResolvedValue({
      skinTypeFit: { oily: 1 },
      comedogenicAnalysis: { score: 2 },
      uvProtection: { level: 'low' },
      fungalAcne: { safe: false },
      endocrine: { flags: ['x'] },
      concentrationAnalysis: { items: [1] },
      analysisConfidence: 0.9,
      overallScore: 999, // must NOT override the stored score
      algorithmVerdict: 'recomputed', // must NOT override the stored verdict
    });
    await saveAnalysis(oldAnalysis({ id: 'mig1', overallScore: 70, algorithmVerdict: 'ok' }));

    const got = await getAnalysis('mig1');
    expect(analyzeProductWithRouter).toHaveBeenCalledTimes(1);
    expect(got?.overallScore).toBe(70); // preserved
    expect(got?.algorithmVerdict).toBe('ok'); // preserved
    expect(got?.skinTypeFit).toEqual({ oily: 1 }); // filled
    expect(got?.concentrationAnalysis).toEqual({ items: [1] }); // filled

    // Migration is persisted back → a second read does not re-analyze.
    const again = await getAnalysis('mig1');
    expect(again?.skinTypeFit).toEqual({ oily: 1 });
    expect(analyzeProductWithRouter).toHaveBeenCalledTimes(1);
  });

  it('returns the original record untouched when migration throws', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    (analyzeProductWithRouter as any).mockRejectedValue(new Error('boom'));
    await saveAnalysis(oldAnalysis({ id: 'mig2', overallScore: 60 }));
    const got = await getAnalysis('mig2');
    expect(got?.id).toBe('mig2');
    expect(got?.overallScore).toBe(60);
    expect(got?.skinTypeFit).toBeUndefined();
    expect(warn).toHaveBeenCalled(); // graceful fallback is logged
    warn.mockRestore();
  });
});

// ─── getAllMeta ────────────────────────────────────────────────────────────────

describe('getAllMeta', () => {
  it('returns metadata sorted by date descending (newest first)', async () => {
    await saveAnalysis(fullAnalysis({ id: 'old', date: isoDaysAgo(5) }));
    await saveAnalysis(fullAnalysis({ id: 'new', date: isoDaysAgo(0) }));
    await saveAnalysis(fullAnalysis({ id: 'mid', date: isoDaysAgo(2) }));
    const metas = await getAllMeta();
    expect(metas.map((m) => m.id)).toEqual(['new', 'mid', 'old']);
  });

  it('returns an empty array when nothing is stored', async () => {
    expect(await getAllMeta()).toEqual([]);
  });
});

// ─── delete ──────────────────────────────────────────────────────────────────

describe('deleteAnalysis / deleteAllAnalyses', () => {
  it('deletes a single record by id', async () => {
    await saveAnalysis(fullAnalysis({ id: 'd1' }));
    await saveAnalysis(fullAnalysis({ id: 'd2' }));
    await deleteAnalysis('d1');
    expect(await getAnalysis('d1')).toBeNull();
    expect((await getAnalysis('d2'))?.id).toBe('d2');
  });

  it('deleteAllAnalyses clears only the current owner bucket', async () => {
    await saveAnalysis(fullAnalysis({ id: 'c1' }));
    await saveAnalysis(fullAnalysis({ id: 'c2' }));
    setAnalysisOwner('other-user');
    await saveAnalysis(fullAnalysis({ id: 'other' }));
    setAnalysisOwner(null);
    await deleteAllAnalyses();
    expect(await getAnalysisCount()).toBe(0);
    setAnalysisOwner('other-user');
    expect(await getAnalysisCount()).toBe(1);
  });
});

// ─── account / guest isolation ───────────────────────────────────────────────

describe('owner scoping', () => {
  it('defaults to the guest bucket', () => {
    expect(getAnalysisOwner()).toBe('guest');
  });

  it('keeps guest and account records separate', async () => {
    await saveAnalysis(fullAnalysis({ id: 'guest-1' }));
    setAnalysisOwner('user-1');
    await saveAnalysis(fullAnalysis({ id: 'user-1-record' }));
    expect((await getAllMeta()).map((m) => m.id)).toEqual(['user-1-record']);
    expect(await getAnalysis('guest-1')).toBeNull();
    setAnalysisOwner('user-2');
    expect(await getAllMeta()).toEqual([]);
    setAnalysisOwner(null);
    expect((await getAllMeta()).map((m) => m.id)).toEqual(['guest-1']);
  });

  it('adopts legacy unowned records but never explicit guest records', async () => {
    // Simulate a pre-owner record by writing without ownerKey through migration
    // while guest, then stripping the marker via a raw put is not exposed; use
    // migrateFromLocalStorage with an explicit undefined ownerKey override.
    await migrateFromLocalStorage([fullAnalysis({ id: 'legacy', ownerKey: undefined })]);
    await saveAnalysis(fullAnalysis({ id: 'explicit-guest' }));
    setAnalysisOwner('user-1');
    const adopted = await adoptUnownedAnalyses();
    expect(adopted).toBe(1);
    expect((await getAllMeta()).map((m) => m.id)).toEqual(['legacy']);
    setAnalysisOwner(null);
    expect((await getAllMeta()).map((m) => m.id)).toEqual(['explicit-guest']);
  });

  it('prunes only the current owner bucket', async () => {
    await saveAnalysis(fullAnalysis({ id: 'guest-old', date: isoDaysAgo(40) }));
    setAnalysisOwner('user-1');
    await saveAnalysis(fullAnalysis({ id: 'user-old', date: isoDaysAgo(40) }));
    await saveAnalysis(fullAnalysis({ id: 'user-fresh', date: isoDaysAgo(1) }));
    const removed = await pruneEntries(100, 30);
    expect(removed).toEqual(['user-old']);
    setAnalysisOwner(null);
    expect((await getAllMeta()).map((m) => m.id)).toEqual(['guest-old']);
  });

  it('device-wide erase removes every owner bucket', async () => {
    await saveAnalysis(fullAnalysis({ id: 'guest-1' }));
    setAnalysisOwner('user-1');
    await saveAnalysis(fullAnalysis({ id: 'user-1-record' }));
    await deleteAllAnalysesForAllOwners();
    expect(await getAnalysisCount()).toBe(0);
    setAnalysisOwner(null);
    expect(await getAnalysisCount()).toBe(0);
  });
});

// ─── count ───────────────────────────────────────────────────────────────────

describe('getAnalysisCount', () => {
  it('counts stored records', async () => {
    expect(await getAnalysisCount()).toBe(0);
    await saveAnalysis(fullAnalysis({ id: 'n1' }));
    await saveAnalysis(fullAnalysis({ id: 'n2' }));
    expect(await getAnalysisCount()).toBe(2);
  });
});

// ─── migrateFromLocalStorage ───────────────────────────────────────────────────

describe('migrateFromLocalStorage', () => {
  it('imports all old records into the store', async () => {
    await migrateFromLocalStorage([fullAnalysis({ id: 'l1' }), fullAnalysis({ id: 'l2' })]);
    expect(await getAnalysisCount()).toBe(2);
    expect((await getAnalysis('l1'))?.id).toBe('l1');
  });

  it('handles an empty array', async () => {
    await migrateFromLocalStorage([]);
    expect(await getAnalysisCount()).toBe(0);
  });
});

// ─── pruneEntries (TTL + maxEntries) ───────────────────────────────────────────

describe('pruneEntries', () => {
  it('removes entries older than ttlDays and returns their ids', async () => {
    await saveAnalysis(fullAnalysis({ id: 'fresh', date: isoDaysAgo(1) }));
    await saveAnalysis(fullAnalysis({ id: 'stale', date: isoDaysAgo(40) }));
    const removed = await pruneEntries(100, 30); // generous cap, 30-day TTL
    expect(removed).toEqual(['stale']);
    expect(await getAnalysis('stale')).toBeNull();
    expect((await getAnalysis('fresh'))?.id).toBe('fresh');
  });

  it('enforces the maxEntries cap, removing the oldest survivors', async () => {
    await saveAnalysis(fullAnalysis({ id: 'r3', date: isoDaysAgo(0) })); // newest
    await saveAnalysis(fullAnalysis({ id: 'r1', date: isoDaysAgo(4) })); // oldest
    await saveAnalysis(fullAnalysis({ id: 'r2', date: isoDaysAgo(2) }));
    const removed = await pruneEntries(2, 365); // keep 2 newest, TTL effectively off
    expect(removed).toEqual(['r1']);
    expect(await getAnalysisCount()).toBe(2);
    expect((await getAnalysis('r3'))?.id).toBe('r3');
    expect((await getAnalysis('r2'))?.id).toBe('r2');
  });

  it('applies TTL first, then the cap on the survivors', async () => {
    await saveAnalysis(fullAnalysis({ id: 'a', date: isoDaysAgo(0) }));
    await saveAnalysis(fullAnalysis({ id: 'b', date: isoDaysAgo(2) }));
    await saveAnalysis(fullAnalysis({ id: 'c', date: isoDaysAgo(3) }));
    await saveAnalysis(fullAnalysis({ id: 'ancient', date: isoDaysAgo(60) }));
    const removed = await pruneEntries(2, 30); // TTL drops 'ancient'; cap keeps 2 of {a,b,c}
    expect(removed).toEqual(expect.arrayContaining(['ancient', 'c']));
    expect(removed).not.toContain('a');
    expect(removed).not.toContain('b');
    expect(await getAnalysisCount()).toBe(2); // a + b remain
  });

  it('removes nothing when within TTL and under the cap', async () => {
    await saveAnalysis(fullAnalysis({ id: 'k1', date: isoDaysAgo(0) }));
    await saveAnalysis(fullAnalysis({ id: 'k2', date: isoDaysAgo(1) }));
    const removed = await pruneEntries(10, 30);
    expect(removed).toEqual([]);
    expect(await getAnalysisCount()).toBe(2);
  });
});
