/**
 * productDb Tests — lazy loader + indexes for the compiled «Мэтч» product DB.
 *
 * products-compiled.json is mocked with a dynamic getter so each load reads the
 * current fixture state (and can be made to throw, exercising the retry path).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

const { jsonState } = vi.hoisted(() => ({
  jsonState: { products: [] as unknown[], fail: false },
}));

vi.mock('../../data/products-compiled.json', () => ({
  get default() {
    if (jsonState.fail) throw new Error('db load failed');
    return jsonState.products;
  },
}));

vi.mock('../../data/match-curated-compiled.json', () => ({ default: [] }));

import {
  CATEGORY_LAUNCH_GATE,
  ALL_CATEGORIES,
  LAUNCH_GATES,
  buildIndexes,
  launchableCategories,
  loadProductDb,
  getProductDbSync,
  _resetProductDbForTests,
} from './productDb';
import type { MatchProduct } from './types';

function product(c: string[], ci: string[] = [], tr: string[] = [], id = 'p'): MatchProduct {
  return { id, c, ci, tr } as unknown as MatchProduct;
}

const repeat = (n: number, fn: (i: number) => MatchProduct) =>
  Array.from({ length: n }, (_, i) => fn(i));

beforeEach(() => {
  _resetProductDbForTests();
  jsonState.products = [];
  jsonState.fail = false;
});

describe('constants', () => {
  it('CATEGORY_LAUNCH_GATE is 80', () => {
    expect(CATEGORY_LAUNCH_GATE).toBe(80);
  });

  it('ALL_CATEGORIES lists the picker order', () => {
    expect(ALL_CATEGORIES).toEqual([
      'serum',
      'cream',
      'spf',
      'mask',
      'toner',
      'cleanser',
      'pads',
      'exfoliant',
      'hair',
    ]);
  });

  it('LAUNCH_GATES uses thinner gates for pads/exfoliant/hair', () => {
    expect(LAUNCH_GATES.pads).toBe(10);
    expect(LAUNCH_GATES.exfoliant).toBe(12);
    expect(LAUNCH_GATES.hair).toBe(40);
    expect(LAUNCH_GATES.serum).toBe(CATEGORY_LAUNCH_GATE);
  });
});

describe('buildIndexes', () => {
  it('indexes a product by every category, ingredient and trait', () => {
    const p1 = product(['serum', 'cream'], ['niacinamide', 'water'], ['brightening'], 'p1');
    const db = buildIndexes([p1]);
    expect(db.products).toEqual([p1]);
    expect(db.byCategory.get('serum')).toEqual([p1]);
    expect(db.byCategory.get('cream')).toEqual([p1]);
    expect(db.byIngredient.get('niacinamide')).toEqual([p1]);
    expect(db.byIngredient.get('water')).toEqual([p1]);
    expect(db.byTrait.get('brightening')).toEqual([p1]);
  });

  it('groups multiple products under a shared key', () => {
    const p1 = product(['serum'], ['niacinamide'], [], 'p1');
    const p2 = product(['serum'], ['niacinamide'], ['soothing'], 'p2');
    const db = buildIndexes([p1, p2]);
    expect(db.byCategory.get('serum')).toEqual([p1, p2]);
    expect(db.byIngredient.get('niacinamide')).toEqual([p1, p2]);
    expect(db.byTrait.get('soothing')).toEqual([p2]);
    expect(db.byTrait.has('brightening')).toBe(false);
  });

  it('returns empty maps for an empty product list', () => {
    const db = buildIndexes([]);
    expect(db.products).toEqual([]);
    expect(db.byCategory.size).toBe(0);
    expect(db.byIngredient.size).toBe(0);
    expect(db.byTrait.size).toBe(0);
  });
});

describe('launchableCategories', () => {
  it('includes a category that meets its per-category gate', () => {
    const db = buildIndexes(repeat(10, (i) => product(['pads'], [], [], `p${i}`))); // pads gate = 10
    expect(launchableCategories(db)).toContain('pads');
  });

  it('excludes a category below its gate', () => {
    const db = buildIndexes(repeat(9, (i) => product(['pads'], [], [], `p${i}`))); // 9 < 10
    expect(launchableCategories(db)).not.toContain('pads');
  });

  it('applies distinct gates and preserves ALL_CATEGORIES order', () => {
    const db = buildIndexes([
      ...repeat(40, (i) => product(['hair'], [], [], `h${i}`)), // hair gate = 40
      ...repeat(10, (i) => product(['pads'], [], [], `p${i}`)), // pads gate = 10
    ]);
    expect(launchableCategories(db)).toEqual(['pads', 'hair']); // pads precedes hair in ALL_CATEGORIES
  });

  it('returns nothing when no category meets its gate', () => {
    expect(launchableCategories(buildIndexes([]))).toEqual([]);
  });
});

describe('loadProductDb', () => {
  it('loads, indexes and caches the DB', async () => {
    jsonState.products = [product(['serum'], ['niacinamide'], ['brightening'], 'p1')];
    const db = await loadProductDb();
    expect(db.products).toHaveLength(1);
    expect(db.byCategory.get('serum')).toHaveLength(1);
    expect(getProductDbSync()).toBe(db);

    const again = await loadProductDb();
    expect(again).toBe(db); // served from cache
  });

  it('deduplicates concurrent loads into a single import', async () => {
    jsonState.products = [product(['cream'], [], [], 'c1')];
    const [a, b] = await Promise.all([loadProductDb(), loadProductDb()]);
    expect(a).toBe(b);
    expect(a.products).toHaveLength(1);
  });

  it('rethrows on import failure and allows a retry afterwards', async () => {
    jsonState.fail = true;
    await expect(loadProductDb()).rejects.toThrow('db load failed');
    expect(getProductDbSync()).toBeNull(); // nothing cached after failure

    jsonState.fail = false;
    jsonState.products = [product(['spf'], [], [], 's1')];
    const db = await loadProductDb(); // loadingPromise was reset → retry works
    expect(db.products).toHaveLength(1);
  });

  /**
   * Ключевое для подбора «сначала тип средства»: карточка
   * «cream-to-foam cleanser» лежала и в «Очищении», и в «Креме», и выбранный
   * «Крем» показывал мицеллярку. Нормализация обязана применяться на входе
   * каталога, а не только в сборщике.
   */
  it('нормализует коллизию «шаг vs текстура» на входе каталога', async () => {
    jsonState.products = [
      {
        i: 'obf:1',
        n: 'Hydrating cream-to-foam cleanser',
        c: ['cleanser', 'cream'],
        ci: ['aqua'],
        tr: [],
        t: 1,
      } as unknown as MatchProduct,
    ];
    const db = await loadProductDb();
    expect(db.byCategory.get('cleanser')).toHaveLength(1);
    expect(db.byCategory.get('cream')).toBeUndefined();
  });
});

describe('getProductDbSync / _resetProductDbForTests', () => {
  it('is null before load, populated after, and null again after reset', async () => {
    expect(getProductDbSync()).toBeNull();
    jsonState.products = [product(['serum'], [], [], 'p1')];
    await loadProductDb();
    expect(getProductDbSync()).not.toBeNull();
    _resetProductDbForTests();
    expect(getProductDbSync()).toBeNull();
  });
});
