/**
 * brandOrigins.test.ts — инварианты куратской таблицы «бренд → страна».
 *
 * Таблица живая (её расширяют вместе с каталогом), поэтому тест проверяет не
 * копию данных, а свойства, поломка которых тихо врёт пользователю:
 *  1. ни один паттерн не потерял свой бренд в каталоге (ключ не устарел);
 *  2. ни один бренд каталога не получает две РАЗНЫЕ страны от двух паттернов
 *     (иначе побеждает первый ключ и мы утверждаем неподтверждённое);
 *  3. опорные случаи: то, что пользователь реально наберёт в строке поиска.
 */
import { describe, expect, it } from 'vitest';
import {
  allBrandPatterns,
  allOriginsForBrand,
  brandOriginOf,
  normalizeBrandKey,
  originMatchesRegion,
} from './brandOrigin';
import products from '../../../data/products-compiled.json';

const catalog = products as unknown as Array<{ b: string }>;
const catalogBrands = [...new Set(catalog.map((p) => p.b.trim()))];
/** Бренд → страна: то, что таблица реально покрывает в текущем каталоге. */
const resolvedBrands = catalogBrands.filter((b) => brandOriginOf(b) !== null);

describe('brand origins dataset', () => {
  it('covers a meaningful share of the catalog', () => {
    expect(resolvedBrands.length).toBeGreaterThan(120);
  });

  it('every curated pattern still matches at least one catalog brand', () => {
    const dead = allBrandPatterns()
      .filter(({ pattern }) => {
        const key = normalizeBrandKey(pattern).replace(/ /g, '');
        return !resolvedBrands.some((b) => normalizeBrandKey(b).replace(/ /g, '').includes(key));
      })
      .map(({ country, pattern }) => `${country}:${pattern}`);
    expect(dead.join(', ')).toBe('');
  });

  it('no catalog brand is claimed by two different countries', () => {
    const conflicts = catalogBrands
      .map((b) => ({ b, countries: [...new Set(allOriginsForBrand(b).map((o) => o.country))] }))
      .filter((x) => x.countries.length > 1);
    expect(conflicts).toEqual([]);
  });

  it('resolves the brands users actually type', () => {
    expect(brandOriginOf('Mamonde')).toMatchObject({ country: 'KR' });
    expect(brandOriginOf("L'Oréal Paris")).toMatchObject({ country: 'FR' });
    expect(brandOriginOf('La Roche-Posay')).toMatchObject({ country: 'FR' });
    expect(brandOriginOf('BOBBI BROWN')).toMatchObject({ country: 'US' });
    expect(brandOriginOf('The Ordinary')).toMatchObject({ country: 'CA' });
    expect(brandOriginOf('Nivea Sun')).toMatchObject({ country: 'DE' });
    expect(brandOriginOf("A'pieu")).toMatchObject({ country: 'KR' });
    expect(brandOriginOf('Dr.Ceuracle')).toMatchObject({ country: 'KR' });
    expect(brandOriginOf('Thalia Natural Beauty')).toMatchObject({ country: 'TR' });
    expect(brandOriginOf('Isana (Rossmann)')).toMatchObject({ country: 'DE' });
  });

  it('never guesses: unknown brands and decorative look-alikes stay unknown', () => {
    expect(brandOriginOf('Some Unknown Brand')).toBeNull();
    expect(brandOriginOf('Cetaphil')).toBeNull();
    expect(brandOriginOf('Dove')).toBeNull();
    // «Botanicals Fresh Care» — линия Garnier, но слово fresh не делает её брендом Fresh.
    expect(brandOriginOf('Botanicals Fresh Care')).toBeNull();
    expect(brandOriginOf(undefined)).toBeNull();
  });

  it('regions cover what a loose query says', () => {
    const loreal = brandOriginOf('L’Oréal');
    expect(loreal).toMatchObject({ country: 'FR' });
    expect(originMatchesRegion(loreal, 'french')).toBe(true);
    expect(originMatchesRegion(loreal, 'european')).toBe(true);
    expect(originMatchesRegion(loreal, 'korean')).toBe(false);
    expect(originMatchesRegion(brandOriginOf('COSRX'), 'asian')).toBe(true);
    expect(originMatchesRegion(brandOriginOf('COSRX'), 'k-beauty')).toBe(true);
    expect(originMatchesRegion(null, 'european')).toBe(false);
  });
});
