import { describe, expect, it } from 'vitest';
import type { MatchProduct, MatchProfileContext } from './types';
import { buildFormulaTops } from './formulaTops';
import { faceFixture } from '../../test/matchFixtures';

const profile: MatchProfileContext = {
  pregnancy: false,
  sensitivity: 'low',
  strictMode: false,
  allergies: [],
};

const make = (
  i: string,
  b: string,
  n: string,
  c: MatchProduct['c'],
  extra: Partial<MatchProduct> = {},
): MatchProduct => ({
  i,
  b,
  n,
  c,
  ci: ['aqua', 'glycerin', 'niacinamide'],
  tr: ['no-fragrance', 'no-alcohol', 'no-essential-oils'],
  t: 1,
  img: '',
  q: 88,
  pop: 50,
  src: 'obf',
  ...extra,
});

const pool: MatchProduct[] = [
  faceFixture(make('curated:top-serum', 'Anua', 'Niacinamide 10% Serum', ['serum'], { q: 94 })),
  make('obf:high-serum', 'COSRX', 'The Niacinamide 15 Serum', ['serum'], { q: 92 }),
  make('obf:low-q-serum', 'WeakBrand', 'Perfumed Serum', ['serum'], {
    q: 60,
    tr: [],
    ci: ['aqua', 'parfum', 'niacinamide'],
  }),
  make('obf:retinol-serum', 'Medik8', 'Retinol 3TR', ['serum'], {
    q: 90,
    p: 1,
    t: 3,
    ci: ['squalane', 'retinol'],
  }),
  make('obf:modern-spf', 'Beauty of Joseon', 'Relief Sun SPF50+', ['spf'], {
    q: 95,
    ci: ['aqua', 'diethylamino hydroxybenzoyl hexyl benzoate', 'ethylhexyl triazone'],
  }),
  make('obf:same-brand-1', 'RepeatCo', 'Serum 1', ['serum'], { q: 86 }),
  make('obf:same-brand-2', 'RepeatCo', 'Serum 2', ['serum'], { q: 85 }),
  make('obf:same-brand-3', 'RepeatCo', 'Serum 3', ['serum'], { q: 84 }),
];

describe('buildFormulaTops (9.7)', () => {
  it('слабые составы не проходят, одна марка занимает не больше двух мест', () => {
    const tops = buildFormulaTops(
      pool,
      { category: 'serum', properties: [], active: 'any' },
      profile,
    );
    expect(tops.map((t) => t.rank)).toEqual(tops.map((_, i) => i + 1));
    expect(tops.map((t) => t.product.i)).not.toContain('obf:low-q-serum');
    expect(tops.filter((t) => t.product.b === 'RepeatCo').length).toBeLessThanOrEqual(2);
  });

  it('enforces pregnancy safety from profile and filters by active spotlights & Korean origin', () => {
    const pregTops = buildFormulaTops(
      pool,
      { category: 'serum', properties: [], active: 'any' },
      { ...profile, pregnancy: true },
    );
    expect(pregTops.map((t) => t.product.i)).not.toContain('obf:retinol-serum');

    const uvTops = buildFormulaTops(
      pool,
      { category: 'spf', properties: ['korean'], active: 'modern_uv' },
      profile,
    );
    expect(uvTops.map((t) => t.product.i)).toEqual(['obf:modern-spf']);
    expect(uvTops[0].matchedActive).toContain('diethylamino');
  });

  it('балл на карточке важнее всего, среди равных баллов порядок меняется по неделям', () => {
    const query = { category: 'serum', properties: [], active: 'any' } as const;
    const equal = Array.from({ length: 12 }, (_, i) =>
      make(`obf:s${i}`, `Brand ${i}`, `Niacinamide Serum ${i}`, ['serum'], { q: 90 + (i % 4) }),
    );
    const weaker = make('obf:weak', 'Loved', 'Niacinamide Serum', ['serum'], { q: 80, dem: 100 });
    const on = (day: string) =>
      buildFormulaTops(
        [...equal, weaker],
        { ...query, properties: [], limit: 20, now: new Date(day) },
        profile,
      ).map((t) => t.product.i);
    const today = on('2027-01-02');
    expect(today.at(-1)).toBe('obf:weak');
    expect(on('2027-01-02')).toEqual(today);
    expect(on('2027-02-20')).not.toEqual(today);
    expect([...on('2027-02-20')].sort()).toEqual([...today].sort());
  });

  it('«Избранные активы» и подборка сужают рейтинг', () => {
    const query = { category: 'all', properties: [], active: 'any' } as const;
    const mine = [{ id: 'retinol', names: ['retinol'], addedAt: 1 }];
    expect(
      buildFormulaTops(pool, { ...query, properties: [], mine }, profile).map((t) => t.product.i),
    ).toEqual(['obf:retinol-serum']);
    expect(
      buildFormulaTops(
        pool,
        { ...query, properties: [], only: (p) => p.c.includes('spf') },
        profile,
      ).map((t) => t.product.i),
    ).toEqual(['obf:modern-spf']);
  });

  it('supports filtering formula tops by exfoliant category', () => {
    const exfolPool: MatchProduct[] = [
      ...pool,
      make('seed:torriden-peel', 'Torriden', 'DIVE IN Peeling Gel', ['exfoliant'], { q: 92 }),
      make('obf:mask-item', 'SomeBrand', 'Clay Mask', ['mask'], { q: 95 }),
    ];
    const tops = buildFormulaTops(
      exfolPool,
      { category: 'exfoliant', properties: [], active: 'any' },
      profile,
    );
    expect(tops.map((t) => t.product.i)).toEqual(['seed:torriden-peel']);
  });
});
