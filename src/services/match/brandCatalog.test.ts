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
  tr: overrides.tr ?? ['no-fragrance', 'no-essential-oils'],
  q: overrides.q ?? 86,
  t: overrides.t ?? 2,
  img: overrides.img ?? '',
  src: overrides.src ?? 'obf',
  ...overrides,
});

describe('brandCatalog', () => {
  const sample: MatchProduct[] = [
    mk({ i: '1', b: 'CeraVe', n: 'Foaming Cleanser', c: ['cleanser'], q: 88 }),
    mk({ i: '2', b: 'CeraVe', n: 'Moisturising Cream', c: ['cream'], q: 90 }),
    mk({ i: '3', b: 'CeraVe', n: 'AM SPF50 Lotion', c: ['spf'], q: 84 }),
    mk({
      i: '4',
      b: "L'Oréal",
      n: 'Revitalift Serum',
      c: ['serum'],
      q: 78,
      ci: ['aqua', 'glycerin', 'parfum', 'linalool'],
      tr: ['no-alcohol', 'no-sls', 'no-essential-oils'],
    }),
    mk({ i: '5', b: "L'Oréal Paris", n: 'Hyaluron Gel', c: ['cleanser'], q: 82 }),
    mk({
      i: '6',
      b: 'Absorblab Co. ltd.',
      n: 'Celimax Ji Woo Gae Blemish Toner Pads',
      c: ['pads', 'toner'],
      q: 84,
    }),
    mk({ i: '7', b: 'La Roche-Posay', n: 'Cicaplast Baume B5+', c: ['cream'], q: 92 }),
    mk({ i: '8', b: 'Dr.Althea', n: '345 Relief Cream', c: ['cream'], q: 88 }),
    mk({
      i: '9',
      b: 'Round Lab',
      n: 'Birch Juice Sun Serum',
      c: ['spf'],
      q: 80,
      ci: ['aqua', 'anthemis nobilis flower oil', 'pinus sylvestris leaf oil'],
      tr: ['no-fragrance', 'no-alcohol'],
    }),
    mk({
      i: '10',
      b: 'Round Lab',
      n: '1025 Dokdo Cleanser',
      c: ['cleanser'],
      q: undefined,
      ci: ['aqua', 'glycerin', 'panthenol'],
      tr: [],
    }),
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

  it('computes honest fragrance-free % with real no-fragrance/no-essential-oils traits, essential oils, and curated empty tr[]', () => {
    const roundLab = findBrandBySlug(sample, 'round-lab');
    expect(roundLab).not.toBeNull();
    // 1 of 2 products is fragrance-free (Dokdo Cleanser has tr:[] + clean ci; Birch Juice has essential oils)
    expect(roundLab!.fragranceFreePct).toBe(50);
    // Missing q on curated Dokdo Cleanser must not drag avgInciScore down to 40
    expect(roundLab!.avgInciScore).toBe(80);
  });

  it('groups brand products cleanly by care category in ladder order', () => {
    const cerave = findBrandBySlug(sample, 'cerave');
    expect(cerave).not.toBeNull();
    expect(cerave!.categories.map((g) => g.category)).toEqual(['cleanser', 'cream', 'spf']);
    expect(cerave!.avgInciScore).toBe(87);
    expect(cerave!.fragranceFreePct).toBe(100);

    const mixed = findBrandBySlug(
      [
        mk({ i: 'e1', b: 'Torriden', n: 'DIVE IN Peeling Gel', c: ['exfoliant'], q: 92 }),
        mk({ i: 'm1', b: 'Torriden', n: 'DIVE IN Modeling Pack', c: ['mask'], q: 88 }),
        mk({ i: 'c1', b: 'Torriden', n: 'DIVE IN Cleansing Foam', c: ['cleanser'], q: 86 }),
      ],
      'torriden',
    );
    expect(mixed!.categories.map((g) => g.category)).toEqual(['cleanser', 'exfoliant', 'mask']);
    expect(mixed!.categories.find((g) => g.category === 'exfoliant')?.products[0]?.i).toBe('e1');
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
