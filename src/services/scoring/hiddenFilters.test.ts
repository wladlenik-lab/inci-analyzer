import { describe, expect, it } from 'vitest';
import catalog from '../../data/products-compiled.json';
import { normalizeProductCategories } from '../match/productsCompile';
import type { MatchProduct } from '../match/types';
import { filtersMissing } from './hiddenFilters';

const products = catalog as unknown as MatchProduct[];
const shelf = (n: string, c: string[] = ['spf']) =>
  normalizeProductCategories({ n, c } as MatchProduct).c;

describe('санскрин без фильтров в списке', () => {
  it('в каталоге таких нет: без фильтров список не полный', () => {
    expect(products.filter((p) => filtersMissing(p)).map((p) => `${p.b} ${p.n}`)).toEqual([]);
  });

  it('под правило попадает только полка SPF', () => {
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
