import { describe, expect, it } from 'vitest';
import type { MatchProduct } from './types';
import {
  damerauLevenshtein,
  phoneticFold,
  suggestCatalogProducts,
  swapKeyboardLayout,
} from './catalogAutocomplete';

const make = (
  i: string,
  b: string,
  n: string,
  c: MatchProduct['c'],
  extra: Partial<MatchProduct> = {},
): MatchProduct => ({
  i,
  b,
  n,
  c,
  ci: ['aqua', 'glycerin', 'niacinamide'],
  tr: ['no-fragrance'],
  t: 1,
  img: '',
  q: 80,
  pop: 50,
  src: 'obf',
  ...extra,
});

const catalog: MatchProduct[] = [
  make('obf:celimax-pads', 'Absorblab Co. ltd.', 'Celimax Ji Woo Gae Blemish Toner Pads', [
    'toner',
    'pads',
  ]),
  make('obf:cerave-cream', 'CeraVe', 'Moisturising Cream', ['cream'], { q: 90 }),
  make('obf:cosrx-cleanser', 'COSRX', 'Low pH Good Morning Gel Cleanser', ['cleanser'], { q: 88 }),
  make('obf:loreal-serum', "L'Oréal Paris", 'Revitalift Filler Hyaluronic Serum', ['serum'], {
    q: 82,
  }),
  make('obf:boj-spf', 'Beauty of Joseon', 'Relief Sun Rice + Probiotics SPF50+', ['spf'], {
    q: 94,
  }),
  make('obf:lrp-b5', 'La Roche-Posay', 'Cicaplast Baume B5+', ['cream'], { q: 92 }),
  make('obf:zelens-oil', 'Zelens', 'Power D Fortifying Facial Oil', ['cream'], { q: 75 }),
  make('obf:nivea-lip', 'Nivea', 'Lipstick Matte Red', ['cream'], { q: 80 }), // decorative — filtered out
];

describe('catalogAutocomplete (9.1)', () => {
  it('folds Celimax, Celemax, селемакс, силимакс, целимакс to the same phonetic skeleton', () => {
    const keys = ['Celimax', 'Celemax', 'селемакс', 'силимакс', 'целимакс', 'Селлимакс'].map(
      phoneticFold,
    );
    expect(new Set(keys).size).toBe(1);
    expect(keys[0]).toBe('silimaks');
  });

  it('finds Celimax via exact name, typo, Russian phonetic translit, and wrong keyboard layout', () => {
    for (const q of [
      'Celimax',
      'Celemax',
      'Cleimax',
      'селемакс',
      'силимакс',
      'целимакс',
      'сёлемакс',
      'судшьфч', // `celimax` typed on RU keyboard layout
    ]) {
      const hits = suggestCatalogProducts(catalog, q);
      expect(hits.length, `query «${q}» should match Celimax`).toBeGreaterThan(0);
      expect(hits[0].product.i, `query «${q}» should rank Celimax #1`).toBe('obf:celimax-pads');
    }
  });

  it('handles Russian е/ё, diacritics, apostrophes, and cross-script brand names', () => {
    expect(suggestCatalogProducts(catalog, 'лореаль')[0]?.product.i).toBe('obf:loreal-serum');
    expect(suggestCatalogProducts(catalog, 'лорёаль')[0]?.product.i).toBe('obf:loreal-serum');
    expect(suggestCatalogProducts(catalog, 'loreal')[0]?.product.i).toBe('obf:loreal-serum');
    expect(suggestCatalogProducts(catalog, 'цераве')[0]?.product.i).toBe('obf:cerave-cream');
    expect(suggestCatalogProducts(catalog, 'сераве')[0]?.product.i).toBe('obf:cerave-cream');
    expect(suggestCatalogProducts(catalog, 'косркс')[0]?.product.i).toBe('obf:cosrx-cleanser');
    expect(suggestCatalogProducts(catalog, 'ла рош')[0]?.product.i).toBe('obf:lrp-b5');
  });

  it('strictly prioritizes exact/prefix matches above fuzzy/phonetic neighbors', () => {
    const hits = suggestCatalogProducts(catalog, 'CeraVe');
    expect(hits[0].product.i).toBe('obf:cerave-cream');
    expect(hits[0].matchedBy).toBe('exact');
    expect(hits.map((h) => h.product.i)).not.toContain('obf:nivea-lip');
  });

  it('supports multi-word mixed-script queries like «селемакс toner»', () => {
    const hits = suggestCatalogProducts(catalog, 'селемакс toner');
    expect(hits[0]?.product.i).toBe('obf:celimax-pads');
  });

  it('treats adjacent transpositions as distance 1 and swaps keyboard layouts cleanly', () => {
    expect(damerauLevenshtein('cleimax', 'celimax', 2)).toBe(1);
    expect(swapKeyboardLayout('судшьфч')).toBe('celimax');
  });
});
