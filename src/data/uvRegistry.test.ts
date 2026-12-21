import { describe, expect, it } from 'vitest';
import { findUvFilter, findUvRegulatoryRecord, isUvFilterIdentity } from './uvRegistry';

describe('uvRegistry uses exact INCI and CAS identities', () => {
  it('resolves known aliases and rejects containing names', () => {
    expect(findUvFilter('ETHYLHEXYL METHOXYCINNAMATE')?.id).toBe('octinoxate');
    expect(findUvFilter('Sodium Tinosorb S')).toBeUndefined();
    expect(isUvFilterIdentity('Homosalate')).toBe(true);
    expect(isUvFilterIdentity('Polyacrylate-45')).toBe(false);
  });

  it('exposes current EU limits and identifiers from Annex VI', () => {
    const record = findUvRegulatoryRecord('Homosalate', '118-56-9');
    expect(record?.referenceNumber).toBe('3');
    expect(record?.maximumConcentration).toBe('7,34 %');
    expect(record?.productTypes).toContain('Face products');
    expect(findUvFilter('Homosalate')?.casNumbers).toContain('118-56-9');
  });
});
