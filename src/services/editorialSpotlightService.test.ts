import { describe, expect, it, beforeEach } from 'vitest';
import { SEED_EDITORIAL_SPOTLIGHTS } from '../data/editorialSpotlights';
import { clearSpotlightEvalCacheForTests, evaluateSpotlight } from './editorialSpotlightService';
import type { UserProfile } from '../types';

const profile: UserProfile = {
  skinType: 'combination',
  sensitivity: 'medium',
  concerns: ['hydration'],
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'light',
};

describe('editorialSpotlightService (9.8)', () => {
  beforeEach(() => clearSpotlightEvalCacheForTests());

  it('evaluates spotlights live through the local analyzer and separates justified vs overhyped', async () => {
    const boj = SEED_EDITORIAL_SPOTLIGHTS.find((s) => s.slug === 'boj-relief-sun-spf50')!;
    const viralPerfumed = SEED_EDITORIAL_SPOTLIGHTS.find(
      (s) => s.slug === 'viral-fragranced-glow-template',
    )!;

    const evalBoj = await evaluateSpotlight(boj, profile);
    const evalViral = await evaluateSpotlight(viralPerfumed, profile);

    expect(evalBoj.score).toBeGreaterThan(evalViral.score);
    expect(evalBoj.verdictTier).not.toBe('overhyped');
    expect(evalViral.verdictTier).toBe('overhyped');
    expect(evalViral.warningCount).toBeGreaterThanOrEqual(4);
  });
});
