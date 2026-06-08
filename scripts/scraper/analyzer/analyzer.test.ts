import { describe, it, expect } from 'vitest';
import type { AnalyzedIngredient } from './types.js';
import { scoreSkinType, scoreAllSkinTypes } from './skin-type.js';
import { analyzeComedogenic } from './comedogenic.js';
import { analyzeUVFilters } from './uv-filter.js';
import { analyzeFungalAcne } from './fungal-acne.js';
import { analyzeEndocrine } from './endocrine.js';
import { parseConcentration, checkConcentrationRanges } from './concentration.js';
import { analyzeRoutine } from './routine.js';
import { scoreProductType } from './product-type.js';
import { generateStructuredReport, buildAnalyzedIngredients } from './report.js';

// Helper
function makeIng(name: string, overrides: Partial<AnalyzedIngredient['entry']> = {}): AnalyzedIngredient {
  return {
    name: name.toLowerCase(),
    displayName: name,
    entry: {
      rating: 1,
      category: 'active',
      pregnancySafe: true,
      comedogenic: 0,
      functions: ['hydration'],
      conflicts: [],
      synergies: [],
      description: '',
      notes: '',
      source: 'known',
      tier: 1,
      verified: true,
      ...overrides,
    } as NonNullable<AnalyzedIngredient['entry']>,
    parsedConcentration: null,
  };
}

/* ── P1.1 Skin-type scoring ── */
describe('P1.1 skin-type scoring', () => {
  it('scores excellent for oily skin when sebum_control present', () => {
    const ings = [
      makeIng('niacinamide', { skinTypeFit: { oily: 1, dry: 0, sensitive: 0, acne: 1 }, functions: ['sebum_control'] }),
    ];
    const res = scoreSkinType(ings, 'oily');
    expect(res.rating).toBe('excellent');
    expect(res.score).toBeGreaterThan(0.5);
  });

  it('scores avoid when ingredient is bad for acne', () => {
    const ings = [
      makeIng('coconut oil', { category: 'emollient', comedogenic: 4, skinTypeFit: { oily: -1, dry: 1, sensitive: 0, acne: -1 } }),
    ];
    const res = scoreSkinType(ings, 'acne');
    expect(res.rating).toBe('avoid');
    expect(res.score).toBeLessThan(-0.5);
  });

  it('returns neutral for unknown ingredients', () => {
    const ings: AnalyzedIngredient[] = [{ name: 'foo', displayName: 'Foo', entry: null, parsedConcentration: null }];
    const res = scoreSkinType(ings, 'dry');
    expect(res.rating).toBe('neutral');
    expect(res.score).toBe(0);
  });

  it('scoreAllSkinTypes returns all 4 keys', () => {
    const ings = [makeIng('water', { skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 } })];
    const all = scoreAllSkinTypes(ings);
    expect(Object.keys(all)).toHaveLength(4);
    expect(all.oily.skinType).toBe('oily');
  });
});

/* ── P1.2 Comedogenic analysis ── */
describe('P1.2 comedogenic analysis', () => {
  it('returns none for safe ingredients', () => {
    const ings = [
      makeIng('glycerin', { category: 'humectant', comedogenic: 0 }),
      makeIng('hyaluronic acid', { category: 'humectant', comedogenic: 0 }),
    ];
    const res = analyzeComedogenic(ings);
    expect(res.riskLevel).toBe('none');
    expect(res.productIndex).toBe(0);
  });

  it('flags high comedogenic ingredients', () => {
    const ings = [
      makeIng('coconut oil', { category: 'emollient', comedogenic: 4 }),
      makeIng('isopropyl myristate', { category: 'emollient', comedogenic: 5 }),
    ];
    const res = analyzeComedogenic(ings);
    expect(res.riskLevel).toBe('very_high');
    expect(res.flaggedIngredients).toHaveLength(2);
    expect(res.flaggedIngredients[0].rating).toBe(5);
  });
});

/* ── P1.3 UV filter analysis ── */
describe('P1.3 UV filter analysis', () => {
  it('detects no UV filters in regular moisturizer', () => {
    const ings = [
      makeIng('glycerin', { category: 'humectant' }),
      makeIng('niacinamide', { category: 'active' }),
    ];
    const res = analyzeUVFilters(ings);
    expect(res.hasUVFilters).toBe(false);
    expect(res.coverage).toBe('none');
  });

  it('detects broad-spectrum mineral sunscreen', () => {
    const ings = [
      makeIng('zinc oxide', { category: 'uv_filter', uvFilterGeneration: 3, endocrineDisruptor: false }),
      makeIng('titanium dioxide', { category: 'uv_filter', uvFilterGeneration: 3 }),
    ];
    const res = analyzeUVFilters(ings);
    expect(res.hasUVFilters).toBe(true);
    expect(res.coverage).toBe('broad_spectrum_mineral');
    expect(res.hasMineral).toBe(true);
    expect(res.stability).toBe('stable');
  });

  it('flags legacy filters like oxybenzone', () => {
    const ings = [
      makeIng('oxybenzone', { category: 'uv_filter', uvFilterGeneration: 1, endocrineDisruptor: true }),
    ];
    const res = analyzeUVFilters(ings);
    expect(res.badFilters).toContain('oxybenzone');
    expect(res.filters[0].endocrineRisk).toBe(true);
  });
});

/* ── P1.4 Concentration detection ── */
describe('P1.4 concentration detection', () => {
  it('parses direct percentage', () => {
    const res = parseConcentration('Niacinamide 5%');
    expect(res.numericValue).toBe(5);
    expect(res.unit).toBe('%');
    expect(res.confidence).toBe('high');
  });

  it('parses range and takes midpoint', () => {
    const res = parseConcentration('Glycerin (5-10%)');
    expect(res.numericValue).toBe(7.5);
    expect(res.confidence).toBe('medium');
  });

  it('returns null for no match', () => {
    const res = parseConcentration('Aqua');
    expect(res.numericValue).toBeNull();
    expect(res.confidence).toBe('low');
  });

  it('checks concentration ranges against database', () => {
    const ings: AnalyzedIngredient[] = [
      { name: 'niacinamide', displayName: 'Niacinamide 2%', entry: { minEffectivePct: 2, maxSafePct: 10, typicalConcentration: '2-5%' } as any, parsedConcentration: parseConcentration('Niacinamide 2%') },
      { name: 'retinol', displayName: 'Retinol 5%', entry: { minEffectivePct: 0.1, maxSafePct: 1, typicalConcentration: '0.1-1%' } as any, parsedConcentration: parseConcentration('Retinol 5%') },
    ];
    const checks = checkConcentrationRanges(ings);
    expect(checks[0].withinRange).toBe(true);
    expect(checks[1].withinRange).toBe(false);
  });
});

/* ── P1.5 Fungal acne ── */
describe('P1.5 fungal acne analysis', () => {
  it('marks safe when all ingredients are safe', () => {
    const ings = [
      makeIng('niacinamide', { fungalAcneSafe: true }),
      makeIng('glycerin', { category: 'humectant', fungalAcneSafe: true }),
    ];
    const res = analyzeFungalAcne(ings);
    expect(res.isSafe).toBe(true);
    expect(res.flaggedIngredients).toHaveLength(0);
  });

  it('flags unsafe oils', () => {
    const ings = [
      makeIng('coconut oil', { category: 'emollient', fungalAcneSafe: false }),
    ];
    const res = analyzeFungalAcne(ings);
    expect(res.isSafe).toBe(false);
    expect(res.flaggedIngredients).toHaveLength(1);
  });
});

/* ── P1.6 Endocrine ── */
describe('P1.6 endocrine analysis', () => {
  it('detects no disruptors in clean product', () => {
    const ings = [makeIng('glycerin', { endocrineDisruptor: false })];
    const res = analyzeEndocrine(ings);
    expect(res.hasDisruptors).toBe(false);
    expect(res.severityScore).toBe(0);
  });

  it('flags oxybenzone with high severity', () => {
    const ings = [makeIng('oxybenzone', { category: 'uv_filter', endocrineDisruptor: true })];
    const res = analyzeEndocrine(ings);
    expect(res.hasDisruptors).toBe(true);
    expect(res.disruptors[0].severity).toBe('high');
    expect(res.severityScore).toBeGreaterThan(0);
  });
});

/* ── P1.7 Routine analysis ── */
describe('P1.7 routine analysis', () => {
  it('detects retinol + benzoyl peroxide conflict', () => {
    const routine = [
      {
        name: 'Night Serum',
        category: 'serum',
        ingredients: [makeIng('retinol', { category: 'active' })],
      },
      {
        name: 'Acne Gel',
        category: 'treatment',
        ingredients: [makeIng('benzoyl peroxide', { category: 'active' })],
      },
    ];
    const res = analyzeRoutine(routine);
    expect(res.conflicts.length).toBeGreaterThan(0);
    expect(res.conflicts[0].severity).toBe('high');
  });

  it('flags missing sunscreen step', () => {
    const routine = [
      { name: 'Cleanser', category: 'cleanser', ingredients: [makeIng('sodium lauroyl sarcosinate', { category: 'surfactant' })] },
      { name: 'Moisturizer', category: 'moisturizer', ingredients: [makeIng('glycerin', { category: 'humectant' })] },
    ];
    const res = analyzeRoutine(routine);
    expect(res.missingSteps).toContain('Sunscreen (AM)');
  });
});

/* ── P1.8 Product-type scoring ── */
describe('P1.8 product-type scoring', () => {
  it('sunscreen with ZnO scores high', () => {
    const ings = [
      makeIng('zinc oxide', { category: 'uv_filter', functions: ['uv_protection'] }),
      makeIng('glycerin', { category: 'humectant', functions: ['hydration'] }),
    ];
    const res = scoreProductType(ings, 'sunscreen');
    expect(res.fitScore).toBeGreaterThan(60);
    expect(res.requiredPresent).toContain('uv_filter');
  });

  it('cleanser missing surfactant scores low', () => {
    const ings = [makeIng('glycerin', { category: 'humectant' })];
    const res = scoreProductType(ings, 'cleanser');
    expect(res.fitScore).toBeLessThan(50);
    expect(res.requiredMissing).toContain('surfactant');
  });
});

/* ── P1.9 Structured report ── */
describe('P1.9 structured report', () => {
  it('generates complete report', () => {
    const raw = ['Niacinamide 5%', 'Zinc Oxide', 'Glycerin', 'Oxybenzone 3%'];
    const ings = buildAnalyzedIngredients(raw);
    const report = generateStructuredReport(ings, { productName: 'Test SPF', claimedCategory: 'sunscreen' });

    expect(report.productName).toBe('Test SPF');
    expect(report.ingredientsAnalyzed).toBe(4);
    expect(report.overallScore).toBeGreaterThanOrEqual(0);
    expect(report.overallScore).toBeLessThanOrEqual(100);
    expect(report.sections.safety).toBeDefined();
    expect(report.sections.skinTypeFit.oily).toBeDefined();
    expect(report.sections.comedogenic).toBeDefined();
    expect(report.sections.uvProtection).toBeDefined();
    expect(report.sections.fungalAcne).toBeDefined();
    expect(report.sections.concentration).toBeDefined();
    expect(report.sections.conflictsAndSynergies).toBeDefined();
    expect(report.sections.productFit).toBeDefined();
    expect(report.verdict.length).toBeGreaterThan(0);
  });
});

/* ── Integration / smoke test ── */
describe('Integration: full pipeline on real KNOWN_DATABASE entries', () => {
  it('handles a realistic sunscreen composition', () => {
    const raw = [
      'Aqua', 'Zinc Oxide', 'Titanium Dioxide', 'Glycerin',
      'Niacinamide', 'Panthenol', 'Hyaluronic Acid',
    ];
    const ings = buildAnalyzedIngredients(raw);
    const report = generateStructuredReport(ings, { claimedCategory: 'sunscreen' });

    expect(report.sections.uvProtection.hasUVFilters).toBe(true);
    expect(report.sections.uvProtection.coverage).toMatch(/broad_spectrum/);
    expect(report.sections.fungalAcne.isSafe).toBe(true);
    expect(report.sections.endocrine.hasDisruptors).toBe(false);
    expect(report.overallScore).toBeGreaterThan(60);
  });
});
