/**
 * scoringTruth.test.ts — property-тесты «честности» скоринга v2
 * (Scoring Truth Upgrade): якоря 1% line, монотонность, непрерывность,
 * отсутствие сверхдоверия маркетинговым %.
 */
import { describe, expect, it } from 'vitest';
import {
  estimateConcentrationByPosition,
  buildConcentrationAnalysis,
} from '../concentrationService';
import { computeUniversalOverallScoreBreakdown } from './universalScore';
import type { Ingredient } from '../../types';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';

const EMPTY_DB = new Map<string, IngredientDBEntry>();
const clean = (n: string) => n.toLowerCase().trim();

function makeIngredients(names: string[]): Ingredient[] {
  return names.map((name, idx) => ({
    name,
    rating: 'unknown',
    functions: [],
    concentration: '',
    isMarketing: false,
    position: idx,
  }));
}

describe('anchor-based concentration model v2', () => {
  it('caps everything after phenoxyethanol at ≤1%', () => {
    const names = [
      'Aqua',
      'Glycerin',
      'Butylene Glycol',
      'Niacinamide',
      'Panthenol',
      'Allantoin',
      'Betaine',
      'Trehalose',
      'Adenosine',
      'Phenoxyethanol',
      'Niacinamide',
      'Retinol',
      'Parfum',
    ];
    const est = estimateConcentrationByPosition(
      makeIngredients(names),
      names.length,
      EMPTY_DB,
      clean,
    );
    const phenoPos = names.indexOf('Phenoxyethanol');
    expect(est[phenoPos].estimatedPct).toBeLessThanOrEqual(1);
    for (let i = phenoPos + 1; i < names.length; i++) {
      expect(est[i].estimatedPct).toBeLessThanOrEqual(1);
    }
    // Актив после якоря не получает сверхдоверия.
    for (let i = phenoPos + 1; i < names.length; i++) {
      expect(est[i].confidence).not.toBe('high');
    }
  });

  it('declared concentration is a strict anchor for later positions', () => {
    const names = ['Aqua', 'Niacinamide', 'Glycerin', 'Panthenol', 'Retinol'];
    const ings = makeIngredients(names);
    ings[1].concentration = '2%';
    const est = estimateConcentrationByPosition(ings, names.length, EMPTY_DB, clean);
    expect(est[1].estimatedPct).toBe(2);
    expect(est[1].source).toBe('declared_by_brand');
    for (let i = 2; i < names.length; i++) {
      expect(est[i].estimatedPct).toBeLessThanOrEqual(2);
    }
  });

  it('is monotonic: estimates never increase down the INCI list', () => {
    const names = Array.from({ length: 24 }, (_, i) => (i === 0 ? 'Aqua' : `Ingredient ${i}`));
    names[10] = 'Phenoxyethanol';
    const est = estimateConcentrationByPosition(
      makeIngredients(names),
      names.length,
      EMPTY_DB,
      clean,
    );
    for (let i = 1; i < est.length; i++) {
      expect(est[i].estimatedPct).toBeLessThanOrEqual(est[i - 1].estimatedPct);
    }
  });

  it('position-only estimates never claim high confidence', () => {
    const names = ['Aqua', 'Glycerin', 'Niacinamide', 'Panthenol', 'Parfum'];
    const est = estimateConcentrationByPosition(
      makeIngredients(names),
      names.length,
      EMPTY_DB,
      clean,
    );
    for (const e of est) {
      if (e.source === 'inci_position_estimate') {
        expect(e.confidence).not.toBe('high');
      }
    }
  });
});

describe('evidence honesty', () => {
  it('declared % without a DB threshold never becomes "above effective"', () => {
    const names = ['Aqua', 'Glycerin', 'Panthenol', 'Some Rare Extract'];
    const ings = makeIngredients(names);
    ings[3].concentration = '5%';
    const ca = buildConcentrationAnalysis(ings, names, EMPTY_DB, clean, 'serum');
    const signal = ca.activeSignals?.find((s) => s.name === 'Some Rare Extract');
    expect(signal).toBeTruthy();
    expect(signal?.verdict).toBe('possible_working_range');
    expect(signal?.verdict).not.toBe('above_effective_threshold');
  });
});

describe('universal score monotonicity', () => {
  const base = makeIngredients([
    'Aqua',
    'Glycerin',
    'Niacinamide',
    'Panthenol',
    'Allantoin',
    'Carbomer',
    'Phenoxyethanol',
  ]);

  it('adding an irritant never raises the score', () => {
    const withFragrance = [...base, makeIngredients(['Parfum'])[0]];
    const a = computeUniversalOverallScoreBreakdown(base, EMPTY_DB, {});
    const b = computeUniversalOverallScoreBreakdown(withFragrance, EMPTY_DB, {});
    expect(b.score).toBeLessThanOrEqual(a.score);
  });

  it('adding alcohol denat early never raises the score', () => {
    const withAlcohol = [base[0], makeIngredients(['Alcohol Denat'])[0], ...base.slice(1)].map(
      (ing, idx) => ({ ...ing, position: idx }),
    );
    const a = computeUniversalOverallScoreBreakdown(base, EMPTY_DB, {});
    const b = computeUniversalOverallScoreBreakdown(withAlcohol, EMPTY_DB, {});
    expect(b.score).toBeLessThanOrEqual(a.score);
  });

  it('rinse-off surfactant system softens harsh-surfactant penalty vs leave-on architecture', () => {
    const leaveOn = makeIngredients(['Aqua', 'Sodium Lauryl Sulfate', 'Glycerin', 'Panthenol']);
    const rinseOff = makeIngredients([
      'Aqua',
      'Sodium Lauryl Sulfate',
      'Cocamidopropyl Betaine',
      'Sodium Cocoyl Isethionate',
      'Glycerin',
    ]);
    const a = computeUniversalOverallScoreBreakdown(leaveOn, EMPTY_DB, {});
    const b = computeUniversalOverallScoreBreakdown(rinseOff, EMPTY_DB, {});
    expect(b.parts.irritants).toBeGreaterThan(a.parts.irritants); // меньший по модулю штраф
  });
});
