import { describe, expect, it } from 'vitest';
import { normalizeIngredientName } from './ingestRegistry';

describe('slash alias normalization uses an explicit allowlist', () => {
  it('collapses reviewed label-name synonyms', () => {
    expect(normalizeIngredientName('Aqua/Water/Eau')).toBe('aqua');
    expect(normalizeIngredientName('Shea Butter/Butyrospermum Parkii Butter')).toBe(
      'butyrospermum parkii butter',
    );
    expect(normalizeIngredientName('Parfum/Fragrance')).toBe('parfum');
    expect(normalizeIngredientName('Paraffinum Liquidum/Mineral Oil')).toBe('paraffinum liquidum');
    expect(normalizeIngredientName('Mineral Oil/Paraffinum Liquidum')).toBe('paraffinum liquidum');
  });

  it('preserves slash compounds and names without an explicit alias rule', () => {
    expect(normalizeIngredientName('Caprylic/Capric Triglyceride')).toBe(
      'caprylic/capric triglyceride',
    );
    expect(normalizeIngredientName('Leuconostoc/Radish Root Ferment Filtrate')).toBe(
      'leuconostoc/radish root ferment filtrate',
    );
    expect(normalizeIngredientName('PEG/PPG-10/1 Dimethicone')).toBe('peg/ppg-10/1 dimethicone');
  });
});
