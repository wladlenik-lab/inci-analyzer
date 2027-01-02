import { describe, expect, it } from 'vitest';
import catalog from '../../data/products-compiled.json';
import { analyzeCatalogProduct } from '../match/catalogAnalysis';
import { normalizeProductCategories } from '../match/productsCompile';
import type { MatchProduct } from '../match/types';
import { filtersMissing } from './hiddenFilters';
import type { UserProfile } from '../../types';
import { buildProductTheses } from './productTheses';

const products = catalog as unknown as MatchProduct[];
const shelf = (n: string, c: string[] = ['spf']) =>
  normalizeProductCategories({ n, c } as MatchProduct).c;

describe('санскрин без фильтров в списке', () => {
  it('балл не ставится, причина названа', async () => {
    const product = products.find((p) => p.b === 'Supergoop!' && filtersMissing(p))!;
    const profile = {
      language: 'ru',
      concerns: [],
      allergies: [],
      pregnancy: false,
      sensitivity: 'low',
      skinType: 'normal',
    } as unknown as UserProfile;
    const found = (await analyzeCatalogProduct(product.i, profile))!;
    expect(found.analysis).toMatchObject({ scoreWithheld: true, withheldBecause: 'uv-filters' });
    expect(found.completeness).toBe('partial');
    expect(buildProductTheses(found.analysis, 'ru', profile).tldr).toContain('фильтров');
  });

  it('обычный санскрин и крем оцениваются как раньше', () => {
    expect(filtersMissing({ c: ['spf'], ci: ['aqua', 'zinc oxide'] })).toBe(false);
    expect(filtersMissing({ c: ['cream'], ci: ['aqua', 'glycerin'] })).toBe(false);
    expect(filtersMissing({ c: ['spf'], ci: ['aqua', 'glycerin'] })).toBe(true);
  });
});

describe('полка SPF', () => {
  it('средств после загара и автозагара на ней нет', () => {
    for (const name of [
      'After Sun Lotion',
      'Réparateur après-soleil',
      'Nivea sun doposole hydrate',
      'Lait autobronzant',
      'Лосьон после загара',
    ])
      expect(shelf(name), name).toEqual(['cream']);
  });

  it('заявленная защита важнее слова «загар»', () => {
    expect(shelf('Self-tan sunscreen SPF 30')).toEqual(['spf']);
    expect(shelf('Cocoa Bronzing Sunscreen Cream')).toEqual(['spf']);
  });
});
