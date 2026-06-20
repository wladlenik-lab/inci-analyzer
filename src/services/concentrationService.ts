/**
 * Concentration Service — Phase 4.1
 * 
 * Логика оценки концентрации ингредиентов на основе их позиции в INCI-списке.
 * Правила (EU/FDA):
 * 1. Ингредиенты перечисляются в порядке убывания веса.
 * 2. Ингредиенты <1% могут перечисляться в любом порядке в конце списка.
 */

import { Ingredient } from "../types";
import { parseDeclaredConcentration } from "../utils/inciParser";

export interface EstimatedConcentration {
  ingredient: string;
  position: number;
  estimatedPct: number;
  confidence: 'high' | 'medium' | 'low';
  range: string;
}

/**
 * Оценка концентрации ингредиентов.
 * Приоритет: 1) явно заявленная концентрация из состава, 2) позиция в INCI-списке
 */
export function estimateConcentrationByPosition(
  ingredients: Ingredient[],
  totalCount: number
): EstimatedConcentration[] {
  return ingredients.map((ing) => {
    const pos = ing.position + 1; // 1-based position
    let estimatedPct = 0;
    let confidence: 'high' | 'medium' | 'low' = 'low';
    let range = '';

    // 1. Если есть явно заявленная концентрация — используем её (высокая точность)
    const declared = parseDeclaredConcentration(ing.concentration);
    if (declared !== null) {
      estimatedPct = declared;
      confidence = 'high';
      // Build range from value
      if (declared >= 50) range = '>50%';
      else if (declared >= 10) range = '10-30%';
      else if (declared >= 3) range = '3-10%';
      else if (declared >= 1) range = '1-5%';
      else range = '<1%';
      return {
        ingredient: ing.name,
        position: ing.position,
        estimatedPct,
        confidence,
        range,
      };
    }

    // 2. Fallback: эвристика по позиции в INCI-списке
    if (pos === 1) {
      estimatedPct = 80; // Основной ингредиент (обычно вода 80–95%)
      confidence = 'high';
      range = '>50%';
    } else if (pos === 2) {
      estimatedPct = 15;
      confidence = 'medium';
      range = '10-30%';
    } else if (pos <= 5) {
      estimatedPct = 5;
      confidence = 'medium';
      range = '3-10%';
    } else if (pos <= 10) {
      estimatedPct = 2;
      confidence = 'medium';
      range = '1-5%';
    } else if (pos > totalCount - 5 || pos > 15) {
      // Ингредиенты в самом конце списка почти всегда <1%
      estimatedPct = 0.5;
      confidence = 'high';
      range = '<1%';
    } else {
      estimatedPct = 1;
      confidence = 'low';
      range = '0.5-2%';
    }

    return {
      ingredient: ing.name,
      position: ing.position,
      estimatedPct,
      confidence,
      range,
    };
  });
}

/**
 * Проверка, достаточно ли концентрации актива для эффекта
 * 
 * @param estimatedPct Оцененный %
 * @param minEffectivePct Минимальный эффективный % из БД
 */
export function isConcentrationEffective(
  estimatedPct: number,
  minEffectivePct: number | null | undefined
): boolean | null {
  if (minEffectivePct === null || minEffectivePct === undefined) return null;
  return estimatedPct >= minEffectivePct;
}

/**
 * Получить текстовое описание вероятной концентрации
 */
export function getConcentrationLabel(pos: number, total: number): string {
  if (pos === 0) return 'Основа (>50%)';
  if (pos < 3) return 'Высокая (10-30%)';
  if (pos < 7) return 'Средняя (2-10%)';
  if (pos > total - 5) return 'Следовая (<1%)';
  return 'Низкая (1-2%)';
}
