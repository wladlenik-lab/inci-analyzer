import { describe, it, expect } from 'vitest';
import type { MatchProduct } from './types';
import {
  brandToSlug,
  buildBrandCatalog,
  canonicalBrandOf,
  findBrandBySlug,
  suggestBrands,
} from './brandCatalog';

const mk = (overrides: Partial<MatchProduct>): MatchProduct => ({
  i: overrides.i ?? 'p-1',
  b: overrides.b ?? 'CeraVe',
  n: overrides.n ?? 'Foaming Cleanser',
  c: overrides.c ?? ['cleanser'],
  ci: overrides.ci ?? ['aqua', 'ceramide np', 'niacinamide'],
  tr: overrides.tr ?? [],
  q: overrides.q ?? 86,
  t: overrides.t ?? 2,
  img: overrides.img ?? '',
  src: overrides.src ?? 'obf',
  ...overrides,
});

describe('brandCatalog', () => {
  const sample: MatchProduct[] = [
    mk({ i: '1', b: 'CeraVe', n: 'Foaming Cleanser', c: ['cleanser'], q: 88, tr: [] }),
    mk({ i: '2', b: 'CeraVe', n: 'Moisturising Cream', c: ['cream'], q: 90, tr: [] }),
    mk({ i: '3', b: 'CeraVe', n: 'AM SPF50 Lotion', c: ['spf'], q: 84, tr: [] }),
    mk({ i: '4', b: "L'Oréal", n: 'Revitalift Serum', c: ['serum'], q: 78, tr: ['fragrance'] }),
    mk({ i: '5', b: "L'Oréal Paris", n: 'Hyaluron Gel', c: ['cleanser'], q: 82, tr: [] }),
    mk({
      i: '6',
      b: 'Absorblab Co. ltd.',
      n: 'Celimax Ji Woo Gae Blemish Toner Pads',
      c: ['pads', 'toner'],
      q: 84,
      tr: [],
    }),
    mk({ i: '7', b: 'La Roche-Posay', n: 'Cicaplast Baume B5+', c: ['cream'], q: 92, tr: [] }),
    mk({ i: '8', b: 'Dr.Althea', n: '345 Relief Cream', c: ['cream'], q: 88, tr: [] }),
  ];

  it('merges L’Oréal variants and resolves Celimax from OEM manufacturer field', () => {
    expect(canonicalBrandOf(sample[3])).toBe("L'Oréal Paris");
    expect(canonicalBrandOf(sample[4])).toBe("L'Oréal Paris");
    expect(canonicalBrandOf(sample[5])).toBe('Celimax');

    const catalog = buildBrandCatalog(sample);
    const loreal = catalog.find((b) => b.slug === brandToSlug("L'Oréal Paris"));
    expect(loreal?.productCount).toBe(2);
    expect(loreal?.fragranceFreePct).toBe(50);

    const celimax = findBrandBySlug(sample, 'celimax');
    expect(celimax?.name).toBe('Celimax');
    expect(celimax?.productCount).toBe(1);
  });

  it('groups brand products cleanly by care category in ladder order', () => {
    const cerave = findBrandBySlug(sample, 'cerave');
    expect(cerave).not.toBeNull();
    expect(cerave!.categories.map((g) => g.category)).toEqual(['cleanser', 'cream', 'spf']);
    expect(cerave!.avgInciScore).toBe(87);
    expect(cerave!.fragranceFreePct).toBe(100);
  });

  it('supports Spotify-style brand search with RU aliases, translit, typos, and layout swap', () => {
    expect(suggestBrands(sample, 'CeraVe')[0]?.brand.slug).toBe('cerave');
    expect(suggestBrands(sample, 'цераве')[0]?.brand.slug).toBe('cerave');
    expect(suggestBrands(sample, 'лярош')[0]?.brand.slug).toBe('la-roche-posay');
    expect(suggestBrands(sample, 'силимакс')[0]?.brand.slug).toBe('celimax');
    expect(suggestBrands(sample, 'Celemax')[0]?.brand.slug).toBe('celimax');
    expect(suggestBrands(sample, 'судшьфч')[0]?.brand.slug).toBe('celimax');
    expect(suggestBrands(sample, 'доктор алтея')[0]?.brand.slug).toBe('dr-althea');
    expect(suggestBrands(sample, 'доктор ал')[0]?.brand.slug).toBe('dr-althea');
    expect(suggestBrands(sample, 'doctor althea')[0]?.brand.slug).toBe('dr-althea');
  });
});
