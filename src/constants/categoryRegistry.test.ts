import { describe, expect, it } from 'vitest';
import {
  CATEGORY_DOMAINS,
  ENABLED_CATEGORY_DOMAINS,
  getCategoryDomain,
  getDomainForProductType,
  getSubcategoriesForDomain,
} from './categoryRegistry';
import { initializeIngredientsCache, resolveIngredients } from '../services/cosingResolver';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';

describe('categoryRegistry & CAS/EC lookup (9.6)', () => {
  it('exposes face and hair as enabled domains and keeps future body/makeup scaffolded', () => {
    expect(ENABLED_CATEGORY_DOMAINS.map((d) => d.id)).toEqual(['face', 'hair']);
    expect(CATEGORY_DOMAINS.map((d) => d.id)).toEqual(['face', 'hair', 'body', 'makeup']);
    expect(getSubcategoriesForDomain('face').length).toBeGreaterThanOrEqual(13);
    expect(getSubcategoriesForDomain('hair').length).toBeGreaterThanOrEqual(10);
    expect(getDomainForProductType('shampoo').id).toBe('hair');
    expect(getDomainForProductType('serum').id).toBe('face');
    // Disabled future domain falls back cleanly to first enabled domain
    expect(getCategoryDomain('body').id).toBe('face');
  });

  it('resolves ingredients directly by CAS and EC numbers without overwriting INCI names', () => {
    const entries: IngredientDBEntry[] = [
      {
        name: 'NIACINAMIDE',
        aliases: ['Vitamin B3'],
        category: 'active',
        rating: 'good',
        pregnancySafe: true,
        comedogenic: 0,
        functions: ['brightening'],
        casNumbers: ['98-92-0'],
        ecNumbers: ['202-713-4'],
      } as IngredientDBEntry,
    ];
    initializeIngredientsCache(entries);
    const resolved = resolveIngredients(['98-92-0', 'CAS 98-92-0', '202-713-4']);
    expect(resolved.get('98-92-0')?.name).toBe('NIACINAMIDE');
    expect(resolved.get('cas 98-92-0')?.name).toBe('NIACINAMIDE');
    expect(resolved.get('202-713-4')?.name).toBe('NIACINAMIDE');
  });
});
