/**
 * clipboard.test.ts — «скопировать название» как замена ценам и ссылкам.
 *
 * После 13.10.2026 это единственное действие, которое раздел предлагает вместо
 * перехода в магазин (фидбек: «цены не соответствуют, ссылок нет почти нигде —
 * либо на всё, либо нигде»). Значит строка копирования обязана быть пригодной
 * для поиска средствами, а отказ Clipboard API — видимым, а не проглоченным.
 */
import { describe, expect, it, vi } from 'vitest';
import type { MatchProduct } from './types';
import { copyProductTitle, productSearchTitle } from './clipboard';

const product = (over: Partial<MatchProduct> = {}): MatchProduct =>
  ({
    i: 'x:1',
    b: 'COSRX',
    n: 'The Retinol 0.1 Cream',
    c: ['cream'],
    ci: ['aqua'],
    tr: [],
    t: 1,
    img: '',
    ...over,
  }) as MatchProduct;

const withPack = (quantity: number, unit: 'ml' | 'g'): MatchProduct =>
  product({
    face: {
      offers: [{ package: { quantity, unit } }],
    },
  } as unknown as Partial<MatchProduct>);

describe('productSearchTitle — что именно уходит в буфер', () => {
  it('даёт «бренд + название» и складывает переносы строк/повторы пробелов', () => {
    expect(productSearchTitle(product(), 'ru')).toBe('COSRX The Retinol 0.1 Cream');
    expect(productSearchTitle(product({ b: '  Lab   A ', n: 'Gel\nWash' }), 'ru')).toBe(
      'Lab A Gel Wash',
    );
  });

  it('добавляет объём, если каталог его знает, и подписывает его по языку', () => {
    expect(productSearchTitle(withPack(50, 'ml'), 'ru')).toBe('COSRX The Retinol 0.1 Cream 50 мл');
    expect(productSearchTitle(withPack(50, 'ml'), 'en')).toBe('COSRX The Retinol 0.1 Cream 50 ml');
    expect(productSearchTitle(withPack(60, 'g'), 'ru')).toBe('COSRX The Retinol 0.1 Cream 60 г');
  });

  it('не выдумывает объём: пустые офферы и нулевой пакет остаются без цифр', () => {
    expect(productSearchTitle(product({ face: { offers: [] } as never }), 'ru')).toBe(
      'COSRX The Retinol 0.1 Cream',
    );
    expect(productSearchTitle(withPack(0, 'ml'), 'ru')).toBe('COSRX The Retinol 0.1 Cream');
  });
});

describe('copyProductTitle — честный ответ о результате копирования', () => {
  it('возвращает текст и признак успеха, когда Clipboard API есть', async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const res = await copyProductTitle(withPack(50, 'ml'), 'ru');
    expect(res.ok).toBe(true);
    expect(res.text).toBe('COSRX The Retinol 0.1 Cream 50 мл');
    expect(writeText).toHaveBeenCalledWith(res.text);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
  });

  it('при отказе API оставляет текст: UI обязан показать, что именно не скопировалось', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    // В jsdom нет ни Clipboard API, ни execCommand — это и есть «отказ», который
    // в живом WebView случается в приватном режиме и на старых сборках.
    const res = await copyProductTitle(product(), 'en');
    expect(res.ok).toBe(false);
    expect(res.text, 'текст при отказе всё равно нужен человеку').toBe(
      'COSRX The Retinol 0.1 Cream',
    );
  });
});
