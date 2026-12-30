/**
 * Тесты relatedProducts — рекоммендера, на котором живут и «Сравнить с
 * найденным» в «Мэтче», и блок «Также вам может подойти» на экране разбора.
 *
 * До 08.10.2026 модуль не имел ни одного теста (ни юнит, ни e2e по test-id),
 * то есть два пользовательских экрана полагались на непроверенный код. Здесь
 * зафиксированы ровно те обещания, которые видны человеку:
 *  • «похожее» — с той же полки и не это же средство;
 *  • другая марка предпочтена той же;
 *  • «в пару» — следующий шаг, а SPF к кислотам и ретиноидам помечен защитой,
 *    а не «ещё одним средством».
 */
import { describe, expect, it } from 'vitest';
import { relatedProducts } from './relatedProducts';
import { faceFixture } from '../../../test/matchFixtures';
import type { MatchProduct, MatchProfileContext } from '../types';
import type { MatchCategoryId } from '../productsCompile';

const profile: MatchProfileContext = {
  pregnancy: false,
  sensitivity: 'low',
  strictMode: false,
  allergies: [],
  concerns: [],
};

function card(
  i: string,
  b: string,
  n: string,
  c: MatchCategoryId[],
  ci: string[],
  over: Partial<MatchProduct> = {},
): MatchProduct {
  return {
    i,
    b,
    n,
    c,
    ci,
    tr: [],
    t: 1,
    img: `https://example.test/${i}.jpg`,
    src: 'obf',
    q: 80,
    pop: 50,
    ...over,
  } as MatchProduct;
}

const anchor = card(
  'anchor',
  'LabA',
  'Niacinamide Serum',
  ['serum'],
  ['aqua', 'niacinamide', 'panthenol', 'glycerin'],
);

describe('relatedProducts — аналоги', () => {
  it('не предлагает сам якорь', () => {
    const { similar } = relatedProducts([anchor], anchor, profile);
    expect(similar.map((r) => r.product.i)).not.toContain('anchor');
  });

  it('аналог берётся с той же полки, а не с соседней', () => {
    const same = card(
      'same',
      'LabB',
      'Barrier Serum',
      ['serum'],
      ['aqua', 'niacinamide', 'panthenol'],
    );
    const other = card(
      'other',
      'LabC',
      'Barrier Cream',
      ['cream'],
      ['aqua', 'niacinamide', 'panthenol'],
    );
    const { similar } = relatedProducts([anchor, same, other], anchor, profile);
    const ids = similar.map((r) => r.product.i);
    expect(ids).toContain('same');
    expect(ids).not.toContain('other');
  });

  it('при равных составах впереди другая марка, а не тот же бренд', () => {
    const rival = card(
      'rival',
      'LabB',
      'Niacinamide Serum',
      ['serum'],
      ['aqua', 'niacinamide', 'panthenol'],
    );
    const sibling = card(
      'sibling',
      'LabA',
      'Niacinamide Serum+',
      ['serum'],
      ['aqua', 'niacinamide', 'panthenol'],
    );
    const { similar } = relatedProducts([anchor, rival, sibling], anchor, profile);
    expect(similar[0].product.i, 'тот же бренд не должен выигрывать «похожее»').toBe('rival');
  });

  it('общие активы видны в объяснении', () => {
    const rival = card(
      'rival',
      'LabB',
      'Cica Niacinamide',
      ['serum'],
      ['aqua', 'niacinamide', 'panthenol'],
    );
    const { similar } = relatedProducts([anchor, rival], anchor, profile);
    expect(similar[0].matched).toEqual(expect.arrayContaining(['niacinamide', 'panthenol']));
  });

  it('предел качества и безопасности работает и здесь: карточка ниже порога не попадает', () => {
    const weak = card('weak', 'LabD', 'Cheap Serum', ['serum'], ['aqua', 'niacinamide'], { q: 10 });
    const { similar } = relatedProducts([anchor, weak], anchor, profile);
    expect(similar.map((r) => r.product.i)).not.toContain('weak');
  });
});

describe('relatedProducts — пара к средству', () => {
  it('после сыворотки просит крем, а не ещё одну сыворотку', () => {
    const cream = card('cream', 'LabE', 'Barrier Cream', ['cream'], ['aqua', 'ceramide np']);
    const { pairs } = relatedProducts([anchor, cream], anchor, profile);
    const next = pairs.find((p) => p.reasonKey === 'match.search.pair.nextStep');
    expect(next?.result.product.i).toBe('cream');
  });

  it('к средству с кислотой SPF идёт отдельной причиной «защита»', () => {
    const acid = card(
      'acid',
      'LabA',
      'AHA Peel',
      ['serum'],
      ['aqua', 'glycolic acid', 'lactic acid'],
    );
    const spf = card('spf', 'LabF', 'Daily Sunscreen', ['spf'], ['aqua', 'ethylhexyl triazone']);
    const { pairs } = relatedProducts([acid, spf], acid, profile);
    const protect = pairs.find((p) => p.reasonKey === 'match.search.pair.protect');
    expect(protect?.result.product.i, 'SPF обязан быть в паре к кислотам').toBe('spf');
  });

  it('для эксфолианта с кислотами предлагает следующий шаг и защиту SPF', () => {
    const exfol = card(
      'exfol',
      'LabA',
      'AHA 30% Peeling Solution',
      ['exfoliant'],
      ['aqua', 'glycolic acid', 'salicylic acid'],
    );
    const toner = card('toner', 'LabT', 'Soothing Toner', ['toner'], ['aqua', 'panthenol']);
    const spf = card('spf', 'LabF', 'Daily Sunscreen', ['spf'], ['aqua', 'ethylhexyl triazone']);
    const { pairs } = relatedProducts([exfol, toner, spf], exfol, profile);
    expect(pairs.find((p) => p.reasonKey === 'match.search.pair.nextStep')?.result.product.i).toBe(
      'toner',
    );
    expect(pairs.find((p) => p.reasonKey === 'match.search.pair.protect')?.result.product.i).toBe(
      'spf',
    );
  });

  it('пара не дублирует карточку из «аналогов»', () => {
    const rival = card(
      'rival',
      'LabB',
      'Niaci Serum',
      ['serum'],
      ['aqua', 'niacinamide', 'panthenol'],
    );
    const cream = card('cream2', 'LabE', 'Cream', ['cream'], ['aqua', 'ceramide np']);
    const { similar, pairs } = relatedProducts([anchor, rival, cream], anchor, profile);
    const ids = new Set([
      ...similar.map((s) => s.product.i),
      ...pairs.map((p) => p.result.product.i),
    ]);
    expect(ids.size).toBe(similar.length + pairs.length);
  });
});

describe('relatedProducts — процент совпадения через bonus', () => {
  it('считает реальный bonus для similar/pairs вместо константы 55%', () => {
    const curatedRival = faceFixture(
      card(
        'curated-rival',
        'Anua',
        'Niacinamide 10 TXA 4 Serum',
        ['serum'],
        ['aqua', 'niacinamide', 'panthenol'],
        { q: 92, dem: 70 },
      ),
    );
    const plainRival = card(
      'plain-rival',
      'LabC',
      'Basic Niacinamide Serum',
      ['serum'],
      ['aqua', 'niacinamide', 'panthenol'],
      { q: 72, pop: 10 },
    );
    const { similar } = relatedProducts([anchor, curatedRival, plainRival], anchor, profile);
    const curatedRes = similar.find((r) => r.product.i === 'curated-rival');
    const plainRes = similar.find((r) => r.product.i === 'plain-rival');
    expect(curatedRes?.percent).toBeGreaterThan(80);
    expect(plainRes?.percent).toBeGreaterThan(55);
    expect(curatedRes!.percent).toBeGreaterThan(plainRes!.percent);
  });
});
