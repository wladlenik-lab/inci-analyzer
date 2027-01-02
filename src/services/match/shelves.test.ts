import { beforeAll, describe, expect, it } from 'vitest';
import { loadProductDb, type MatchDb } from './productDb';
import { BUDGET_PRESETS, formatRub, parseRub, typicalPrice } from './priceGuide';
import { countMatches, searchProducts } from './query/searchProducts';
import { parseMatchQuery, type MatchQueryFacets } from './query/parseMatchQuery';
import { EXFOLIANT_KINDS, exfoliantKind, HAIR_KINDS, onShelf } from './shelves';
import { priceClassFromBudget, type MatchCategoryId } from './productsCompile';
import type { MatchProduct } from './types';

const product = (n: string, c: MatchCategoryId[], ci: string[] = []): MatchProduct =>
  ({ i: n, b: 'X', n, c, ci, tr: [], t: 1, img: '', src: 'seed' }) as unknown as MatchProduct;

describe('exfoliantKind', () => {
  it.each([
    ['Glycolic Acid 7% Toning Solution', ['toner'], ['aqua', 'glycolic acid'], 'acid'],
    ['BHA Blackhead Power Liquid', ['toner'], ['aqua', 'betaine salicylate'], 'acid'],
    ['Тоник с кислотами', ['toner'], ['aqua', 'glycerin', 'lactic acid'], 'acid'],
    ['Deep Clean Foaming Scrub', ['cleanser'], ['aqua'], 'scrub'],
    ['Скраб для лица', ['cleanser'], ['aqua'], 'scrub'],
    ['Пилинг-скатка', ['exfoliant'], ['aqua'], 'enzyme'],
  ] as const)('%s', (name, shelves, ci, kind) => {
    expect(exfoliantKind(product(name, [...shelves], [...ci]))).toBe(kind);
  });

  it.each([
    ['Body Scrub Coconut', ['cleanser'], ['aqua']],
    ['Скраб для губ', ['cream'], ['aqua']],
    ['Peel-Off Mask', ['mask'], ['aqua', 'polyvinyl alcohol', 'salicylic acid']],
    ['Elseve Glycolic Gloss Masque', ['mask'], ['aqua', 'glycolic acid']],
    ['Scalp Scrub', ['hair'], ['aqua', 'salicylic acid']],
    ['BHA Sunscreen SPF50', ['spf'], ['aqua', 'salicylic acid']],
  ] as const)('не полка: %s', (name, shelves, ci) => {
    expect(exfoliantKind(product(name, [...shelves], [...ci]))).toBeNull();
  });

  it('молочная кислота в конце списка только правит pH', () => {
    const tail = ['aqua', 'glycerin', 'propanediol', 'panthenol', 'allantoin', 'xanthan gum'];
    const calm = product('Calming Toner', ['toner'], [...tail, 'carbomer', 'lactic acid']);
    expect(exfoliantKind(calm)).toBeNull();
  });
});

describe('сумма вместо класса цены', () => {
  it('понимает набранное человеком', () => {
    expect(parseRub('2 000 ₽')).toBe(2000);
    expect(parseRub('')).toBeNull();
    // «15» по дороге к «1500» — ещё не сумма.
    expect(parseRub('15')).toBeUndefined();
    expect(formatRub(12500)).toBe('12\u00a0500');
  });

  it('марка дороже — обычная цена выше, у сыворотки выше, чем у умывалки', () => {
    const at = (t: number, c: MatchCategoryId) =>
      typicalPrice({ ...product('x', [c]), t } as never);
    expect(at(0, 'serum')).toBeLessThan(at(1, 'serum'));
    expect(at(2, 'cleanser')).toBeLessThan(at(2, 'serum'));
  });
});

describe('счётчик до запуска равен выдаче', () => {
  let db: MatchDb;
  const profile = { allergies: [], pregnancy: false } as never;
  beforeAll(async () => {
    db = await loadProductDb();
  });

  const facets = (patch: Partial<MatchQueryFacets>): MatchQueryFacets => ({
    ...parseMatchQuery('', []),
    explicit: ['category', 'goals', 'priceClass', 'hairSub', 'exfoliant'],
    ...patch,
  });

  it('полка «Скрабы и кислоты» открыта, и в каждом подразделе что-то есть', () => {
    expect(db.byCategory.get('exfoliant')?.length).toBeGreaterThan(100);
    for (const exfoliant of EXFOLIANT_KINDS) {
      const chosen = facets({ category: 'exfoliant', exfoliant });
      expect(countMatches(db.products, chosen, profile)).toBeGreaterThan(5);
    }
  });

  it('каждый шаг ухода за волосами ведёт к средствам', () => {
    for (const hairSub of HAIR_KINDS)
      expect(
        countMatches(db.products, facets({ category: 'hair', hairSub }), profile),
      ).toBeGreaterThan(5);
  });

  it.each(['serum', 'cream', 'spf', 'exfoliant'] as const)('%s: сумма и цель', (category) => {
    const shelf = db.byCategory.get(category) ?? [];
    let previous = 0;
    for (const sum of [...BUDGET_PRESETS, 100_000]) {
      const chosen = facets({
        category,
        statedBudget: sum,
        priceClass: priceClassFromBudget(sum),
      });
      const count = countMatches(shelf, chosen, profile);
      const shown = searchProducts(db.products, chosen, profile);
      expect(shown.total).toBe(count);
      expect(shown.results.every((r) => typicalPrice(r.product) <= sum)).toBe(true);
      expect(shown.results.every((r) => onShelf(r.product, category))).toBe(true);
      // Больше денег — не меньше выбор.
      expect(count).toBeGreaterThanOrEqual(previous);
      previous = count;
    }
  });
});
