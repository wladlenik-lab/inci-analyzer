import { describe, it, expect } from 'vitest';
import {
  hasNormalizedFunction,
  normalizeIngredientFunctionName,
  normalizeIngredientFunctions,
} from '../data/ingestRegistry';

describe('functionNormalization', () => {
  it('canonicalizes common skincare aliases', () => {
    expect(normalizeIngredientFunctionName('anti-aging')).toBe('anti_aging');
    expect(normalizeIngredientFunctionName('barrier repair')).toBe('barrier_repair');
    expect(normalizeIngredientFunctionName('UV protection')).toBe('uv_protection');
    expect(normalizeIngredientFunctionName('sebum regulation')).toBe('sebum_control');
  });

  it('canonicalizes hair and support aliases', () => {
    expect(normalizeIngredientFunctionName('growth stimulation')).toBe('growth_stimulation');
    expect(normalizeIngredientFunctionName('film forming')).toBe('film_forming');
    expect(normalizeIngredientFunctionName('penetration enhancer')).toBe('penetration_enhancer');
  });

  it('normalizes and deduplicates function lists', () => {
    expect(
      normalizeIngredientFunctions([
        'anti-aging',
        'anti_aging',
        'Barrier Repair',
        'barrier_repair',
      ]),
    ).toEqual(['anti_aging', 'barrier_repair']);
  });

  it('checks presence against canonical target', () => {
    expect(hasNormalizedFunction(['UV protection', 'antioxidant'], 'uv_protection')).toBe(true);
    expect(hasNormalizedFunction(['pore minimizing'], 'pore_care')).toBe(true);
  });
});
