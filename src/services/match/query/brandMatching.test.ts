/**
 * brandMatching.test.ts — узнавание марки в русском написании.
 *
 * Прямой ответ на фидбек 13.10.2026: «найди что-то от Косрикс (на русском
 * написал название бренда, но он тоже должен понимать, о чём речь)». Проверяем
 * три механизма и одну границу, которую они не должны переступить:
 *  • выученные написания (`BRAND_QUERY_ALIASES`) обязаны вести в каталог —
 *    alias на несуществующую марку означал бы «мы обещали бренд, которого нет»;
 *  • транслитерация + нечёткое сравнение терпят 1–2 ошибки и только в словах
 *    длиннее пяти букв;
 *  • марка, которой в каталоге нет, честно возвращается как `brandGuess`, а не
 *    подменяется похожей;
 *  • слова предметной области («перхоти», «умывалка») брендами не становятся —
 *    иначе «шампунь от перхоти» терял цель и получал пустой экран.
 */
import { describe, expect, it, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseMatchQuery } from './parseMatchQuery';
import { BRAND_QUERY_ALIASES } from './lexicon';
import { brandByCompact, compactOf } from './parseMatchQuery';
import { latinToCyrillic, levenshtein, brandEditAllowance } from './transliterate';
import type { MatchProduct } from '../types';

const products = JSON.parse(
  readFileSync('src/data/products-compiled.json', 'utf-8'),
) as MatchProduct[];

const brand = (q: string) => parseMatchQuery(q, products);

describe('кириллические написания марок', () => {
  it('каждый alias ведёт в бренд, который реально есть в каталоге', () => {
    const missing = Object.entries(BRAND_QUERY_ALIASES).filter(
      ([, value]) => brandByCompact(compactOf(value), products) === undefined,
    );
    expect(missing).toEqual([]);
  });

  it('"найди что-то от косрикс" — это COSRX, а не пустой экран', () => {
    const f = brand('найди что-то от косрикс');
    expect(f.brand).toBe('COSRX');
    // Выученное написание — не догадка: признаваться в прочтении не нужно,
    // мы его знали заранее (в отличие от нечёткого сравнения ниже).
    expect(f.brandSuggested).toBeUndefined();
    expect(f.brandGuess).toBeUndefined();
  });

  it('опечатка, которой нет в справочнике, находится нечётко и вслух названа', () => {
    const f = brand('умывалка коссрикс');
    expect(f.brand).toBe('COSRX');
    // UI обязан показать: «имели в виду COSRX?» — иначе человек думает, что мы
    // проигнорировали его слово.
    expect(f.brandSuggested).toBeTruthy();
    expect(f.category).toBe('cleanser');
  });

  it('"умывалка от косрикс" не теряет тип средства', () => {
    const f = brand('умывалка от косрикс');
    expect(f.brand).toBe('COSRX');
    expect(f.category).toBe('cleanser');
  });

  it('латинская опечатка не выдумывает марку, точное написание — работает', () => {
    // Правила разные не от лени, а из данных: в собственном алфавите каталога
    // «cosrk» (=1 от «cosrx», но и =1 от чужого реального имени) с равным
    // успехом приземлился бы в случайную марку, а русское написание иностранного
    // бренда по-другому и не пишется — там опечатка и есть норма («коссрикс»).
    expect(brand('умывалка cosrk').brand).toBeUndefined();
    expect(brand('умывалка COSRX').brand).toBe('COSRX');
    expect(brand('умывалка коссрикс').brand).toBe('COSRX');
  });

  it('выученные написания работают без нечёткого сравнения', () => {
    expect(brand('крем гарньер').brand).toBe('Garnier');
    expect(brand('сыворотка цераве').brand).toBe('CeraVe');
    expect(brand('маска для волос сиос').brand).toBe('Syoss');
    // Многословное выученное написание слитной строкой тоже находится.
    expect(brand('тоник раундлаб').brand).toBe('Round Lab');
  });
});

describe('марки, которой в каталоге нет', () => {
  it('неизвестная марка называется как догадка, а не подменяется похожей маркой', () => {
    const f = brand('крем от квазарскин');
    expect(f.brand).toBeUndefined();
    expect(f.brandGuess).toBeTruthy();
    expect((f.brandGuess ?? '').length).toBeGreaterThan(3);
  });

  it('догадка о марке не превращается в текст запроса', () => {
    // Съеденное слово марки не должно потом искать совпадения в названиях:
    // иначе «не учли: селимакс» висело бы на экране, где мы как раз про него
    // и сказали.
    const f = brand('крем от селимакс');
    expect(f.textTerms).not.toContain(f.brandGuess);
  });
});

describe('слова предметной области не становятся марками', () => {
  it('"шампунь от перхоти" — это цель, а не бренд', () => {
    const f = brand('шампунь от перхоти');
    expect(f.brand).toBeUndefined();
    expect(f.brandGuess).toBeUndefined();
    expect(f.category).toBe('hair');
    expect(f.goals).toContain('hair-dandruff');
  });

  it('"средство от сыворотки" не выдумывает марку', () => {
    const f = brand('средство от сыворотки');
    expect(f.brandGuess).toBeUndefined();
  });
});

describe('транслитерация и порог ошибок', () => {
  it('латинское имя записывается кириллицей предсказуемо', () => {
    expect(latinToCyrillic('COSRX')).toBe('косркс');
    expect(latinToCyrillic('Nivea')).toBe('нивеа');
    expect(latinToCyrillic('Bioderma')).toBe('биодерма');
  });

  it('порог правок растёт с длиной и запрещает её для коротких слов', () => {
    expect(brandEditAllowance(4)).toBe(0);
    expect(brandEditAllowance(5)).toBe(1);
    expect(brandEditAllowance(8)).toBe(2);
  });

  it('расстояние считает вставки, замены и пропуск букв', () => {
    expect(levenshtein('коссрикс', latinToCyrillic('COSRX'), 2)).toBeLessThanOrEqual(2);
    expect(levenshtein('nivea', 'revlon', 2)).toBeGreaterThan(2);
  });

  it('страна в запросе не съедается догадкой о марке', () => {
    // Регрессия: «крем от европейского бренда» терял страну, потому что слово
    // «европейского» подходит под шаблон «после „от“ идёт марка».
    const f = brand('крем от европейского бренда');
    expect(f.origin).toBe('european');
    expect(f.brandGuess).toBeUndefined();
    expect(f.brand).toBeUndefined();
  });
});

describe('ёмкость каталога под частыми запросами', () => {
  // Эти числа — не «тест ради теста»: пользователь жаловался, что список один и
  // тот же. Здесь проверяется, что под популярные формулировки каталог даёт
  // много РАЗНЫХ марок, а не десять карточек двух брендов.
  const distinctBrands = (q: string, cap = 240): number => {
    const f = brand(q);
    const seen = new Set<string>();
    let taken = 0;
    for (const p of products) {
      if (!p.c.includes(f.category ?? 'cream')) continue;
      if ((p.q ?? 0) < 55) continue;
      seen.add(p.b);
      if (++taken >= cap) break;
    }
    return seen.size;
  };

  beforeAll(() => {
    expect(products.length).toBeGreaterThan(1000);
  });

  it('на «крем» находится больше десяти разных марок', () => {
    expect(distinctBrands('крем')).toBeGreaterThan(10);
  });

  it('на «сыворотка» находится больше десяти разных марок', () => {
    expect(distinctBrands('сыворотка')).toBeGreaterThan(10);
  });
});
