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
  it('filters out sub-threshold quality (<72), enforces brand diversity, and puts verified top', () => {
    const tops = buildFormulaTops(
      pool,
      { category: 'serum', properties: [], active: 'any' },
      profile,
    );
    expect(tops[0].product.i).toBe('curated:top-serum');
    expect(tops[0].rank).toBe(1);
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

  it('supports verified-only and budget property combinations', () => {
    const verified = buildFormulaTops(
      pool,
      { category: 'all', properties: ['verified', 'budget'], active: 'niacinamide' },
      profile,
    );
    expect(verified.map((t) => t.product.i)).toEqual(['curated:top-serum']);
  });

  it('ranks higher hygieneQ strictly above lower hygieneQ even when the lower entry is verified', () => {
    const rankPool: MatchProduct[] = [
      faceFixture(make('curated:q95', 'VerifiedBrand', 'Verified 95 Serum', ['serum'], { q: 95 })),
      make('obf:q96', 'Maruderm', 'Azelaic 96 Serum', ['serum'], { q: 96, pop: 10 }),
      faceFixture(make('curated:q96', 'Verified96', 'Verified 96 Serum', ['serum'], { q: 96 })),
    ];
    const tops = buildFormulaTops(
      rankPool,
      { category: 'serum', properties: [], active: 'any' },
      profile,
    );
    expect(tops.map((t) => t.product.i)).toEqual(['curated:q96', 'obf:q96', 'curated:q95']);
    expect(tops[1].hygieneQ).toBe(96);
    expect(tops[2].hygieneQ).toBe(95);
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
