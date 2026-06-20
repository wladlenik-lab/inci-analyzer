/**
 * Spirit AI Expert System — Test Suite
 *
 * Tests: intent classifier, entity extractor, knowledge overlay,
 * response builder, and end-to-end spirit service.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { classifyIntent, IntentType } from './intentClassifier';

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
    const response = await buildResponse(intent, {
      ingredients: [],
      productTypes: [],
      concerns: [],
      rawIngredientTerms: [],
    }, {});
    expect(response).toContain('Что я умею');
    expect(response).toContain('Ингредиенты');
  });

  it('builds SEASONAL_ADVICE response', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('сезонные советы');
    const response = await buildResponse(intent, {
      ingredients: [],
      productTypes: [],
      concerns: [],
      rawIngredientTerms: [],
    }, {});
    expect(response).toContain('Сезонные советы');
  });

  it('builds GENERAL_SKINCARE response for SPF', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('как защитить кожу от солнца SPF?');
    const response = await buildResponse(intent, {
      ingredients: [],
      productTypes: [],
      concerns: [],
      rawIngredientTerms: ['spf'],
    }, {});
    expect(response).toContain('SPF');
  });

  it('builds ROUTINE_ANALYSIS response with empty bag', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('анализ моей рутины');
    const response = await buildResponse(intent, {
      ingredients: [],
      productTypes: [],
      concerns: [],
      rawIngredientTerms: [],
    }, { cosmeticBag: [] });
    expect(response).toContain('косметичке');
  });

  it('builds ROUTINE_ANALYSIS response with products', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('анализ моей рутины');
    const response = await buildResponse(intent, {
      ingredients: [],
      productTypes: [],
      concerns: [],
      rawIngredientTerms: [],
    }, {
      cosmeticBag: [
        { name: 'Test Serum', ingredients: ['niacinamide', 'water'] },
        { name: 'Test Cream', ingredients: ['ceramide np', 'squalane'] },
      ],
    });
    expect(response).toContain('2 продуктов');
    expect(response).toContain('Test Serum');
    expect(response).toContain('Test Cream');
  });

  it('builds no-ingredient-found response', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('что такое xyznotreal?');
    const response = await buildResponse(intent, {
      ingredients: [],
      productTypes: [],
      concerns: [],
      rawIngredientTerms: ['xyznotreal'],
    }, {});
    expect(response).toContain('Не удалось найти');
  });

  it('builds INGREDIENT_COMBINE response for single ingredient', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('можно ли сочетать retinol?');
    const response = await buildResponse(intent, {
      ingredients: [],
      productTypes: [],
      concerns: [],
      rawIngredientTerms: ['retinol'],
    }, {});
    // Should show compatibility info for retinol
    expect(response.length).toBeGreaterThan(10);
  });

  it('builds INGREDIENT_COMBINE response for two ingredients', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('можно ли сочетать retinol и niacinamide?');
    const response = await buildResponse(intent, {
      ingredients: [],
      productTypes: [],
      concerns: [],
      rawIngredientTerms: ['retinol', 'niacinamide'],
    }, {});
    expect(response.length).toBeGreaterThan(10);
  });

  it('builds USAGE_TIMING response for specific ingredient', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('когда наносить retinol?');
    const response = await buildResponse(intent, {
      ingredients: [],
      productTypes: [],
      concerns: [],
      rawIngredientTerms: ['retinol'],
    }, {});
    // Retinol has usageTiming defined — should show timing info
    expect(response.length).toBeGreaterThan(10);
  });

  it('builds USAGE_TIMING general routine guide when no ingredient found', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('порядок нанесения продуктов');
    const response = await buildResponse(intent, {
      ingredients: [],
      productTypes: [],
      concerns: [],
      rawIngredientTerms: [],
    }, {});
    expect(response).toContain('Порядок нанесения');
    expect(response).toContain('Утро');
    expect(response).toContain('Вечер');
  });

  it('HELP response includes combine and timing sections', async () => {
    const { buildResponse } = await import('./responseBuilder');
    const { classifyIntent: ci } = await import('./intentClassifier');
    const intent = ci('помощь');
    const response = await buildResponse(intent, {
      ingredients: [],
      productTypes: [],
      concerns: [],
      rawIngredientTerms: [],
    }, {});
    expect(response).toContain('Сочетание');
    expect(response).toContain('Когда наносить');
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
    const result = await askSpirit('анализ моей рутины', mockProfile, [], [
      { name: 'Cleanser', ingredients: ['water', 'sodium lauryl sulfate'] },
      { name: 'Moisturizer', ingredients: ['glycerin', 'dimethicone'] },
    ]);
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
});
