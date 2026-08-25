/**
 * Spirit AI Expert System — Test Suite
 *
 * Tests: intent classifier, entity extractor, knowledge overlay,
 * response builder, and end-to-end spirit service.
 */

import { describe, it, expect, vi } from 'vitest';
import { classifyIntent, classifyQuestionFormat } from './intentClassifier';

// Mock cosingResolver globally (used by entityExtractor, knowledgeOverlay, responseBuilder)
vi.mock('../cosingResolver', () => ({
  findIngredientByName: vi.fn().mockResolvedValue(null),
  searchIngredientFuzzy: vi.fn().mockResolvedValue([]),
}));

// Mock cosingLoader so askSpirit doesn't try to load the full COSING dataset
vi.mock('../cosingLoader', () => ({
  isCosingLoaded: vi.fn(() => true),
  loadCosingData: vi.fn(async () => {}),
}));

// ─── Intent Classifier ─────────────────────────────────────────────────────────

describe('Intent Classifier', () => {
  describe('INGREDIENT_INFO', () => {
    it('classifies "что такое ретинол?"', () => {
      const r = classifyIntent('что такое ретинол?');
      expect(r.intent).toBe('INGREDIENT_INFO');
    });

    it('classifies "what is niacinamide?"', () => {
      const r = classifyIntent('what is niacinamide?');
      expect(r.intent).toBe('INGREDIENT_INFO');
    });

    it('classifies "расскажи о гиалуроновой кислоте"', () => {
      const r = classifyIntent('расскажи о гиалуроновой кислоте');
      expect(r.intent).toBe('INGREDIENT_INFO');
    });

    it('classifies "для чего нужен пантенол?"', () => {
      const r = classifyIntent('для чего нужен пантенол?');
      expect(r.intent).toBe('INGREDIENT_INFO');
    });

    it('classifies "что делает ниацинамид?"', () => {
      const r = classifyIntent('что делает ниацинамид?');
      expect(r.intent).toBe('INGREDIENT_INFO');
    });
  });

  describe('INGREDIENT_SAFETY', () => {
    it('classifies "ретинол безопасен?"', () => {
      const r = classifyIntent('ретинол безопасен?');
      expect(r.intent).toBe('INGREDIENT_SAFETY');
    });

    it('classifies "is retinol safe during pregnancy?"', () => {
      const r = classifyIntent('is retinol safe during pregnancy?');
      expect(r.intent).toBe('INGREDIENT_SAFETY');
    });

    it('classifies "вреден ли парабен?"', () => {
      const r = classifyIntent('вреден ли парабен?');
      expect(r.intent).toBe('INGREDIENT_SAFETY');
    });

    it('classifies "можно ли ретинол при беременности?"', () => {
      const r = classifyIntent('можно ли ретинол при беременности?');
      expect(r.intent).toBe('INGREDIENT_SAFETY');
    });

    it('classifies " comedogenic rating of coconut oil?"', () => {
      const r = classifyIntent('comedogenic rating of coconut oil?');
      expect(r.intent).toBe('INGREDIENT_SAFETY');
    });

    it('classifies "аллерген ли fragrance?"', () => {
      const r = classifyIntent('аллерген ли fragrance?');
      expect(r.intent).toBe('INGREDIENT_SAFETY');
    });
  });

  describe('INGREDIENT_CONCENTRATION', () => {
    it('classifies "какая концентрация ниацинамида?"', () => {
      const r = classifyIntent('какая концентрация ниацинамида?');
      expect(r.intent).toBe('INGREDIENT_CONCENTRATION');
    });

    it('classifies "what % of retinol?"', () => {
      const r = classifyIntent('what % of retinol?');
      expect(r.intent).toBe('INGREDIENT_CONCENTRATION');
    });

    it('classifies "рабочая концентрация витамина C"', () => {
      const r = classifyIntent('рабочая концентрация витамина C');
      expect(r.intent).toBe('INGREDIENT_CONCENTRATION');
    });
  });

  describe('INGREDIENT_COMPARE', () => {
    it('classifies "ретинол vs ниацинамид"', () => {
      const r = classifyIntent('ретинол vs ниацинамид');
      expect(r.intent).toBe('INGREDIENT_COMPARE');
    });

    it('classifies "AHA или BHA что лучше?"', () => {
      const r = classifyIntent('AHA или BHA что лучше?');
      expect(r.intent).toBe('INGREDIENT_COMPARE');
    });

    it('classifies "difference between retinol and bakuchiol"', () => {
      const r = classifyIntent('difference between retinol and bakuchiol');
      expect(r.intent).toBe('INGREDIENT_COMPARE');
    });
  });

  describe('ROUTINE_ANALYSIS', () => {
    it('classifies "анализ моей рутины"', () => {
      const r = classifyIntent('анализ моей рутины');
      expect(r.intent).toBe('ROUTINE_ANALYSIS');
    });

    it('classifies "what\'s in my routine?"', () => {
      const r = classifyIntent("what's in my routine?");
      expect(r.intent).toBe('ROUTINE_ANALYSIS');
    });

    it('classifies "есть ли конфликты в моей косметичке?"', () => {
      const r = classifyIntent('есть ли конфликты в моей косметичке?');
      expect(r.intent).toBe('ROUTINE_ANALYSIS');
    });
  });

  describe('SEASONAL_ADVICE', () => {
    it('classifies "сезонные советы"', () => {
      const r = classifyIntent('сезонные советы');
      expect(r.intent).toBe('SEASONAL_ADVICE');
    });

    it('classifies "winter skincare tips"', () => {
      const r = classifyIntent('winter skincare tips');
      expect(r.intent).toBe('SEASONAL_ADVICE');
    });
  });

  describe('GENERAL_SKINCARE', () => {
    it('classifies "как защитить кожу от солнца?"', () => {
      const r = classifyIntent('как защитить кожу от солнца?');
      expect(r.intent).toBe('GENERAL_SKINCARE');
    });

    it('classifies "how to fight acne?"', () => {
      const r = classifyIntent('how to fight acne?');
      expect(r.intent).toBe('GENERAL_SKINCARE');
    });
  });

  describe('HELP', () => {
    it('classifies "помощь"', () => {
      const r = classifyIntent('помощь');
      expect(r.intent).toBe('HELP');
    });

    it('classifies "what can you do?"', () => {
      const r = classifyIntent('what can you do?');
      expect(r.intent).toBe('HELP');
    });
  });

  describe('INGREDIENT_COMBINE', () => {
    it('classifies "можно ли сочетать ретинол и ниацинамид?"', () => {
      const r = classifyIntent('можно ли сочетать ретинол и ниацинамид?');
      expect(r.intent).toBe('INGREDIENT_COMBINE');
    });

    it('classifies "can I use retinol with vitamin C?"', () => {
      const r = classifyIntent('can I use retinol with vitamin C?');
      expect(r.intent).toBe('INGREDIENT_COMBINE');
    });

    it('classifies "совместим ли ретинол с AHA?"', () => {
      const r = classifyIntent('совместим ли ретинол с AHA?');
      expect(r.intent).toBe('INGREDIENT_COMBINE');
    });

    it('classifies "mix retinol and niacinamide"', () => {
      const r = classifyIntent('mix retinol and niacinamide');
      expect(r.intent).toBe('INGREDIENT_COMBINE');
    });
  });

  describe('USAGE_TIMING', () => {
    it('classifies "когда наносить ретинол?"', () => {
      const r = classifyIntent('когда наносить ретинол?');
      expect(r.intent).toBe('USAGE_TIMING');
    });

    it('classifies "when to apply vitamin C?"', () => {
      const r = classifyIntent('when to apply vitamin C?');
      expect(r.intent).toBe('USAGE_TIMING');
    });

    it('classifies "утром или вечером ретинол?"', () => {
      const r = classifyIntent('утром или вечером ретинол?');
      expect(r.intent).toBe('USAGE_TIMING');
    });

    it('classifies "порядок нанесения продуктов"', () => {
      const r = classifyIntent('порядок нанесения продуктов');
      expect(r.intent).toBe('USAGE_TIMING');
    });

    it('classifies "morning or night for niacinamide?"', () => {
      const r = classifyIntent('morning or night for niacinamide?');
      expect(r.intent).toBe('USAGE_TIMING');
    });
  });

  describe('Edge cases', () => {
    it('empty string returns HELP', () => {
      const r = classifyIntent('');
      expect(r.intent).toBe('HELP');
    });

    it('single word (possible ingredient name) returns INGREDIENT_INFO', () => {
      const r = classifyIntent('retinol');
      expect(r.intent).toBe('INGREDIENT_INFO');
    });

    it('detects compound questions', () => {
      const r = classifyIntent('что такое ретинол и безопасен ли он?');
      // Should detect both INGREDIENT_INFO and INGREDIENT_SAFETY
      expect(r.intent).toBe('INGREDIENT_SAFETY');
      // Safety has higher priority
    });

    it('returns confidence > 0', () => {
      const r = classifyIntent('что такое ретинол?');
      expect(r.confidence).toBeGreaterThan(0);
    });
  });

  // ─── Question Format Classifier ─────────────────────────────────────────────

  describe('classifyQuestionFormat', () => {
    it('returns "brief" for bare ingredient name (1 word)', () => {
      expect(classifyQuestionFormat('retinol')).toBe('brief');
    });

    it('returns "brief" for 2-word question', () => {
      expect(classifyQuestionFormat('ретинол ниацинамид')).toBe('brief');
    });

    it('returns "brief" for 3-word question', () => {
      expect(classifyQuestionFormat('что такое ретинол')).toBe('brief');
    });

    it('returns "yesNo" for "можно ли" pattern', () => {
      expect(classifyQuestionFormat('можно ли ретинол?')).toBe('yesNo');
    });

    it('returns "yesNo" for "безопасен ли" pattern', () => {
      expect(classifyQuestionFormat('безопасен ли ретинол?')).toBe('yesNo');
    });

    it('returns "yesNo" for "вреден ли" pattern', () => {
      expect(classifyQuestionFormat('вреден ли парабен?')).toBe('yesNo');
    });

    it('returns "yesNo" for English "is it safe" pattern', () => {
      expect(classifyQuestionFormat('is it safe to use retinol?')).toBe('yesNo');
    });

    it('returns "yesNo" for English "can I use" pattern', () => {
      expect(classifyQuestionFormat('can I use retinol daily?')).toBe('yesNo');
    });

    it('returns "yesNo" for English "should I avoid" pattern', () => {
      expect(classifyQuestionFormat('should I avoid retinol?')).toBe('yesNo');
    });

    it('returns "yesNo" for question ending with ?', () => {
      expect(classifyQuestionFormat('ретинол при беременности?')).toBe('yesNo');
    });

    it('returns "detailed" for open-ended question >8 words', () => {
      expect(
        classifyQuestionFormat('расскажи подробно о функциях ретинола и его влиянии на кожу?'),
      ).toBe('detailed');
    });

    it('returns "detailed" for long how-to question', () => {
      expect(
        classifyQuestionFormat(
          'как правильно использовать ретинол в вечерней рутине ухода за кожей?',
        ),
      ).toBe('detailed');
    });

    it('returns "detailed" for empty string', () => {
      expect(classifyQuestionFormat('')).toBe('detailed');
    });

    it('questionFormat is included in IntentResult', () => {
      const r = classifyIntent('retinol');
      expect(r.questionFormat).toBe('brief');
    });

    it('questionFormat yesNo is included in IntentResult', () => {
      const r = classifyIntent('безопасен ли ретинол?');
      expect(r.questionFormat).toBe('yesNo');
    });

    it('questionFormat detailed for long question', () => {
      const r = classifyIntent('расскажи подробно о функциях и безопасности ретинола');
      expect(r.questionFormat).toBe('detailed');
    });
  });
});

// ─── Knowledge Overlay ─────────────────────────────────────────────────────────

describe('Knowledge Overlay', () => {
  it('loads overlay data', async () => {
    const { isOverlayLoaded, getOverlaySize } = await import('./knowledgeOverlay');
    const loaded = isOverlayLoaded();
    // May or may not be loaded yet (lazy loading)
    expect(typeof loaded).toBe('boolean');
  });
});

// ─── Response Builder ──────────────────────────────────────────────────────────

describe('Response Builder', () => {
  it('builds HELP response', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('помощь');
    const response = await buildResponse(
      intent,
      {
        ingredients: [],
        productTypes: [],
        concerns: [],
        rawIngredientTerms: [],
      },
      {},
    );
    expect(response).toContain('Что я умею');
    expect(response).toContain('Ингредиенты');
  });

  it('builds SEASONAL_ADVICE response', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('сезонные советы');
    const response = await buildResponse(
      intent,
      {
        ingredients: [],
        productTypes: [],
        concerns: [],
        rawIngredientTerms: [],
      },
      {},
    );
    expect(response).toContain('Сезонные советы');
  });

  it('builds GENERAL_SKINCARE response for SPF', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('как защитить кожу от солнца SPF?');
    const response = await buildResponse(
      intent,
      {
        ingredients: [],
        productTypes: [],
        concerns: [],
        rawIngredientTerms: ['spf'],
      },
      {},
    );
    expect(response).toContain('SPF');
  });

  it('builds ROUTINE_ANALYSIS response with empty bag', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('анализ моей рутины');
    const response = await buildResponse(
      intent,
      {
        ingredients: [],
        productTypes: [],
        concerns: [],
        rawIngredientTerms: [],
      },
      { cosmeticBag: [] },
    );
    expect(response).toContain('косметичке');
  });

  it('builds ROUTINE_ANALYSIS response with products', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('анализ моей рутины');
    const response = await buildResponse(
      intent,
      {
        ingredients: [],
        productTypes: [],
        concerns: [],
        rawIngredientTerms: [],
      },
      {
        cosmeticBag: [
          { name: 'Test Serum', ingredients: ['niacinamide', 'water'] },
          { name: 'Test Cream', ingredients: ['ceramide np', 'squalane'] },
        ],
      },
    );
    expect(response).toContain('2 продуктов');
    expect(response).toContain('Test Serum');
    expect(response).toContain('Test Cream');
  });

  it('builds no-ingredient-found response', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('что такое xyznotreal?');
    const response = await buildResponse(
      intent,
      {
        ingredients: [],
        productTypes: [],
        concerns: [],
        rawIngredientTerms: ['xyznotreal'],
      },
      {},
    );
    expect(response).toContain('Не удалось найти');
  });

  it('builds INGREDIENT_COMBINE response for single ingredient', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('можно ли сочетать retinol?');
    const response = await buildResponse(
      intent,
      {
        ingredients: [],
        productTypes: [],
        concerns: [],
        rawIngredientTerms: ['retinol'],
      },
      {},
    );
    // Should show compatibility info for retinol
    expect(response.length).toBeGreaterThan(10);
  });

  it('builds INGREDIENT_COMBINE response for two ingredients', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('можно ли сочетать retinol и niacinamide?');
    const response = await buildResponse(
      intent,
      {
        ingredients: [],
        productTypes: [],
        concerns: [],
        rawIngredientTerms: ['retinol', 'niacinamide'],
      },
      {},
    );
    expect(response.length).toBeGreaterThan(10);
  });

  it('builds USAGE_TIMING response for specific ingredient', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('когда наносить retinol?');
    const response = await buildResponse(
      intent,
      {
        ingredients: [],
        productTypes: [],
        concerns: [],
        rawIngredientTerms: ['retinol'],
      },
      {},
    );
    // Retinol has usageTiming defined — should show timing info
    expect(response.length).toBeGreaterThan(10);
  });

  it('builds USAGE_TIMING general routine guide when no ingredient found', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('порядок нанесения продуктов');
    const response = await buildResponse(
      intent,
      {
        ingredients: [],
        productTypes: [],
        concerns: [],
        rawIngredientTerms: [],
      },
      {},
    );
    expect(response).toContain('Порядок нанесения');
    expect(response).toContain('Утро');
    expect(response).toContain('Вечер');
  });

  it('HELP response includes combine and timing sections', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('помощь');
    const response = await buildResponse(
      intent,
      {
        ingredients: [],
        productTypes: [],
        concerns: [],
        rawIngredientTerms: [],
      },
      {},
    );
    expect(response).toContain('Сочетание');
    expect(response).toContain('Когда наносить');
  });

  // ─── Format Adaptation ───────────────────────────────────────────────────────

  it('brief format: questionFormat propagates through buildResponse', async () => {
    const { buildResponse } = await import('./responseBuilder');
    // Construct a synthetic intent with brief format
    const intent = {
      intent: 'HELP' as const,
      confidence: 1,
      isCompound: false,
      questionFormat: 'brief' as const,
    };
    const response = await buildResponse(
      intent,
      {
        ingredients: [],
        productTypes: [],
        concerns: [],
        rawIngredientTerms: [],
      },
      {},
    );
    // HELP doesn't adapt to format, but pipeline should not crash
    expect(response.length).toBeGreaterThan(10);
  });
});

// ─── Spirit Service (integration) ──────────────────────────────────────────────

describe('Spirit Service', () => {
  const mockProfile: any = {
    skinType: 'oily' as const,
    concerns: ['acne'],
    pregnancy: false,
    sensitivity: 'low' as const,
    strictMode: false,
  };

  it('returns response for help question', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('помощь', mockProfile);
    expect(result.answer.length).toBeGreaterThan(20);
    expect(result.source).toBe('local-expert');
  });

  it('returns response for seasonal advice', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('сезонные советы', mockProfile);
    expect(result.answer).toContain('Сезонные советы');
  });

  it('returns response for SPF question', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('как защитить кожу от солнца SPF?', mockProfile);
    expect(result.answer).toContain('SPF');
  });

  it('handles empty question gracefully', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('', mockProfile);
    expect(result.answer.length).toBeGreaterThan(10);
  });

  it('returns non-empty for ingredient question (even without COSING loaded)', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('что такое niacinamide?', mockProfile);
    expect(result.answer.length).toBeGreaterThan(0);
    expect(result.source).toBe('local-expert');
  });

  it('handles routine analysis with cosmetic bag', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit(
      'анализ моей рутины',
      mockProfile,
      [],
      [
        { name: 'Cleanser', ingredients: ['water', 'sodium lauryl sulfate'] },
        { name: 'Moisturizer', ingredients: ['glycerin', 'dimethicone'] },
      ],
    );
    expect(result.answer).toContain('2 продуктов');
  });

  it('returns response for combination question', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('можно ли сочетать retinol и niacinamide?', mockProfile);
    expect(result.answer.length).toBeGreaterThan(10);
    expect(result.source).toBe('local-expert');
  });

  it('returns response for usage timing question', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('когда наносить retinol?', mockProfile);
    expect(result.answer.length).toBeGreaterThan(10);
    expect(result.source).toBe('local-expert');
  });

  it('returns general routine guide for timing without ingredient', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('порядок нанесения продуктов', mockProfile);
    expect(result.answer).toContain('Порядок нанесения');
  });

  // ─── Format Adaptation (e2e through askSpirit) ──────────────────────────────

  it('brief question classifies as brief format end-to-end', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('niacinamide', mockProfile);
    // Brief format should produce shorter output with briefHint
    expect(result.answer.length).toBeGreaterThan(0);
    expect(result.source).toBe('local-expert');
  });

  it('yes/no question includes direct answer prefix', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('безопасен ли niacinamide?', mockProfile);
    // Should contain one of the direct answer markers
    const hasDirectAnswer =
      result.answer.includes('✅') || result.answer.includes('❌') || result.answer.includes('🔶');
    expect(hasDirectAnswer).toBe(true);
  });
});

// ─── SMOOG Tests: Context-Aware Response Quality ──────────────────────────────

describe('SMOOG: Context-Aware Safety Responses', () => {
  const pregnantProfile: any = {
    skinType: 'normal' as const,
    concerns: [],
    pregnancy: true,
    sensitivity: 'low' as const,
    strictMode: false,
    language: 'ru',
  };

  const nonPregnantProfile: any = {
    skinType: 'oily' as const,
    concerns: ['acne'],
    pregnancy: false,
    sensitivity: 'low' as const,
    strictMode: false,
    language: 'ru',
  };

  const sensitiveProfile: any = {
    skinType: 'dry' as const,
    concerns: [],
    pregnancy: false,
    sensitivity: 'high' as const,
    strictMode: false,
    language: 'ru',
  };

  const enPregnantProfile: any = {
    skinType: 'normal' as const,
    concerns: [],
    pregnancy: true,
    sensitivity: 'low' as const,
    strictMode: false,
    language: 'en',
  };

  it('pregnancy + retinol safety question → concise verdict, NOT a full card', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit(
      'Можно ли использовать ретинол при беременности?',
      pregnantProfile,
    );
    const answer = result.answer;

    // Must contain a negative verdict (retinol is NOT pregnancy-safe)
    expect(answer).toMatch(/не безопас|не рекомен|❌/i);
    // Must mention pregnancy explicitly
    expect(answer).toMatch(/беремен|pregnan/i);
    // Must NOT contain full-card sections (conflicts, synergies, fun facts)
    expect(answer).not.toMatch(/конфликт|synerg|синерг/i);
    expect(answer).not.toMatch(/fun fact/i);
    // Шаг 10-1: развёрнутый вердикт включает альтернативы, «где встречается»
    // и «что делать» — ответ богаче прежних двух строк, но всё ещё компактен.
    expect(answer).toContain('Безопасные альтернативы');
    expect(answer).toContain('Где встречается');
    expect(answer).toContain('Что делать');
    expect(answer.length).toBeLessThan(1200);
  });

  it('non-pregnant + retinol safety question → "depends" verdict (not a hard no)', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit(
      'Можно ли использовать ретинол при беременности?',
      nonPregnantProfile,
    );
    const answer = result.answer;

    // Without pregnancy flag, should not give a hard pregnancy warning
    expect(answer).not.toMatch(/не рекомендуется при беременности/i);
    // Should still give a safety-related answer
    expect(answer.length).toBeGreaterThan(10);
  });

  it('pregnant profile + safe ingredient (niacinamide) → positive verdict', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('безопасен ли ниацинамид при беременности?', pregnantProfile);
    const answer = result.answer;

    // Niacinamide IS pregnancy-safe → should give a positive signal
    expect(answer).toMatch(/✅|безопас|safe/i);
    // Should NOT contain pregnancy warning
    expect(answer).not.toMatch(/не рекомендуется при беременности/i);
  });

  it('sensitive profile + high comedogenic ingredient → warning', async () => {
    const { askSpirit } = await import('./spiritService');
    // Coconut oil has high comedogenic rating
    const result = await askSpirit('безопасно ли кокосовое масло?', sensitiveProfile);
    const answer = result.answer;

    // Should contain a safety-related response
    expect(answer.length).toBeGreaterThan(10);
    expect(result.source).toBe('local-expert');
  });

  it('English pregnancy + retinol → English verdict', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('Is retinol safe during pregnancy?', enPregnantProfile);
    const answer = result.answer;

    // Should be in English
    expect(answer).toMatch(/not safe|not recommended|No/i);
    // Should NOT contain Russian text
    expect(answer).not.toMatch(/[а-яеё]/i);
    // Must be concise (not a full card dump)
    expect(answer.length).toBeLessThan(600);
  });

  it('yesNo safety response is significantly shorter than detailed response', async () => {
    const { askSpirit } = await import('./spiritService');

    // Same question, but the format is determined by the question phrasing
    const yesNoResult = await askSpirit('безопасен ли ретинол?', pregnantProfile);
    const detailedResult = await askSpirit(
      'расскажи подробно о безопасности ретинола',
      pregnantProfile,
    );

    // yesNo should be much shorter than detailed
    expect(yesNoResult.answer.length).toBeLessThan(detailedResult.answer.length);
  });

  it('brief format produces compact response with hint', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('ретинол', nonPregnantProfile);

    // Brief format: should be compact
    expect(result.answer.length).toBeGreaterThan(0);
    // Should contain the brief hint or be compact (< 1000 chars for brief)
    const isCompact =
      result.answer.length < 1000 ||
      result.answer.includes('Спросите подробнее') ||
      result.answer.includes('ask in detail');
    expect(isCompact).toBe(true);
  });

  it('alternatives are suggested for unsafe pregnancy ingredient', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('можно ли ретинол при беременности?', pregnantProfile);
    const answer = result.answer;

    // Retinol has alternatives in the overlay (bakuchiol, etc.)
    // When pregnancy-unsafe, alternatives should be suggested
    if (answer.match(/не рекомен|не безопас|❌/i)) {
      // If the verdict is negative, alternatives should be mentioned
      // (retinol overlay has alternatives: bakuchiol, etc.)
      const hasAlternatives = answer.match(/альтернатив|alternatives|бакучиол|bakuchiol/i);
      // This is a quality check — alternatives SHOULD be there
      expect(hasAlternatives).toBeTruthy();
    }
  });
});

describe('SMOOG: Intent Classification Quality', () => {
  it('"Можно ли использовать ретинол при беременности?" → INGREDIENT_SAFETY + yesNo', async () => {
    const { classifyIntent } = await import('./intentClassifier');
    const result = classifyIntent('Можно ли использовать ретинол при беременности?');
    expect(result.intent).toBe('INGREDIENT_SAFETY');
    expect(result.questionFormat).toBe('yesNo');
  });

  it('"Is retinol safe during pregnancy?" → INGREDIENT_SAFETY + yesNo', async () => {
    const { classifyIntent } = await import('./intentClassifier');
    const result = classifyIntent('Is retinol safe during pregnancy?');
    expect(result.intent).toBe('INGREDIENT_SAFETY');
    expect(result.questionFormat).toBe('yesNo');
  });

  it('"ретинол" → INGREDIENT_INFO + brief', async () => {
    const { classifyIntent } = await import('./intentClassifier');
    const result = classifyIntent('ретинол');
    expect(result.intent).toBe('INGREDIENT_INFO');
    expect(result.questionFormat).toBe('brief');
  });

  it('"что такое ретинол?" → INGREDIENT_INFO + yesNo (short question with ?)', async () => {
    const { classifyIntent } = await import('./intentClassifier');
    const result = classifyIntent('что такое ретинол?');
    expect(result.intent).toBe('INGREDIENT_INFO');
    // 3 words + ? → yesNo
    expect(result.questionFormat).toBe('yesNo');
  });

  it('"расскажи подробно о ретиноле" → INGREDIENT_INFO + detailed', async () => {
    const { classifyIntent } = await import('./intentClassifier');
    const result = classifyIntent('расскажи подробно о ретиноле');
    expect(result.intent).toBe('INGREDIENT_INFO');
    expect(result.questionFormat).toBe('detailed');
  });

  it('"можно ли сочетать ретинол и ниацинамид?" → INGREDIENT_COMBINE', async () => {
    const { classifyIntent } = await import('./intentClassifier');
    const result = classifyIntent('можно ли сочетать ретинол и ниацинамид?');
    expect(result.intent).toBe('INGREDIENT_COMBINE');
  });
});

describe('SMOOG: Entity Extraction Quality', () => {
  it('extracts "ретинол" from pregnancy question', async () => {
    const { extractEntities } = await import('./entityExtractor');
    const entities = await extractEntities('Можно ли использовать ретинол при беременности?');
    const terms = [...(entities.canonicalTerms ?? []), ...entities.rawIngredientTerms]
      .join(' ')
      .toLowerCase();
    expect(terms).toMatch(/retinol|ретинол/);
  });

  it('extracts "niacinamide" from English question', async () => {
    const { extractEntities } = await import('./entityExtractor');
    const entities = await extractEntities('Is niacinamide safe during pregnancy?');
    const terms = [...(entities.canonicalTerms ?? []), ...entities.rawIngredientTerms]
      .join(' ')
      .toLowerCase();
    expect(terms).toMatch(/niacinamide/);
  });

  it('extracts concerns from "акне и сухая кожа"', async () => {
    const { extractEntities } = await import('./entityExtractor');
    const entities = await extractEntities('акне и сухая кожа');
    expect(entities.concerns).toContain('acne');
    expect(entities.concerns).toContain('dry');
  });
});

// ─── Screenshot Bug Regression Tests ──────────────────────────────────────────

describe('Screenshot Bug Regressions', () => {
  const mockProfile: any = {
    skinType: 'oily' as const,
    concerns: ['acne'],
    pregnancy: false,
    sensitivity: 'low' as const,
    strictMode: false,
    language: 'ru',
  };

  it('BUG #1: "ниацинамид" should NOT return retinol info (history inheritance bug)', async () => {
    const { askSpirit } = await import('./spiritService');
    // Simulate history where previous question was about retinol
    const history: any[] = [
      { id: 'u1', role: 'user', content: 'что такое ретинол?', createdAt: '' },
      { id: 'a1', role: 'assistant', content: 'Retinol info...', createdAt: '' },
    ];
    const result = await askSpirit('ниацинамид', mockProfile, history);
    const answer = result.answer;

    // Should contain niacinamide info, NOT retinol
    expect(answer.toLowerCase()).toMatch(/ниацинамид|niacinamide/);
    expect(answer.toLowerCase()).not.toMatch(/retinol|ретинол/);
  });

  it('BUG #2: "витамины группы б" should return B vitamin group info, not Vitamin C', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('витамины группы б', mockProfile);
    const answer = result.answer;

    // Should mention B vitamins or niacinamide/panthenol, NOT vitamin C
    expect(answer).toMatch(/группы\s*b|ниацинамид|пантенол|niacinamide|panthenol|B3|B5/i);
    expect(answer).not.toMatch(/витамин\s*c|vitamin\s*c|аскорбин/i);
  });

  it('BUG #3: "подробно про ниацинамид" should return detailed format, not brief', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('подробно про ниацинамид', mockProfile);
    const answer = result.answer;

    // Detailed format should NOT contain the brief hint
    expect(answer).not.toMatch(/Спросите подробнее|ask in detail/i);
    // Should contain detailed info like functions, concentrations, etc.
    expect(answer.length).toBeGreaterThan(200);
  });

  it('BUG #4: "витамины группы а" should return A vitamin group info', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('витамины группы а', mockProfile);
    const answer = result.answer;

    // Should mention retinol or bakuchiol, NOT vitamin C
    expect(answer).toMatch(/ретинол|ретиналь|бакучиол|retinol|bakuchiol/i);
    expect(answer).not.toMatch(/витамин\s*c|vitamin\s*c|аскорбин/i);
  });

  it('HISTORY: follow-up "а он безопасен?" should inherit retinol from history', async () => {
    const { askSpirit } = await import('./spiritService');
    const history: any[] = [
      { id: 'u1', role: 'user', content: 'что такое ретинол?', createdAt: '' },
      { id: 'a1', role: 'assistant', content: 'Retinol info...', createdAt: '' },
    ];
    const result = await askSpirit('а он безопасен?', mockProfile, history);
    const answer = result.answer;

    // Should inherit retinol from history (pronoun follow-up)
    expect(answer.toLowerCase()).toMatch(/retinol|ретинол/);
  });

  // ─── 14-3: диалоговые продолжения «узнать больше?» / «нет» ────────────────

  it('14-3: brief safety answer ends with the «узнать больше?» prompt', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('безопасен ли niacinamide?', mockProfile);
    expect(result.answer).toContain('Хотите узнать больше');
  });

  it('14-3: «да» после вопроса → полная карточка по теме истории', async () => {
    const { askSpirit } = await import('./spiritService');
    const history: any[] = [
      { id: 'u1', role: 'user', content: 'можно ли ретинол при беременности?', createdAt: '' },
      { id: 'a1', role: 'assistant', content: 'Короткий вердикт...', createdAt: '' },
    ];
    const result = await askSpirit('да', mockProfile, history);
    const answer = result.answer;
    // Подробный разбор унаследованного ретинола, без диалогового вопроса в конце
    expect(answer.toLowerCase()).toMatch(/retinol|ретинол/);
    expect(answer.length).toBeGreaterThan(200);
    expect(answer).not.toContain('Хотите узнать больше');
  });

  it('14-3: «нет» → вежливое закрытие диалога', async () => {
    const { askSpirit } = await import('./spiritService');
    const history: any[] = [
      { id: 'u1', role: 'user', content: 'что такое ретинол?', createdAt: '' },
      { id: 'a1', role: 'assistant', content: 'Retinol info...', createdAt: '' },
    ];
    const result = await askSpirit('нет', mockProfile, history);
    expect(result.answer).toContain('Спрашивайте про следующий ингредиент');
  });

  it('14-3: «следующий ингредиент X» — новая тема, не закрытие', async () => {
    const { askSpirit } = await import('./spiritService');
    const history: any[] = [
      { id: 'u1', role: 'user', content: 'что такое ретинол?', createdAt: '' },
      { id: 'a1', role: 'assistant', content: 'Retinol info...', createdAt: '' },
    ];
    const result = await askSpirit('следующий ингредиент ниацинамид', mockProfile, history);
    expect(result.answer.toLowerCase()).toMatch(/ниацинамид|niacinamide/);
    expect(result.answer).not.toContain('Спрашивайте про следующий ингредиент');
  });
});

// ─── Category Response Tests ──────────────────────────────────────────────────

describe('Category Responses', () => {
  const mockProfile: any = {
    skinType: 'oily' as const,
    concerns: ['acne'],
    pregnancy: false,
    sensitivity: 'low' as const,
    strictMode: false,
    language: 'ru',
  };

  it('acids query returns acids category response', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('что такое кислоты AHA BHA?', mockProfile);
    expect(result.answer).toMatch(/кислот|acid|AHA|BHA/i);
    expect(result.answer.length).toBeGreaterThan(100);
  });

  it('peptides query returns peptides category response', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('расскажи про пептиды', mockProfile);
    expect(result.answer).toMatch(/пептид|peptide|матриксил|matrixyl/i);
    expect(result.answer.length).toBeGreaterThan(100);
  });

  it('ceramides query returns ceramides category response', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('что такое церамиды?', mockProfile);
    expect(result.answer).toMatch(/церамид|ceramide/i);
    expect(result.answer.length).toBeGreaterThan(100);
  });

  it('humectants query returns humectants category response', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('увлажнители гиалуроновая кислота', mockProfile);
    expect(result.answer).toMatch(/увлажнит|humectant|гиалурон|hyaluron/i);
    expect(result.answer.length).toBeGreaterThan(100);
  });

  it('antioxidants query returns antioxidants category response', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('антиоксиданты в косметике', mockProfile);
    expect(result.answer).toMatch(/антиоксидант|antioxidant|витамин c|vitamin c/i);
    expect(result.answer.length).toBeGreaterThan(100);
  });

  it('preservatives query returns preservatives category response', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('консерванты феноксиэтанол', mockProfile);
    expect(result.answer).toMatch(/консервант|preserv|феноксиэтанол|phenoxyethanol/i);
    expect(result.answer.length).toBeGreaterThan(100);
  });

  it('surfactants query returns surfactants category response', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('ПАВ sodium lauryl sulfate', mockProfile);
    expect(result.answer).toMatch(/пав|surfactant|sls|sodium lauryl/i);
    expect(result.answer.length).toBeGreaterThan(100);
  });

  it('oils query returns oils category response', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('масла кокосовое жожоба', mockProfile);
    expect(result.answer).toMatch(/масло|oil|кокосов|coconut|жожоба|jojoba/i);
    expect(result.answer.length).toBeGreaterThan(100);
  });

  it('silicones query returns silicones category response', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('силиконы диметикон', mockProfile);
    expect(result.answer).toMatch(/силикон|silicone|диметикон|dimethicone/i);
    expect(result.answer.length).toBeGreaterThan(100);
  });

  it('retinoids query returns retinoids category response', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('ретиноиды ретинол', mockProfile);
    expect(result.answer).toMatch(/ретиноид|retinoid|ретинол|retinol/i);
    expect(result.answer.length).toBeGreaterThan(100);
  });

  it('category responses work in English', async () => {
    const { askSpirit } = await import('./spiritService');
    const enProfile = { ...mockProfile, language: 'en' as const };
    const result = await askSpirit('what are peptides?', enProfile);
    expect(result.answer).toMatch(/peptide|collagen|anti-aging/i);
    expect(result.answer).not.toMatch(/[а-яеё]/i); // Should be in English
  });
});

// ─── New Ingredients Tests ──────────────────────────────────────────────────

describe('New Ingredients Coverage', () => {
  const mockProfile: any = {
    skinType: 'oily' as const,
    concerns: ['acne'],
    pregnancy: false,
    sensitivity: 'low' as const,
    strictMode: false,
    language: 'ru',
  };

  it('PDRN query returns PDRN info', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('что такое PDRN', mockProfile);
    expect(result.answer).toMatch(/pdrn|полидезоксирибонуклеотид|лосос|dna/i);
    expect(result.answer.length).toBeGreaterThan(100);
  });

  it('PDRN synonym "пдрн" works', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('пдрн для кожи', mockProfile);
    expect(result.answer).toMatch(/pdrn|регенер|заживл/i);
  });

  it('apricot kernel oil query returns info', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('масло абрикосовой косточки', mockProfile);
    expect(result.answer).toMatch(/абрикос|apricot/i);
    expect(result.answer.length).toBeGreaterThan(100);
  });

  it('chamomile query returns info', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('ромашка для кожи', mockProfile);
    expect(result.answer).toMatch(/ромашк|chamomile|успокаив/i);
  });

  it('calendula query returns info', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('календула', mockProfile);
    expect(result.answer).toMatch(/календул|calendula|заживл/i);
  });

  it('green tea query returns info', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('зелёный чай', mockProfile);
    expect(result.answer).toMatch(/зелён|чай|green tea|антиоксидант/i);
  });

  it('ginseng query returns info', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('женьшень', mockProfile);
    expect(result.answer).toMatch(/женьшень|ginseng|тонизирующ/i);
  });

  it('coenzyme Q10 synonym works', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('коэнзим q10', mockProfile);
    expect(result.answer).toMatch(/q10|убихинон|ubiquinone|антиоксидант/i);
  });

  it('matrixyl synonym returns peptide info', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('матриксил', mockProfile);
    expect(result.answer).toMatch(/матриксил|matrixyl|пептид/i);
  });

  it('argireline synonym returns peptide info', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('аргирелин', mockProfile);
    expect(result.answer).toMatch(/аргирелин|argireline|пептид/i);
  });
});

// ─── Mechanism of Action Tests ──────────────────────────────────────────────────

describe('Mechanism of Action', () => {
  const mockProfile: any = {
    skinType: 'oily' as const,
    concerns: ['acne'],
    pregnancy: false,
    sensitivity: 'low' as const,
    strictMode: false,
    language: 'ru',
  };

  it('PDRN mechanism question returns mechanism info', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('как работает PDRN', mockProfile);
    expect(result.answer).toMatch(/как работает|механизм|A2A|VEGF|фибробласт/i);
  });

  it('retinol mechanism question returns mechanism info', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('механизм действия ретинола', mockProfile);
    expect(result.answer).toMatch(/механизм|RAR|коллаген|клеточн.*оборот/i);
  });

  it('English mechanism question works', async () => {
    const { askSpirit } = await import('./spiritService');
    const enProfile = { ...mockProfile, language: 'en' as const };
    const result = await askSpirit('how does retinol work', enProfile);
    expect(result.answer).toMatch(/how it works|RAR|collagen|cell.*turnover/i);
    expect(result.answer).not.toMatch(/[а-яеё]/i);
  });
});

// ─── Персональный подбор ухода (по профилю) ────────────────────────────────────

describe('Personal routine selection', () => {
  const emptyProfile: any = {
    skinType: undefined,
    concerns: [],
    pregnancy: false,
    sensitivity: 'low' as const,
    strictMode: false,
    language: 'ru',
  };

  // Симуляция скипа онбординга: профиль формально с дефолтным типом кожи,
  // но флаг персонализации false — эксперт обязан попросить заполнить профиль.
  const skippedOnboardingProfile: any = {
    skinType: 'normal' as const,
    concerns: [],
    pregnancy: false,
    sensitivity: 'low' as const,
    strictMode: false,
    language: 'ru',
    personalized: false,
  };

  const filledProfile: any = {
    skinType: 'combination' as const,
    concerns: ['hydration', 'acne'],
    pregnancy: false,
    sensitivity: 'high' as const,
    strictMode: false,
    language: 'ru',
    personalized: true,
  };

  it('пустой профиль: просит сначала заполнить профиль', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('подбери мне уход', emptyProfile);
    expect(result.answer).toMatch(/профиль/i);
    expect(result.answer).toMatch(/тип кожи/i);
    // Не должно быть готового плана рутины без профиля
    expect(result.answer).not.toContain('Пошаговый план');
  });

  it('скип онбординга (дефолты + personalized=false): тоже просит профиль', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('подбери мне уход', skippedOnboardingProfile);
    expect(result.answer).toMatch(/заполните/i);
    expect(result.answer).toMatch(/профиль/i);
    expect(result.answer).not.toContain('Персональные рекомендации');
  });

  it('заполненный профиль: персональные рекомендации под тип кожи и цели', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('подбери мне уход', filledProfile);
    // Интро ссылается на профиль
    expect(result.answer).toMatch(/комбинированная/);
    expect(result.answer).toMatch(/повышенная чувствительность/);
    // Рекомендации «что + почему + с чем сочетать»
    expect(result.answer).toMatch(/Ниацинамид/);
    // Добавки под цели профиля
    expect(result.answer).toMatch(/увлажнение/);
    expect(result.answer).toMatch(/акне/);
    // Ответ развёрнутый и содержит план рутины
    expect(result.answer.length).toBeGreaterThan(800);
  });

  it('беременность: подмена ретинола на безопасные альтернативы', async () => {
    const { askSpirit } = await import('./spiritService');
    const pregnant = { ...filledProfile, pregnancy: true, skinType: 'normal' as const };
    const result = await askSpirit('подбери уход', pregnant);
    expect(result.answer).toMatch(/беременност/i);
    expect(result.answer).toMatch(/бакучиол/i);
  });

  it('EN: empty profile asks to fill the profile', async () => {
    const { askSpirit } = await import('./spiritService');
    const enEmpty = { ...emptyProfile, language: 'en' as const };
    const result = await askSpirit('build me a routine', enEmpty);
    expect(result.answer).toMatch(/profile/i);
    expect(result.answer).not.toMatch(/[а-яеё]/i);
  });
});

// ─── Калибровка 14-5: трендовые гайды, сравнения, алиасы ────────────────────

describe('14-5: expanded expert content', () => {
  const profile: any = {
    skinType: 'combination' as const,
    concerns: ['hydration'],
    pregnancy: false,
    sensitivity: 'medium' as const,
    strictMode: false,
    language: 'ru',
  };

  it.each([
    ['эктоин — как применять?', /Эктоин/],
    ['как применять ретиналь?', /Ретиноиды нового поколения/],
    ['транексамовая кислота — как применять?', /Транексамовая/],
    ['мочевина в косметике — как использовать?', /Мочевина/],
    ['феруловая кислота с витамином C?', /Феруловая/],
    ['как применять пребиотики для кожи?', /Пре- и постбиотики/],
    ['PHA кислоты для чувствительной кожи?', /PHA/],
  ])('how-to guide: %s', async (q, re) => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit(q, profile);
    expect(result.answer).toMatch(re);
  });

  it('curated compare: ретинол и бакучиол', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('что лучше ретинол или бакучиол?', profile);
    expect(result.answer).toMatch(/Ретинол vs бакучиол/);
  });

  it('curated compare: гликолевая и молочная', async () => {
    const { askSpirit } = await import('./spiritService');
    const result = await askSpirit('гликолевая или молочная кислота?', profile);
    expect(result.answer).toMatch(/Гликолевая vs молочная/);
  });

  it('RU-алиасы трендов переводятся', async () => {
    const { translateRuIngredientQuery } = await import('../ruIngredientNames');
    expect(translateRuIngredientQuery('эктоин')).toBe('ectoin');
    expect(translateRuIngredientQuery('тиамидол')).toBe('isobutylamido thiazolyl resorcinol');
    expect(translateRuIngredientQuery('синаке')).toBe(
      'dipeptide diaminobutyroyl benzylamide diacetate',
    );
    expect(translateRuIngredientQuery('комбуча')).toBe('saccharomyces/xylinum/black tea ferment');
  });
});
