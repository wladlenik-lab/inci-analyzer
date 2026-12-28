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
    // ENG-03: «вода» добавлена в словарь (русские составы с маркетплейсов),
    // поэтому aqua теперь имеет RU-имя — это намеренное улучшение.
    expect(getRuIngredientDisplayName('aqua')).toBe('Вода');
    expect(getRuIngredientDisplayName('unknown compound xyz')).toBeNull();
  });

  it('round-trip: RU-запрос → INCI → RU-имя', () => {
    const en = translateRuIngredientQuery('ретинол');
    expect(en).toBe('retinol');
    expect(getRuIngredientDisplayName(en!)).toBe('Ретинол');
  });

  it('покрывает все русские INCI-термины Гельтек Retiderm 0.5 и канонические активы REAL_ACTIVE_RE', () => {
    const retidermRuTerms: Array<[string, string]> = [
      ['вода очищенная', 'aqua'],
      ['глицерил стеарат se', 'glyceryl stearate se'],
      ['аскорбил глюкозид', 'ascorbyl glucoside'],
      ['бутиленгликоль', 'butylene glycol'],
      ['масло сладкого миндаля', 'prunus amygdalus dulcis oil'],
      ['токоферил ацетат', 'tocopheryl acetate'],
      ['полисорбат 20', 'polysorbate 20'],
      ['феноксиэтанол', 'phenoxyethanol'],
      ['отдушка', 'fragrance'],
      ['биосахаридная камедь-1', 'biosaccharide gum-1'],
      ['полиглицерил-6 дистеарат', 'polyglyceryl-6 distearate'],
      ['эфиры жожоба', 'jojoba esters'],
      ['полиглицерил-3 пчелиный воск', 'polyglyceryl-3 beeswax'],
    ];
    for (const [ru, expectedEn] of retidermRuTerms) {
      expect(translateRuIngredientQuery(ru), ru).toBe(expectedEn);
    }

    expect(translateRuIngredientQuery('дисодиум эдта')).toBe('disodium edta');

    const canonicalActives = [
      'niacinamide',
      'salicylic acid',
      'tranexamic acid',
      'azelaic acid',
      'glycolic acid',
      'lactic acid',
      'mandelic acid',
      'retinol',
      'retinal',
      'adapalene',
      'bakuchiol',
      'ascorbic acid',
      'tocopherol',
      'panthenol',
      'allantoin',
      'urea',
      'squalane',
      'caffeine',
      'arbutin',
      'ectoin',
      'propolis',
      'bisabolol',
      'adenosine',
      'zinc pca',
      'ceramide np',
      'sodium hyaluronate',
      'hyaluronic acid',
      'centella asiatica',
      'madecassoside',
      'asiaticoside',
      'cholesterol',
      'phytosphingosine',
      'benzoyl peroxide',
      'melaleuca alternifolia leaf oil',
    ];
    for (const active of canonicalActives) {
      const display = getRuIngredientDisplayName(active);
      expect(display, active).toBeTruthy();
      expect(display!, active).toMatch(/[а-яё]/i);
    }
  });
});
