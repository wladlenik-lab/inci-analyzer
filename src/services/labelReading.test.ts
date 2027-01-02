import { beforeAll, describe, expect, it } from 'vitest';
import { loadCosingData } from './cosingLoader';
import { applyFix, readLabel } from './labelReading';

describe('чтение состава во время ввода', () => {
  beforeAll(async () => {
    await loadCosingData();
  }, 30_000);

  it('всё знакомо', () => {
    expect(readLabel('Ingredients: Aqua, Glycerin, Niacinamide')).toEqual({ total: 3, unread: [] });
  });

  it('опечатке предлагает исправление, но сам текст не трогает', () => {
    const text = 'Aqua, Glycerin, Niacinamde, Panthenol';
    const { total, unread } = readLabel(text);
    expect(total).toBe(4);
    expect(unread).toEqual([{ raw: 'Niacinamde', fix: 'Niacinamide' }]);
    expect(applyFix(text, unread[0])).toBe('Aqua, Glycerin, Niacinamide, Panthenol');
  });

  it('слово, похожее ни на что, показывает без догадок', () => {
    expect(readLabel('Aqua, Бабушкин секрет').unread).toEqual([{ raw: 'Бабушкин секрет' }]);
  });
});
