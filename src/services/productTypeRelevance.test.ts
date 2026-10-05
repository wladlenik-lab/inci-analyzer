import { describe, expect, it } from 'vitest';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import { scoreProductTypeRelevance, relevantDisplayFunctions } from './productTypeRelevance';

function makeEntry(name: string, overrides: Partial<IngredientDBEntry> = {}): IngredientDBEntry {
  return {
    name,
    aliases: [],
    category: 'other',
    rating: 'good',
    pregnancySafe: true,
    comedogenic: 0,
    functions: [],
    conflicts: [],
    synergies: [],
    skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
    uvFilterGeneration: null,
    minEffectivePct: null,
    maxSafePct: null,
    typicalConcentration: '',
    fungalAcneSafe: true,
    endocrineDisruptor: false,
    carcinogenFlag: false,
    allergenFlag: false,
    description: '',
    notes: '',
    source: 'test',
    tier: 1,
    verified: true,
    ...overrides,
  };
}

describe('scoreProductTypeRelevance', () => {
  it('boosts postbiotic ferment relevance for essences', () => {
    const ferment = makeEntry('Saccharomyces Ferment Filtrate');

    expect(scoreProductTypeRelevance('essence', ferment)).toBeGreaterThanOrEqual(0.95);
    expect(scoreProductTypeRelevance('cream', ferment)).toBeLessThan(
      scoreProductTypeRelevance('essence', ferment),
    );
  });

  it('treats growth-factor peptides as primary anti-aging families in serums', () => {
    const growthFactor = makeEntry('sh-Oligopeptide-1');

    expect(scoreProductTypeRelevance('serum', growthFactor)).toBeGreaterThanOrEqual(0.98);
    expect(scoreProductTypeRelevance('toner', growthFactor)).toBeLessThan(
      scoreProductTypeRelevance('serum', growthFactor),
    );
  });
});

describe('relevantDisplayFunctions', () => {
  it('drops off-domain "oral care" on a face product (the WATER case)', () => {
    const water = ['solvent', 'skin_conditioning', 'oral_care'];
    expect(relevantDisplayFunctions(water, 'serum')).toEqual(['solvent', 'skin_conditioning']);
  });
  it('drops hair-only functions on a face product but keeps them on hair', () => {
    const fns = ['hair_conditioning', 'frizz_control', 'antioxidant'];
    expect(relevantDisplayFunctions(fns, 'cream')).toEqual(['antioxidant']);
    expect(relevantDisplayFunctions(fns, 'shampoo')).toEqual(fns);
  });
  it('normalizes spacing/case and tolerates empty/undefined input', () => {
    expect(relevantDisplayFunctions(['Oral Care', 'Bond Repair'], 'serum')).toEqual([]);
    expect(relevantDisplayFunctions(undefined, 'serum')).toEqual([]);
    expect(relevantDisplayFunctions([], undefined)).toEqual([]);
  });
});
