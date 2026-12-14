/**
 * goalEngine.test.ts — goal-driven scoring: coverage, retail boost, safety.
 */
import { describe, expect, it } from 'vitest';
import { buildIndexes } from './productDb';
import { collectSignals, rankByGoal, allergyExcludes, concernFit } from './goalEngine';
import type { MatchProduct } from './types';
import type { MatchProfileContext } from './types';
import { faceFixture } from '../../test/matchFixtures';

const profile: MatchProfileContext = {
  pregnancy: false,
  sensitivity: 'low',
  strictMode: false,
  concerns: [],
  allergies: [],
};

function prod(over: Partial<MatchProduct>): MatchProduct {
  return {
    i: 't:x',
    b: 'TestLab',
    n: 'Product',
    c: ['serum'],
    ci: [],
    tr: [],
    t: 1,
    img: '',
    q: 80,
    pop: 60,
    src: 'seed',
    ...over,
  };
}

const withMarkers = prod({
  i: 't:rich',
  ci: ['salicylic acid', 'niacinamide', 'kaolin', 'glycerin'],
  rt: ['goldapple', 'cremshop'],
});
const withoutMarkers = prod({ i: 't:poor', ci: ['glycerin'], rt: undefined });

describe('goalEngine', () => {
  it('ranks goal-marker coverage above non-matching products', () => {
    const db = buildIndexes([withoutMarkers, withMarkers]);
    const res = rankByGoal(db, { category: 'serum' }, 'blackheads', {}, profile);
    expect(res[0].product.i).toBe('t:rich');
    expect(res[0].percent).toBeGreaterThan(res[1].percent);
    expect(res[0].matched).toContain('salicylic acid');
  });

  it('retail availability boosts buyable products', () => {
    const a = prod({ i: 't:nort', ci: ['niacinamide'], rt: undefined });
    const b = prod({ i: 't:rt', ci: ['niacinamide'], rt: ['goldapple'] });
    const db = buildIndexes([a, b]);
    const res = rankByGoal(db, { category: 'serum' }, 'postacne', {}, profile);
    expect(res[0].product.i).toBe('t:rt');
  });

  it('pregnancy hard-excludes unsafe products', () => {
    const unsafe = prod({ i: 't:unsafe', ci: ['retinol'], p: 1 });
    const safe = prod({ i: 't:safe', ci: ['glycerin'] });
    const db = buildIndexes([unsafe, safe]);
    const res = rankByGoal(
      db,
      { category: 'serum' },
      'wrinkles',
      {},
      { ...profile, pregnancy: true },
    );
    expect(res.some((r) => r.product.i === 't:unsafe')).toBe(false);
  });

  it('answers add boost markers to signals', () => {
    // q-shine yes boosts kaolin (not a dryness goal marker); no boosts squalane.
    const sigYes = collectSignals('dryness', { 'q-shine': true }, 'serum', profile);
    expect(sigYes.markers).toContain('kaolin');
    const sigNo = collectSignals('dryness', { 'q-shine': false }, 'serum', profile);
    expect(sigNo.markers).not.toContain('kaolin');
    expect(sigNo.markers).toContain('squalane');
  });

  it('high sensitivity + strict adds calm-formula trait boosts', () => {
    const sig = collectSignals('redness', {}, 'serum', {
      ...profile,
      sensitivity: 'high',
      strictMode: true,
    });
    expect(sig.traitBoosts).toContain('no-fragrance');
  });

  it('allergies hard-exclude products that contain them (safety)', () => {
    const withAllergen = prod({ i: 't:perfumed', ci: ['aqua', 'parfum', 'niacinamide'] });
    const clean = prod({ i: 't:clean', ci: ['aqua', 'niacinamide'] });
    const db = buildIndexes([withAllergen, clean]);
    const res = rankByGoal(
      db,
      { category: 'serum' },
      'postacne',
      {},
      {
        ...profile,
        allergies: ['Fragrance'],
      },
    );
    expect(res.some((r) => r.product.i === 't:perfumed')).toBe(false);
    expect(res.some((r) => r.product.i === 't:clean')).toBe(true);
    expect(allergyExcludes(withAllergen, ['Fragrance'])).toBe(true);
    expect(allergyExcludes(clean, ['Fragrance'])).toBe(false);
  });

  it('shares cautious unknown-allergy and incomplete-formula policy with face ranking', () => {
    const complete = faceFixture({ ci: ['aqua', 'glycerin'] }, { complete: true });
    const incomplete = faceFixture({ ci: ['aqua', 'glycerin'] }, { complete: false });
    expect(allergyExcludes(complete, ['Fragrance'])).toBe(false);
    expect(allergyExcludes(incomplete, ['Fragrance'])).toBe(true);
    expect(allergyExcludes(complete, ['непонятный аллерген'])).toBe(true);
  });

  it('rewards products whose concern-fit tags match the user concerns', () => {
    const fits = prod({ i: 't:fits', ci: ['glycerin'], cf: ['dry', 'sensitive'] });
    const miss = prod({ i: 't:miss', ci: ['glycerin'], cf: ['oily'] });
    const db = buildIndexes([miss, fits]);
    const res = rankByGoal(
      db,
      { category: 'serum' },
      'dryness',
      {},
      {
        ...profile,
        concerns: ['dryness'],
      },
    );
    expect(res[0].product.i).toBe('t:fits');
    expect(res[0].matchedConcerns).toContain('dry');
    expect(concernFit(fits, ['dryness'])).toContain('dry');
  });

  it('prefers a goal marker early in the label over the same marker at trace depth', () => {
    const early = prod({ i: 't:early', ci: ['niacinamide', 'glycerin', 'aqua'] });
    const late = prod({
      i: 't:late',
      ci: ['glycerin', 'aqua', 'x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8', 'niacinamide'],
    });
    const db = buildIndexes([late, early]);
    const res = rankByGoal(db, { category: 'serum' }, 'postacne', {}, profile);
    expect(res[0].product.i).toBe('t:early');
  });

  it('returns the full eligible set (no premature top-20 truncation)', () => {
    // 25 подходящих сывороток; раньше limit=20 обрезал набор, и фильтр в UI не
    // мог достать товары ниже топ-20 (finding #6). Теперь возвращаем все.
    const many = Array.from({ length: 25 }, (_, k) =>
      prod({ i: `t:s${k}`, ci: ['niacinamide'], pop: k }),
    );
    const db = buildIndexes(many);
    const res = rankByGoal(db, { category: 'serum' }, 'postacne', {}, profile);
    expect(res.length).toBe(25);
    // Самый слабый по pop остаётся в наборе (последним) — значит достижим фильтром.
    expect(res[res.length - 1].product.i).toBe('t:s0');
  });
});
