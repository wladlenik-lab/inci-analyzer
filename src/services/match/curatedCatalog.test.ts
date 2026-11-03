import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  compileCuratedCatalog,
  validateCuratedCatalog,
  resolveCatalogSources,
  mergeCuratedProducts,
  fresh,
} from './curatedCatalog';
import { faceFixture, MATCH_NOW, MATCH_SOURCE } from '../../test/matchFixtures';
import type { MatchProduct } from './types';
import type { CuratedCatalog } from './faceTypes';
import data from '../../../data/match-curated-products.json';
import { readShoppingPreferences, saveShoppingPreferences } from './shoppingPreferences';

const fixture = (): CuratedCatalog => ({ version: 1, target: 60, products: [faceFixture().face!] });

describe('curated catalog provenance gate', () => {
  it('validates the real starter catalog with named evidence references', () => {
    /**
     * Живой каталог сверяют в магазине и штампуют реальной датой. Фиксированный
     * MATCH_NOW (2026-09-21) нужен синтетическим фикстурам, но для настоящих
     * данных он превращает любую честную перепроверку в «дату из будущего» и
     * валидатор валит все 98 полей, имеющих источник. Поэтому стартовый
     * каталог проверяется на момент его же самого свежего наблюдения, а
     * «не заглянули ли даты за сегодня» отдельно проверяется против реального
     * часа (свежесть против календаря CI измеряет validate:match/match:compile).
     */
    const resolved = resolveCatalogSources(data);
    const observed = [...JSON.stringify(resolved).matchAll(/"checkedAt":"([^"]+)"/g)].map((m) =>
      Date.parse(m[1]),
    );
    expect(observed.length).toBeGreaterThan(0);
    expect(validateCuratedCatalog(resolved, Math.max(...observed) + 12 * 3600_000)).toEqual([]);
    const now = Date.now();
    for (const at of observed) expect(at <= now).toBe(true);
  });
  it('is idempotent and preserves unknown ingredients, duplicates and source dates', () => {
    const input = fixture();
    input.products[0].rawInci = ['Water', 'Unknown botanical', 'Water', 'Retinol(0.1%)'];
    const a = compileCuratedCatalog(input);
    expect(compileCuratedCatalog(input)).toEqual(a);
    expect(a[0].ci).toEqual(['aqua', 'unknown botanical', 'aqua', 'retinol']);
    expect(a[0].face!.rawInci).toEqual(input.products[0].rawInci);
    expect(a[0].face!.formulaSource.checkedAt).toBe(MATCH_SOURCE.checkedAt);
    expect(a[0].tr).toEqual([]);
  });
  it('merges exact identities without dropping other products or repeating overlays', () => {
    const old = faceFixture({ i: 'old' });
    const replacement = faceFixture({ i: 'old', n: 'Verified name' });
    const other = faceFixture({ i: 'other' });
    const once = mergeCuratedProducts([old, other], [replacement]);
    expect(once).toHaveLength(2);
    expect(once[0].n).toBe('Verified name');
    expect(mergeCuratedProducts(once, [replacement])).toEqual(once);
  });
  /**
   * Регрессия 14.10.2026: курастные карточки приходят в `loadProductDb` уже
   * собранным JSON, а `dem` проставляет сборщик большого каталога — поэтому у
   * единственных средств с полной формулой и объяснением в выдаче стояло
   * «востребованность 0/100», то есть ложное «никто не берёт».
   */
  it('fills demand for the real curated cards instead of leaving them at zero', () => {
    const curated = JSON.parse(
      readFileSync('src/data/match-curated-compiled.json', 'utf8'),
    ) as MatchProduct[];
    expect(curated.length).toBeGreaterThan(0);
    expect(curated.every((p) => p.dem == null)).toBe(true);
    const merged = mergeCuratedProducts([faceFixture({ i: 'legacy-1', q: 90 })], curated);
    for (const p of merged.filter((x) => x.i.startsWith('curated:'))) {
      expect(p.dem ?? 0, `${p.i} осталась без востребованности`).toBeGreaterThan(0);
      expect(p.demSrc?.length).toBeGreaterThan(0);
    }
  });
  it('rejects duplicates, unsupported claims and missing formula provenance', () => {
    const input = fixture();
    input.products.push(structuredClone(input.products[0]));
    expect(validateCuratedCatalog(input, MATCH_NOW).join()).toContain('duplicate');
    const missing = fixture();
    missing.products[0].support[0].sources = [];
    expect(validateCuratedCatalog(missing, MATCH_NOW).join()).toContain('unsupported');
    missing.products[0].formulaSource.url = 'https://hollyshop.ru/';
    expect(validateCuratedCatalog(missing, MATCH_NOW).length).toBeGreaterThan(0);
  });
  it('rejects wrong hosts, unrelated product sources, bad ratings and future dates', () => {
    const input = fixture();
    const offer = input.products[0].offers[0];
    offer.url = 'https://hollyshop.ru.evil.example/product';
    expect(validateCuratedCatalog(input, MATCH_NOW).length).toBeGreaterThan(0);
    offer.url = 'https://hollyshop.ru/catalog/product/unrelated/';
    expect(validateCuratedCatalog(input, MATCH_NOW).join()).toContain('not for this product');
    offer.url = MATCH_SOURCE.url;
    offer.rating = {
      value: { value: 6, scale: 5, count: -1, scope: 'variant' },
      source: { ...MATCH_SOURCE, checkedAt: '2099-01-01' },
    };
    expect(validateCuratedCatalog(input, MATCH_NOW).join()).toContain('invalid rating');
    expect(validateCuratedCatalog(input, MATCH_NOW).join()).toContain('future');
  });
  it.each([
    null,
    {},
    { version: 1, products: [null] },
    { version: 1, products: [{ concentrations: {} }] },
  ])('fails malformed JSON without throwing: %j', (input) => {
    expect(validateCuratedCatalog(input, MATCH_NOW).length).toBeGreaterThan(0);
  });
  it('treats invalid and future observation dates as stale', () => {
    expect(fresh({ ...MATCH_SOURCE, checkedAt: 'invalid' }, 7, MATCH_NOW)).toBe(false);
    expect(fresh({ ...MATCH_SOURCE, checkedAt: '2099-01-01' }, 7, MATCH_NOW)).toBe(false);
  });
});

describe('shopping-only persistence', () => {
  it('stores price class/retailers, validates junk storage, and needs no profile', () => {
    localStorage.clear();
    saveShoppingPreferences(0, ['holyshop']);
    expect(readShoppingPreferences()).toEqual({ priceClass: 0, retailers: ['holyshop'] });
    // Мусор в хранилище не имеет права превращаться в фильтр: незнакомый класс
    // и неизвестный магазин отбрасываются, остаётся «любой класс».
    localStorage.setItem(
      'inci-match-shopping-v1',
      JSON.stringify({ priceClass: 9, retailers: ['unknown'] }),
    );
    expect(readShoppingPreferences()).toEqual({ priceClass: null, retailers: [] });
    localStorage.setItem('inci-match-shopping-v1', '{');
    expect(readShoppingPreferences().priceClass).toBeNull();
    localStorage.clear();
  });

  it('старая запись в рублях доживает до класса цены, а не теряется', () => {
    localStorage.setItem('inci-match-shopping-v1', JSON.stringify({ budget: 1500, retailers: [] }));
    expect(readShoppingPreferences().priceClass).toBe(0);
    localStorage.setItem(
      'inci-match-shopping-v1',
      JSON.stringify({ budget: 4000, retailers: ['cremshop'] }),
    );
    expect(readShoppingPreferences()).toEqual({ priceClass: 2, retailers: ['cremshop'] });
    localStorage.clear();
  });
});
