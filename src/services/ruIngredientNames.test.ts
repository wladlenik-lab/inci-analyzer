/**
 * Тесты обратного маппинга EN→RU для отображаемых имён (шаг 10-3).
 */

import { describe, it, expect } from 'vitest';
import { getRuIngredientDisplayName, translateRuIngredientQuery } from './ruIngredientNames';

describe('getRuIngredientDisplayName', () => {
  it('возвращает русское имя для известного INCI', () => {
    expect(getRuIngredientDisplayName('retinol')).toBe('Ретинол');
    expect(getRuIngredientDisplayName('Niacinamide')).toBe('Ниацинамид');
    expect(getRuIngredientDisplayName('hyaluronic acid')).toBe('Гиалуроновая кислота');
  });

  it('возвращает null для неизвестного INCI', () => {
    expect(getRuIngredientDisplayName('aqua')).toBeNull();
    expect(getRuIngredientDisplayName('unknown compound xyz')).toBeNull();
  });

  it('round-trip: RU-запрос → INCI → RU-имя', () => {
    const en = translateRuIngredientQuery('ретинол');
    expect(en).toBe('retinol');
    expect(getRuIngredientDisplayName(en!)).toBe('Ретинол');
  });
});
