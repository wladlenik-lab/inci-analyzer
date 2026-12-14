import { describe, expect, it } from 'vitest';
import { translations } from '../../i18n';
import type { GoalResult } from '../../services/match/goalEngine';
import { toGoalResult } from '../../services/match/query/searchProducts';
import { faceFixture, MATCH_SOURCE } from '../../test/matchFixtures';
import { buildMatchCardInsight } from './matchInsight';

function t(key: string, params?: Record<string, unknown>): string {
  const value = key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined,
      translations.ru,
    );
  if (typeof value !== 'string') return key;
  return value.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params?.[name] ?? ''));
}

function result(overrides: Partial<GoalResult> = {}): GoalResult {
  return {
    product: {
      i: 'p:1',
      b: 'Brand',
      n: 'Serum',
      c: ['serum'],
      ci: ['aqua', 'niacinamide'],
      tr: [],
      t: 1,
      img: '',
      src: 'seed',
    },
    score: 50,
    percent: 100,
    matchedMarkers: 1,
    totalSignals: 1,
    matched: [],
    matchedTraits: [],
    matchedConcerns: [],
    ...overrides,
  };
}

describe('buildMatchCardInsight', () => {
  it('uses a confirmed goal but keeps confidence low when completeness is unknown', () => {
    const value = buildMatchCardInsight(
      result({ matchedConcerns: ['dryness'], matchedMarkers: 1, totalSignals: 1 }),
      'ru',
      t,
    );
    expect(value.reason).toContain('Цель');
    expect(value.reason).not.toContain('dryness');
    expect(value.confidence).toBe('low');
  });

  it('uses an actual matched active when no goal label is available', () => {
    const value = buildMatchCardInsight(
      result({ matched: ['niacinamide'] }),
      'ru',
      t,
      (inci) => inci,
    );
    expect(value.reason).toContain('niacinamide');
    expect(value.completeness).toBe('unknown');
    expect(value.confidence).toBe('low');
    expect(value.nuance).toBe(t('match.insight.unknownFormula'));
  });

  it('raises confidence for goal evidence on a complete curated formula and exposes fresh price', () => {
    const product = faceFixture(
      { ...result().product },
      { complete: true, caveat: { ru: 'Нюанс', en: 'Caveat' } },
    );
    product.face!.offers[0].price = {
      value: 1490,
      source: { ...MATCH_SOURCE, checkedAt: new Date().toISOString() },
    };
    const curatedResult = toGoalResult(
      {
        product,
        score: 80,
        relevance: 70,
        bonus: 10,
        matched: [],
        matchedConcerns: ['dryness'],
        matchedTraits: [],
        originVerified: true,
        signals: 1,
        hits: 1,
      },
      ['dryness'],
    );
    const value = buildMatchCardInsight(curatedResult, 'ru', t);
    expect(value.confidence).toBe('high');
    expect(value.completeness).toBe('verified');
    expect(value.nuance).toBe('Нюанс');
    expect(value.price).toBe(1490);
  });

  it('does not invent a personal reason or confidence when nothing matched', () => {
    const value = buildMatchCardInsight(result(), 'ru', t);
    expect(value.reason).toBeNull();
    expect(value.confidence).toBe('low');
  });
});
