/**
 * match-goals.test.ts — goal/question catalog helpers: hair sub-type targeting,
 * concern-based starting-goal seeding, and profile-driven auto-answers.
 */
import { describe, expect, it } from 'vitest';
import {
  goalsFor,
  questionsFor,
  hairSubtypesForGoal,
  startingGoalFor,
  autoAnswers,
  getGoal,
} from './match-goals';

describe('hair goals', () => {
  it('exposes more than the legacy four hair goals', () => {
    expect(goalsFor('hair').length).toBeGreaterThanOrEqual(8);
  });

  it('targets each hair goal at concrete steps', () => {
    expect(hairSubtypesForGoal('hair-dandruff')).toContain('shampoo');
    expect(hairSubtypesForGoal('hair-damage')).toContain('hair_mask');
    expect(hairSubtypesForGoal('hair-heat')).toContain('leave_in');
  });

  it('uses real anti-dandruff actives', () => {
    expect(getGoal('hair-dandruff')?.markers).toContain('zinc pyrithione');
    expect(getGoal('hair-dandruff')?.markers).toContain('piroctone olamine');
  });
});

describe('startingGoalFor', () => {
  it('seeds a face goal from saved concerns', () => {
    expect(startingGoalFor('serum', ['acne'])).toBe('blackheads');
    expect(startingGoalFor('cream', ['dryness'])).toBe('dryness');
  });
  it('seeds a hair goal from hair concerns', () => {
    expect(startingGoalFor('hair', [], ['dandruff'])).toBe('hair-dandruff');
    expect(startingGoalFor('hair', [], ['growth'])).toBe('hair-loss');
  });
  it('returns null when nothing maps or list is empty', () => {
    expect(startingGoalFor('serum', [])).toBeNull();
    expect(startingGoalFor('serum', ['unknown_concern'])).toBeNull();
  });
});

describe('autoAnswers', () => {
  it('pre-answers the reactivity question for high-sensitivity skin', () => {
    expect(autoAnswers('serum', { sensitivity: 'high' })).toEqual({ 'q-react': true });
  });
  it('pre-answers color-treated for hair when flagged', () => {
    expect(autoAnswers('hair', { colorTreated: true })).toEqual({ 'q-hair-treated': true });
  });
  it('adds nothing for a plain profile', () => {
    expect(autoAnswers('serum', { sensitivity: 'low' })).toEqual({});
  });
});

describe('question catalog', () => {
  it('includes the new discriminating hair questions', () => {
    const ids = questionsFor('hair').map((q) => q.id);
    expect(ids).toContain('q-hair-protein');
    expect(ids).toContain('q-hair-heat');
    expect(ids).toContain('q-hair-silicone-free');
  });
});
