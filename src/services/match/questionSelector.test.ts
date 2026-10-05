/**
 * questionSelector.test.ts — Akinator adaptive selection: discrimination picks
 * the splitting question; early stop on confidence; quality gate filters low-q.
 */
import { describe, expect, it } from 'vitest';
import { buildIndexes } from './productDb';
import { discrimination, decideNextQuestion } from './questionSelector';
import { rankByGoal, QUALITY_GATE } from './goalEngine';
import { questionsFor } from '../../data/match-goals';
import { computeQuality } from './productsCompile';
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
    tr: ['no-fragrance', 'no-alcohol'],
    t: 1,
    img: '',
    q: 80,
    pop: 60,
    src: 'seed',
    ...over,
  };
}

describe('discrimination', () => {
  it('is maximal for a question that splits candidates evenly', () => {
    const half = prod({ ci: ['niacinamide'] });
    const other = prod({ ci: ['squalane'] });
    const cands = [half, half, other, other];
    // q-pores yes boosts niacinamide → splits 2/2 → discrimination 2
    const q = {
      id: 'q-pores',
      categories: ['serum'],
      yes: { boostMarkers: ['niacinamide'] },
      no: {},
    } as any;
    expect(discrimination(q, cands)).toBe(2);
  });

  it('is zero when every candidate answers the same', () => {
    const a = prod({ ci: ['niacinamide'] });
    const q = {
      id: 'q-pores',
      categories: ['serum'],
      yes: { boostMarkers: ['niacinamide'] },
      no: {},
    } as any;
    expect(discrimination(q, [a, a, a])).toBe(0);
  });
});

describe('decideNextQuestion', () => {
  it('stops when the pool is exhausted', () => {
    const db = buildIndexes([prod({ ci: ['niacinamide'] })]);
    const asked = questionsFor('serum').map((q) => q.id);
    const d = decideNextQuestion(
      db,
      { category: 'serum' },
      { category: 'serum', goalId: 'postacne', answers: {}, asked },
      profile,
    );
    expect(d.stop).toBe(true);
    expect(d.reason).toBe('exhausted');
  });

  it('returns a question while pool remains and not confident', () => {
    const db = buildIndexes([prod({ ci: ['niacinamide'] }), prod({ ci: ['squalane'] })]);
    const d = decideNextQuestion(
      db,
      { category: 'serum' },
      { category: 'serum', goalId: 'postacne', answers: {}, asked: [] },
      profile,
    );
    expect(d.stop).toBe(false);
    expect(d.question).toBeTruthy();
  });
});

describe('quality gate', () => {
  it('computeQuality penalizes risky traits and rewards clean ones', () => {
    const clean = computeQuality(
      ['no-fragrance', 'no-alcohol', 'no-sls', 'no-essential-oils'],
      ['a', 'b', 'c'],
    );
    const risky = computeQuality(['comedo-risk', 'fungal-acne-risk'], ['a']);
    expect(clean).toBeGreaterThan(risky);
    expect(risky).toBeLessThan(QUALITY_GATE);
  });

  it('rankByGoal excludes products below the quality gate', () => {
    const good = prod({ i: 't:good', ci: ['niacinamide'], q: 80 });
    const bad = prod({
      i: 't:bad',
      ci: ['niacinamide'],
      q: 20,
      tr: ['comedo-risk', 'fungal-acne-risk'],
    });
    const db = buildIndexes([good, bad]);
    const res = rankByGoal(db, { category: 'serum' }, 'postacne', {}, profile);
    expect(res.some((r) => r.product.i === 't:bad')).toBe(false);
    expect(res.some((r) => r.product.i === 't:good')).toBe(true);
  });
});
