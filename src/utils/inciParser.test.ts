/**
 * INCI Parser Tests
 */

import { describe, it, expect } from 'vitest';
import { extractInciList, normalizeInci, extractConcentration } from './inciParser';

describe('normalizeInci', () => {
  it('splits by commas', () => {
    const result = normalizeInci('Water, Glycerin, Niacinamide');
    expect(result).toEqual(['Water', 'Glycerin', 'Niacinamide']);
  });

  it('splits by semicolons', () => {
    const result = normalizeInci('Water; Glycerin; Niacinamide');
    expect(result).toEqual(['Water', 'Glycerin', 'Niacinamide']);
  });

  it('splits by newlines', () => {
    const result = normalizeInci('Water\nGlycerin\nNiacinamide');
    expect(result).toEqual(['Water', 'Glycerin', 'Niacinamide']);
  });

  it('resolves slash aliases (Aqua/Water/Eau → Aqua)', () => {
    const result = normalizeInci('Aqua/Water/Eau, Glycerin');
    expect(result).toContain('Aqua');
    expect(result).not.toContain('Aqua/Water/Eau');
  });

  it('strips parenthetical synonyms (Water (Aqua) → Water)', () => {
    const result = normalizeInci('Water (Aqua), Glycerin');
    expect(result).toContain('Water');
    expect(result).not.toContain('Water (Aqua)');
  });

  it('keeps CI color codes intact', () => {
    const result = normalizeInci('Titanium Dioxide (CI 77891)');
    expect(result).toContain('Titanium Dioxide (CI 77891)');
  });

  it('strips percentage suffixes (Glycerin 5% → Glycerin)', () => {
    const result = normalizeInci('Glycerin 5%, Niacinamide 10%');
    expect(result).toContain('Glycerin');
    expect(result).not.toContain('Glycerin 5%');
  });

  it('strips trailing dots (Alcohol Denat. → Alcohol Denat)', () => {
    const result = normalizeInci('Alcohol Denat., Glycerin');
    expect(result).toContain('Alcohol Denat');
  });

  it('preserves numeric fractions (C10/30, PEG/PPG-10/1)', () => {
    const result = normalizeInci('PEG/PPG-10/1 Dimethicone, C10/30');
    expect(result).toContain('PEG/PPG-10/1 Dimethicone');
    expect(result).toContain('C10/30');
  });

  it('filters out short fragments', () => {
    const result = normalizeInci('Water, A, B, OK ingredient');
    expect(result).not.toContain('A');
    expect(result).not.toContain('B');
  });

  it('handles empty string', () => {
    const result = normalizeInci('');
    expect(result).toEqual([]);
  });

  it('handles single ingredient', () => {
    const result = normalizeInci('Water');
    expect(result).toEqual(['Water']);
  });

  it('strips trace annotation from parentheticals', () => {
    const result = normalizeInci('Water, Retinol (trace), Glycerin');
    // normalizeToken strips parenthetical content → 'Retinol'
    expect(result).toContain('Retinol');
    expect(result).not.toContain('Retinol (trace)');
  });

  it('handles mixed delimiters', () => {
    const result = normalizeInci('Water; Glycerin, Niacinamide\nZinc PCA');
    expect(result).toEqual(['Water', 'Glycerin', 'Niacinamide', 'Zinc PCA']);
  });

  it('handles malformed input gracefully', () => {
    const result = normalizeInci(',,, Water ,,, Glycerin ,,,,');
    expect(result).toEqual(['Water', 'Glycerin']);
  });

  it('preserves commas between digits in PPM values (770,000ppm)', () => {
    const result = normalizeInci('Melaleuca Alternifolia Leaf Extract 770,000ppm, Water, Glycerin');
    expect(result).toEqual([
      'Melaleuca Alternifolia Leaf Extract 770,000ppm',
      'Water',
      'Glycerin'
    ]);
  });

  it('preserves commas in large numbers like 1,000,000ppm', () => {
    const result = normalizeInci('Niacinamide 1,000,000ppm, Aqua');
    expect(result).toContain('Niacinamide 1,000,000ppm');
    expect(result).toContain('Aqua');
  });
});

describe('extractConcentration', () => {
  it('extracts simple PPM value', () => {
    expect(extractConcentration('10000ppm')).toBe('10000ppm');
  });

  it('extracts PPM with comma thousands separator', () => {
    expect(extractConcentration('770,000ppm')).toBe('770000ppm');
  });

  it('extracts PPM with multiple comma separators', () => {
    expect(extractConcentration('1,000,000ppm')).toBe('1000000ppm');
  });

  it('extracts PPM with space before unit', () => {
    expect(extractConcentration('500 ppm')).toBe('500ppm');
  });

  it('extracts percentage value', () => {
    expect(extractConcentration('Niacinamide 10%')).toBe('10%');
  });

  it('extracts percentage from equals syntax', () => {
    expect(extractConcentration('Citric Acid = 5%')).toBe('5%');
  });

  it('returns empty for non-concentration tokens', () => {
    expect(extractConcentration('Water')).toBe('');
    expect(extractConcentration('Glycerin')).toBe('');
  });
});

describe('extractInciList', () => {
  it('extracts from "Ingredients:" prefix', () => {
    const result = extractInciList('Ingredients: Water, Glycerin, Niacinamide');
    expect(result).toContain('Water');
    expect(result).toContain('Glycerin');
  });

  it('extracts from "INCI:" prefix', () => {
    const result = extractInciList('INCI: Water, Glycerin');
    expect(result).toContain('Water');
  });

  it('extracts from "Состав:" prefix (Russian)', () => {
    const result = extractInciList('Состав: Вода, Глицерин');
    expect(result).toContain('Вода');
  });

  it('handles OCR text with noise', () => {
    const ocr = 'Ingredients: Water, Glycerin... page 1 www.example.com Niacinamide';
    const result = extractInciList(ocr);
    expect(result).toContain('Water');
    expect(result).toContain('Glycerin');
    // Should filter noise
    expect(result).not.toContain('page 1');
    expect(result).not.toContain('www.example.com');
  });

  it('handles empty input', () => {
    const result = extractInciList('');
    expect(result).toEqual([]);
  });

  it('handles text without "Ingredients" marker', () => {
    const result = extractInciList('Water, Glycerin, Niacinamide');
    expect(result).toContain('Water');
    expect(result).toContain('Glycerin');
  });

  it('processes chemical names with numeric prefixes', () => {
    const result = extractInciList('Water, 1, 2-Hexanediol, Glycerin');
    // The parser handles orphaned numbers; exact join behavior depends on implementation
    expect(result.some(r => r.includes('Hexanediol'))).toBe(true);
    expect(result).toContain('Water');
    expect(result).toContain('Glycerin');
  });
});
