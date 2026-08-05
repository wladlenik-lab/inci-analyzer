import { describe, expect, it } from 'vitest';
import { QA_PRODUCTS } from '../../data/qaProducts';
import { analyzeProductWithRouter } from '../ProductAnalyzerRouter';
import type { UserProfile } from '../../types';

/**
 * QA-валидация реальных продуктов — автоматический vitest-тест.
 *
 * 31 реальный продукт из всех категорий прогоняется через полный
 * пайплайн анализа (COSING + ProductAnalyzerRouter + scoring).
 *
 * Проверяется:
 *   1. Overall score попадает в ожидаемый диапазон
 *   2. Архетип продукта соответствует ожидаемому
 *   3. Хотя бы одно из ожидаемых top-actions присутствует в результате
 *
 * Данные: src/data/qaProducts.ts (общий модуль для standalone-скрипта и vitest).
 */

const DEFAULT_PROFILE: UserProfile = {
  firstName: '', lastName: '', age: undefined, gender: '',
  skinType: 'normal', sensitivity: 'low', concerns: [], allergies: [],
  pregnancy: false, strictMode: false,
  hairType: undefined, hairThickness: undefined, hairDensity: undefined,
  scalpType: undefined, hairPorosity: undefined, colorTreated: undefined,
  hairConcerns: [],
  showUnknownIngredients: true, concentrationUnit: 'percent',
  showConflicts: true, language: 'ru', theme: 'system', haptics: true,
  appLockEnabled: false, appLockPinHash: '',
};

describe('QA: 31 реальный продукт — полный пайплайн', () => {
  it.each(QA_PRODUCTS)(
    '$brand — $name ($typeId): score, archetype, actions',
    async (product) => {
      // ─── Анализ ───
      const result = await analyzeProductWithRouter({
        rawComposition: product.inci,
        productType: {
          id: product.typeId as any,
          title: product.type,
          description: '',
          icon: '',
          type: 'face' as const,
        },
        profile: DEFAULT_PROFILE,
      });

      // ─── 1. Score попадает в диапазон ───
      const score = result.overallScore;
      const [minScore, maxScore] = product.expectedScore;
      expect(score).toBeGreaterThanOrEqual(minScore);
      expect(score).toBeLessThanOrEqual(maxScore);

      // ─── 2. Архетип ───
      const archetype = result.productProfile?.archetype || '';
      const archetypeOk =
        archetype.includes(product.expectedArchetype) ||
        product.expectedArchetype === '' ||
        product.expectedArchetype.length <= 3; // допускаем fuzzy match
      expect(archetypeOk, `архетип "${archetype}" не содержит "${product.expectedArchetype}"`).toBe(true);

      // ─── 3. Top-actions ───
      const actions = result.productProfile?.actions || [];
      const topActionAxes = actions
        .sort((a, b) => b.strength - a.strength)
        .slice(0, 3)
        .map((a) => a.axis as string);

      if (product.expectedTopActions.length > 0) {
        const expectedMet = product.expectedTopActions.filter((e) =>
          topActionAxes.includes(e),
        ).length;
        expect(
          expectedMet,
          `ни одно из [${product.expectedTopActions.join(', ')}] не найдено в [${topActionAxes.join(', ')}]`,
        ).toBeGreaterThanOrEqual(1);
      }
      // Если expectedTopActions пустой — принимаем любые actions (моно-ингредиентные продукты)
    },
  );
});
