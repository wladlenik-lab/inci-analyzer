export {};

import { describe, expect, it } from 'vitest';
import { extractInciFromPage } from './qa-second-source';

/**
 * Извлечение списка с витрины — отдельная поверхность риска: страница ритейлера
 * оканчивается кнопками интерфейса, и если маркер конца списка их не знает,
 * «Развернуть» уезжает в INCI. Дальше этот хвост либо молча резолвится как
 * ингредиент, либо ломает сверку региональных публикаций (дефект D-36).
 */

describe('extractInciFromPage: хвост интерфейса не входит в список', () => {
  const tokens = Array.from({ length: 12 }, (_, i) => `INGREDIENT ${i}`).join(', ');

  it('обрезает русскую кнопку «Развернуть»', () => {
    const html = `<div>Состав: AQUA, GLYCERIN, ${tokens} TRIETHANOLAMINE Развернуть</div>`;
    const inci = extractInciFromPage(html) ?? '';
    expect(inci).toContain('TRIETHANOLAMINE');
    expect(inci.toLowerCase()).not.toContain('развернуть');
    expect(inci.toLowerCase()).not.toContain('подробнее');
  });

  it('обрезает английские служебные блоки', () => {
    const html = `<div>Ingredients: WATER, GLYCERIN, ${tokens}, TOCOPHEROL. Country of Origin: France</div>`;
    const inci = extractInciFromPage(html) ?? '';
    expect(inci.toLowerCase()).not.toContain('country of origin');
    expect(inci).toContain('TOCOPHEROL');
  });
});
