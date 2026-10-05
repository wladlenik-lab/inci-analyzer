/**
 * resultFilters.test.ts — preference filters + sort modes.
 */
import { describe, expect, it } from 'vitest';
import { applyFilters, sortResults, EMPTY_FILTERS, type MatchResultFilters } from './resultFilters';
import type { GoalResult } from './goalEngine';
import type { MatchProduct } from './types';

function result(over: Partial<MatchProduct> & { i: string }): GoalResult {
  const product = {
    b: 'B',
    n: 'N',
    c: ['serum'],
    ci: [],
    tr: [],
    t: 1,
    img: '',
    q: 70,
    pop: 50,
    src: 'seed',
    ...over,
  } as MatchProduct;
  return {
    product,
    score: 10,
    percent: 50,
    matchedMarkers: 1,
    totalSignals: 2,
    matched: [],
    matchedTraits: [],
    matchedConcerns: [],
  };
}

const mineral = result({ i: 'min', tr: ['mineral-filters', 'no-fragrance'], spf: 50 });
const chemical = result({ i: 'chem', tr: ['chemical-filters'], spf: 30 });
const list = [mineral, chemical];

describe('applyFilters', () => {
  it('empty filters keep everything', () => {
    expect(applyFilters(list, EMPTY_FILTERS).length).toBe(2);
  });
  it('filters by a free-from trait', () => {
    const f: MatchResultFilters = { ...EMPTY_FILTERS, freeFrom: ['no-fragrance'] };
    expect(applyFilters(list, f).map((r) => r.product.i)).toEqual(['min']);
  });
  it('filters by SPF composition and minimum', () => {
    expect(
      applyFilters(list, { ...EMPTY_FILTERS, spf: 'mineral' }).map((r) => r.product.i),
    ).toEqual(['min']);
    expect(applyFilters(list, { ...EMPTY_FILTERS, minSpf: 45 }).map((r) => r.product.i)).toEqual([
      'min',
    ]);
  });
});

describe('sortResults', () => {
  it("'match' preserves the incoming order", () => {
    expect(sortResults(list, 'match')).toBe(list);
  });
  it('sorts by quality', () => {
    const a = result({ i: 'a', q: 60 });
    const b = result({ i: 'b', q: 90 });
    expect(sortResults([a, b], 'quality').map((r) => r.product.i)).toEqual(['b', 'a']);
  });
  it('sorts by budget tier', () => {
    const cheap = result({ i: 'cheap', t: 0 });
    const luxe = result({ i: 'luxe', t: 3 });
    expect(sortResults([luxe, cheap], 'budget-asc').map((r) => r.product.i)).toEqual([
      'cheap',
      'luxe',
    ]);
  });
});
