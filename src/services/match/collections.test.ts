import { beforeAll, describe, expect, it } from 'vitest';
import type { UserProfile } from '../../types';
import { chartScore, seasonFit, summerness, turnOf } from './chartScore';
import { collectionsFor } from './collections';
import { loadProductDb } from './productDb';
import { rankedTop } from './rankedTops';
import type { MatchProduct } from './types';

const profile = {
  language: 'ru',
  skinType: 'oily',
  sensitivity: 'low',
  concerns: ['acne'],
  allergies: [],
  pregnancy: false,
} as unknown as UserProfile;
const WINTER = new Date('2027-01-10T12:00:00Z');
const SUMMER = new Date('2027-07-10T12:00:00Z');

let products: MatchProduct[];
beforeAll(async () => {
  ({ products } = await loadProductDb());
}, 30_000);

describe('порядок в топе', () => {
  const make = (patch: Partial<MatchProduct>): MatchProduct => ({
    i: 'x',
    b: 'Марка',
    n: 'Средство',
    c: ['cream'],
    ci: ['aqua', 'glycerin'],
    tr: [],
    t: 1,
    img: '',
    src: 'obf',
    ...patch,
  });

  it('летом поднимает SPF, зимой плотный крем', () => {
    expect(summerness(SUMMER)).toBeGreaterThan(summerness(WINTER));
    const spf = make({ c: ['spf'], ci: ['aqua', 'zinc oxide'] });
    const rich = make({ ci: ['aqua', 'butyrospermum parkii butter', 'ceramide np', 'squalane'] });
    expect(seasonFit(spf, SUMMER)).toBeGreaterThan(seasonFit(spf, WINTER));
    expect(seasonFit(rich, WINTER)).toBeGreaterThan(seasonFit(rich, SUMMER));
  });

  it('очередь меняется плавно: соседний день почти тот же, через месяц другой', () => {
    const day = (n: number) => new Date(WINTER.getTime() + n * 86_400_000);
    const ids = Array.from({ length: 40 }, (_, i) => `id-${i}`);
    const shift = (n: number) =>
      ids.reduce((sum, id) => sum + Math.abs(turnOf(id, day(n)) - turnOf(id, WINTER)), 0) / 40;
    expect(shift(1)).toBeLessThan(0.15);
    expect(shift(35)).toBeGreaterThan(shift(1));
  });

  it('новинка и спрос помогают, одинаковый день даёт одинаковый порядок', () => {
    const plain = make({});
    const fresh = make({ firstSeen: '2027-01-08' });
    expect(chartScore(fresh, WINTER, 50)).toBeGreaterThan(chartScore(plain, WINTER, 50));
    expect(chartScore(plain, WINTER, 90)).toBeGreaterThan(chartScore(plain, WINTER, 10));
    expect(chartScore(plain, WINTER, 50)).toBe(chartScore(plain, WINTER, 50));
  });

  it('место сравнивается с прошлой неделей', async () => {
    const top = await rankedTop(
      products,
      { category: 'serum', properties: [], active: 'any', limit: 10, now: WINTER },
      profile,
    );
    expect(top!.entries).toHaveLength(10);
    expect(top!.entries.map(({ rank }) => rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const { move } of top!.entries)
      expect(move === 'new' || Number.isInteger(move)).toBe(true);
  }, 60_000);
});

describe('подборки', () => {
  const ids = (now: Date, favorites: Parameters<typeof collectionsFor>[0]['favorites'] = []) =>
    collectionsFor({ products, profile, favorites, now }).map(({ id }) => id);

  it('в каждой есть что листать, повторов нет', () => {
    const sets = collectionsFor({ products, profile, favorites: [], now: WINTER });
    expect(new Set(sets.map(({ id }) => id)).size).toBe(sets.length);
    for (const set of sets)
      expect(products.filter((p) => set.fits(p)).length, set.id).toBeGreaterThanOrEqual(6);
  });

  it('сезон решает, что показывать', () => {
    expect(ids(WINTER)).not.toContain('sun');
    expect(ids(SUMMER)).not.toContain('frost');
  });

  it('любимые активы дают свою подборку, и она стоит первой', () => {
    expect(ids(WINTER, [{ id: 'niacinamide', names: ['niacinamide'], addedAt: 1 }])[0]).toBe(
      'mine',
    );
    expect(ids(WINTER)).not.toContain('mine');
  });
});
