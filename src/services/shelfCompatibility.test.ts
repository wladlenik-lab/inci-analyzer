import { describe, it, expect } from 'vitest';
import type { CosmeticBagItem } from '../types';
import {
  countShelfInternalConflicts,
  detectActiveFamilies,
  evaluateShelfCompatibility,
} from './shelfCompatibility';

const shelfItem = (id: string, name: string, inci: string[]): CosmeticBagItem => ({
  id,
  name,
  productType: 'serum',
  ingredients: inci.map((n, position) => ({
    name: n,
    rating: 'good',
    functions: [],
    concentration: 'medium',
    isMarketing: false,
    position,
  })),
  addedAt: '2026-01-01',
  timeOfDay: 'pm',
});

describe('shelfCompatibility', () => {
  it('ignores trace citric acid pH adjusters deep in INCI list', () => {
    const fams = detectActiveFamilies([
      'Aqua',
      'Glycerin',
      'Niacinamide',
      'Panthenol',
      'Butylene Glycol',
      'Carbomer',
      'Phenoxyethanol',
      'Citric Acid',
    ]);
    expect(fams.has('niacinamide')).toBe(true);
    expect(fams.has('aha')).toBe(false);
  });

  it('detects Retinoid × AHA conflict against existing shelf item', () => {
    const shelf = [shelfItem('s1', 'Night Retinol 0.3%', ['Aqua', 'Squalane', 'Retinol'])];
    const report = evaluateShelfCompatibility(['Aqua', 'Glycolic Acid', 'Glycerin'], shelf);
    expect(report.status).toBe('conflict');
    expect(report.conflicts).toHaveLength(1);
    expect(report.conflicts[0].shelfItemName).toBe('Night Retinol 0.3%');
    expect(report.conflicts[0].severity).toBe('high');
  });

  it('reports compatible + active overlap when both contain Niacinamide', () => {
    const shelf = [shelfItem('s1', 'Morning Serum', ['Aqua', 'Niacinamide', 'Panthenol'])];
    const report = evaluateShelfCompatibility(['Aqua', 'Niacinamide', 'Ceramide NP'], shelf);
    expect(report.status).toBe('compatible');
    expect(report.conflicts).toHaveLength(0);
    expect(report.duplicates.map((d) => d.family)).toEqual(['niacinamide']);
  });

  it('counts internal shelf conflicts excluding archived products', () => {
    const items: CosmeticBagItem[] = [
      shelfItem('1', 'Retinol', ['Aqua', 'Retinol']),
      shelfItem('2', 'Glycolic Toner', ['Aqua', 'Glycolic Acid']),
      { ...shelfItem('3', 'Archived BPO', ['Aqua', 'Benzoyl Peroxide']), archived: true },
    ];
    expect(countShelfInternalConflicts(items)).toBe(1);
  });

  it('detects duplicate product on active shelf via catalogProductId or brand+name', () => {
    const shelf: CosmeticBagItem[] = [
      {
        ...shelfItem('s1', 'La Roche-Posay Effaclar Duo+M', [
          'Aqua',
          'Niacinamide',
          'Salicylic Acid',
        ]),
        catalogProductId: 'seed:lrp-effaclar-duo-m',
      },
    ];
    const byId = evaluateShelfCompatibility(
      ['Aqua', 'Niacinamide', 'Salicylic Acid'],
      shelf,
      undefined,
      {
        catalogProductId: 'seed:lrp-effaclar-duo-m',
        name: 'Effaclar Duo+M',
        brand: 'La Roche-Posay',
      },
    );
    expect(byId.status).toBe('duplicate');
    expect(byId.duplicateProducts).toEqual([
      { shelfItemId: 's1', shelfItemName: 'La Roche-Posay Effaclar Duo+M' },
    ]);

    const byBrandAndName = evaluateShelfCompatibility(
      ['Aqua', 'Niacinamide', 'Salicylic Acid'],
      shelf,
      undefined,
      { name: 'Effaclar Duo+M', brand: 'La Roche-Posay' },
    );
    expect(byBrandAndName.status).toBe('duplicate');
    expect(byBrandAndName.duplicateProducts).toHaveLength(1);
  });
});
