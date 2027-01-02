import { describe, expect, it } from 'vitest';
import catalog from '../../data/products-compiled.json';
import { cleanProductTitle, isBundleTitle, realBrand } from './productTitle';

describe('название средства', () => {
  it.each([
    [
      '🎖️ TOP | BUY 1 ➕ GET 2 FREE | Best-Selling mixsoon Bean Collagen Hydrogel Mask (5 Sheets × 3)',
      'mixsoon',
      'Bean Collagen Hydrogel Mask',
    ],
    ['CeraVe® Hydrating Facial Cleanser, 8 Fl. Oz', 'CeraVe', 'Hydrating Facial Cleanser'],
    [
      'La Roche Posay Effaclar Eau Micellaire (hygiene)',
      'La Roche-Posay',
      'Effaclar Eau Micellaire',
    ],
    ['HYALURONIC ACID SERUM SPF 30', '', 'Hyaluronic Acid Serum SPF 30'],
  ])('%s', (raw, brand, clean) => {
    expect(cleanProductTitle(raw, brand)).toBe(clean);
  });

  it('короткое имя без марки не обрезает до одного слова', () => {
    expect(cleanProductTitle('Nivea Soft', 'Nivea')).toBe('Nivea Soft');
    expect(cleanProductTitle('aPAD', 'Geek & Gorgeous')).toBe('aPAD');
  });

  it('одна марка в разных написаниях становится одной', () => {
    expect(realBrand('Paula S Choice', 'BHA Liquid')).toBe("Paula's Choice");
    expect(realBrand('Nature Clean 🇨🇦frank T Ross', 'Soap')).toBe('Nature Clean');
    expect(realBrand("L'Oréal Paris", 'Fructis Shampoo')).toBe('Garnier');
    expect(realBrand('COSRX', 'Snail 96')).toBe('COSRX');
  });

  it('набор это не средство', () => {
    expect(isBundleTitle('Bond Builder + Leave-in Mask & Finishing Oil')).toBe(true);
    expect(isBundleTitle('Lock-In Thicker Hair: 6-Month Supply')).toBe(true);
    expect(isBundleTitle('2 in 1 Shampoo + Conditioner')).toBe(false);
  });
});

describe('весь каталог', () => {
  const products = catalog as unknown as Array<{ i: string; b: string; n: string; ci: string[] }>;

  it('без акций, эмодзи и лишних знаков', () => {
    const noisy =
      /\p{Extended_Pictographic}|[|®™©]|\bbuy \d|\bget \d|\bbest[- ]?sell|&amp;|\d\s?(?:ml|мл|fl\.? ?oz)\b/iu;
    expect(products.filter(({ b, n }) => noisy.test(`${b} ${n}`)).map(({ n }) => n)).toEqual([]);
  });

  it('повторная чистка ничего не меняет', () => {
    const changed = products.filter(({ b, n }) => cleanProductTitle(n, b) !== n);
    expect(changed.map(({ b, n }) => `${b} | ${n}`)).toEqual([]);
  });

  it('этикетка целиком: пометки о неполном составе нет ни у кого', () => {
    expect(products.filter((p) => 'cmp' in p)).toEqual([]);
    // Одно вещество бывает только у глины и похожих средств.
    expect(products.filter(({ ci }) => ci.length < 3).map(({ n }) => n).length).toBeLessThan(3);
  });
});
