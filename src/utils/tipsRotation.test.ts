/**
 * Tests for the seeded daily tip rotation (src/utils/tipsRotation.ts).
 */
import { describe, it, expect } from 'vitest';
import {
  seededShuffle,
  getDaySeed,
  pickContextTips,
  buildDailyTips,
  DAILY_TIP_LIMIT,
  MAX_CONTEXT_TIPS,
} from './tipsRotation';

const makeTips = (count: number) => Array.from({ length: count }, (_, i) => `Tip ${i + 1}`);

describe('seededShuffle', () => {
  it('is deterministic for the same seed', () => {
    const tips = makeTips(50);
    expect(seededShuffle(tips, 42)).toEqual(seededShuffle(tips, 42));
  });

  it('does not mutate the source array', () => {
    const tips = makeTips(20);
    const copy = [...tips];
    seededShuffle(tips, 7);
    expect(tips).toEqual(copy);
  });

  it('keeps all elements', () => {
    const tips = makeTips(30);
    expect(seededShuffle(tips, 99).sort()).toEqual(tips.sort());
  });
});

describe('getDaySeed', () => {
  it('is stable within the same day and changes across days', () => {
    const morning = new Date(2026, 5, 15, 8, 0, 0);
    const evening = new Date(2026, 5, 15, 22, 30, 0);
    const nextDay = new Date(2026, 5, 16, 8, 0, 0);
    expect(getDaySeed(morning)).toBe(getDaySeed(evening));
    expect(getDaySeed(morning)).not.toBe(getDaySeed(nextDay));
  });
});

describe('pickContextTips', () => {
  it('picks at most MAX_CONTEXT_TIPS unique tips from pools', () => {
    const pools = [
      ['A1', 'A2', 'A3'],
      ['B1', 'B2', 'B3'],
    ];
    const picked = pickContextTips(pools, 5);
    expect(picked.length).toBeLessThanOrEqual(MAX_CONTEXT_TIPS);
    expect(new Set(picked).size).toBe(picked.length);
  });

  it('is deterministic for the same seed', () => {
    const pools = [
      ['A1', 'A2'],
      ['B1', 'B2', 'B3'],
    ];
    expect(pickContextTips(pools, 11)).toEqual(pickContextTips(pools, 11));
  });

  it('returns empty array for empty pools', () => {
    expect(pickContextTips([], 3)).toEqual([]);
    expect(pickContextTips([[]], 3)).toEqual([]);
  });

  it('drops empty strings and duplicates', () => {
    const picked = pickContextTips([['A', '', 'A'], ['B']], 1, 10);
    expect(picked.sort()).toEqual(['A', 'B']);
  });
});

describe('buildDailyTips', () => {
  const tips = makeTips(90);

  it('returns DAILY_TIP_LIMIT tips from a large pool', () => {
    const daily = buildDailyTips(tips, [], 5);
    expect(daily).toHaveLength(DAILY_TIP_LIMIT);
  });

  it('is deterministic for the same day seed', () => {
    expect(buildDailyTips(tips, [], 17)).toEqual(buildDailyTips(tips, [], 17));
  });

  it('varies across different day seeds', () => {
    expect(buildDailyTips(tips, [], 17)).not.toEqual(buildDailyTips(tips, [], 18));
  });

  it('contains no duplicates', () => {
    const daily = buildDailyTips(tips, [['Tip 1', 'Tip 2']], 5);
    expect(new Set(daily).size).toBe(daily.length);
  });

  it('returns all tips without rotation when pool is small', () => {
    const small = makeTips(6);
    expect(buildDailyTips(small, [], 5)).toEqual(small);
  });

  it('returns empty array for empty input', () => {
    expect(buildDailyTips([], [], 5)).toEqual([]);
  });

  it('mixes contextual tips into the daily selection', () => {
    const contextPool = ['Context tip A', 'Context tip B', 'Context tip C', 'Context tip D'];
    const daily = buildDailyTips(tips, [contextPool], 5);
    const contextCount = daily.filter((tip) => contextPool.includes(tip)).length;
    expect(contextCount).toBeGreaterThan(0);
    expect(contextCount).toBeLessThanOrEqual(MAX_CONTEXT_TIPS);
    expect(daily).toHaveLength(DAILY_TIP_LIMIT);
  });

  it('keeps the total size at the limit even with multiple pools', () => {
    const daily = buildDailyTips(
      tips,
      [
        ['Goal A1', 'Goal A2', 'Goal A3'],
        ['Skin B1', 'Skin B2', 'Skin B3'],
      ],
      9,
    );
    expect(daily).toHaveLength(DAILY_TIP_LIMIT);
    expect(new Set(daily).size).toBe(DAILY_TIP_LIMIT);
  });

  it('uses the pool size from i18n reality (90 tips, limit 10)', () => {
    // Simulates the real HomeScreen flow with context pools from goals + skin type.
    const daily = buildDailyTips(
      makeTips(90),
      [
        ['G1', 'G2', 'G3'],
        ['S1', 'S2', 'S3'],
      ],
      getDaySeed(),
    );
    expect(daily).toHaveLength(DAILY_TIP_LIMIT);
    expect(new Set(daily).size).toBe(DAILY_TIP_LIMIT);
  });
});
