/**
 * goalEngine.test.ts — goal-driven scoring: coverage, retail boost, safety.
 */
import { describe, expect, it } from 'vitest';
import { buildIndexes } from './productDb';
import { collectSignals, rankByGoal } from './goalEngine';
import type { MatchProduct } from './types';
import type { MatchProfileContext } from './types';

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
    const res = rankByGoal(db, { category: 'serum' }, 'wrinkles', {}, { ...profile, pregnancy: true });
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
    const sig = collectSignals('redness', {}, 'serum', { ...profile, sensitivity: 'high', strictMode: true });
    expect(sig.traitBoosts).toContain('no-fragrance');
  });
});
