import { describe, it, expect } from 'vitest';
import { findBagDuplicate, normalizeBagComposition, allBagItems } from './bagIdentity';
import type { CosmeticBagItem } from '../types';

const item = (over: Partial<CosmeticBagItem>): CosmeticBagItem =>
  ({
    id: 'x',
    name: 'X',
    productType: 'serum',
    ingredients: [],
    addedAt: '',
    timeOfDay: 'am',
    ...over,
  }) as CosmeticBagItem;

describe('bagIdentity', () => {
  it('normalizes composition whitespace and case', () => {
    expect(normalizeBagComposition('  Aqua,  Glycerin ')).toBe('aqua, glycerin');
  });

  it('dedupes catalog items by catalogProductId', () => {
    const items = [item({ catalogProductId: 'obf:1' })];
    expect(findBagDuplicate(items, { catalogProductId: 'obf:1' })).toBeTruthy();
    expect(findBagDuplicate(items, { catalogProductId: 'obf:2' })).toBeUndefined();
  });

  it('dedupes manual analyses by normalized composition + product type', () => {
    const items = [item({ rawComposition: 'Aqua, Glycerin', productType: 'serum' })];
    expect(
      findBagDuplicate(items, { rawComposition: 'aqua,  glycerin', productType: 'serum' }),
    ).toBeTruthy();
    expect(
      findBagDuplicate(items, { rawComposition: 'aqua, glycerin', productType: 'cream' }),
    ).toBeUndefined();
  });

  it('does not dedupe when composition is missing', () => {
    expect(findBagDuplicate([item({})], { productType: 'serum' })).toBeUndefined();
  });

  it('collects items across active bag and all cards', () => {
    const items = allBagItems({
      cosmeticBag: [item({ id: 'a' })],
      scenarios: [{ items: [item({ id: 'b' })] }, { items: [] }],
    });
    expect(items.map((i) => i.id)).toEqual(['a', 'b']);
  });
});
