/**
 * Product Archetype Service — Phase 4.3
 *
 * Анализирует состав и тип продукта для определения его "архетипа" (назначения).
 * Примеры: "Увлажняющая сыворотка с антивозрастным эффектом", "Кислотный тонер".
 */

import { Ingredient } from '../types';
import { IngredientDBEntry } from '../data/ingredientsDatabase';
import { cleanIngredientName } from './productActions';

export interface ProductArchetype {
  id: string;
  name: string;
  description: string;
  primaryGoal: string;
  secondaryGoals: string[];
}

/**
 * Определение архетипа продукта
 */
function getIngredientWeight(position: number): number {
  if (position < 3) return 3;
  if (position < 6) return 2;
  if (position < 10) return 1;
  return 0.3;
}

import { normalizeCategory } from '../data/ingestRegistry';

export function determineProductArchetype(
  productType: string,
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  cleanFn: (name: string) => string = cleanIngredientName,
  displayLabel?: string,
): ProductArchetype {
  const type = normalizeCategory(productType);
  const label = displayLabel ?? productType;

  // Собираем функции всех ингредиентов с весом по позиции
  const functionScores: Record<string, number> = {};
  ingredients.forEach((ing) => {
    const db = dbMap.get(cleanFn(ing.name));
    if (!db?.functions) return;
    const weight = getIngredientWeight(ing.position);
    db.functions.forEach((f) => {
      functionScores[f] = (functionScores[f] || 0) + weight;
    });
  });

  // Логика определения архетипа — сортируем по суммарному весу
  let mainName = '';
  let primaryGoal = '';

  if (type.includes('serum')) {
    // Order matters as a deterministic tie-break (mirrors AXIS_PRIORITY in
    // productActions.ts): treatment goals rank above generic anti-aging so a
    // vitamin-C serum surfaces "Осветляющая", not "Антивозрастная".
    const serumGoals = [
      { key: 'anti_acne', name: 'Противовоспалительная сыворотка', goal: 'Борьба с воспалениями' },
      { key: 'brightening', name: 'Осветляющая сыворотка', goal: 'Выравнивание тона кожи' },
      { key: 'anti_aging', name: 'Антивозрастная сыворотка', goal: 'Борьба с признаками старения' },
      {
        key: 'barrier_repair',
        name: 'Восстанавливающая сыворотка',
        goal: 'Восстановление барьера',
      },
      { key: 'hydration', name: 'Увлажняющая сыворотка', goal: 'Глубокое увлажнение' },
    ];
    serumGoals.sort((a, b) => (functionScores[b.key] || 0) - (functionScores[a.key] || 0));
    const best = serumGoals[0];
    if ((functionScores[best.key] || 0) >= 3) {
      mainName = best.name;
      primaryGoal = best.goal;
    } else {
      mainName = 'Активная сыворотка';
      primaryGoal = 'Целенаправленный уход';
    }
  } else if (type.includes('toner')) {
    const tonerGoals = [
      { key: 'exfoliation', name: 'Отшелушивающий тонер', goal: 'Обновление кожи' },
      { key: 'soothing', name: 'Успокаивающий тонер', goal: 'Снятие раздражения' },
    ];
    tonerGoals.sort((a, b) => (functionScores[b.key] || 0) - (functionScores[a.key] || 0));
    const best = tonerGoals[0];
    if ((functionScores[best.key] || 0) >= 3) {
      mainName = best.name;
      primaryGoal = best.goal;
    } else {
      mainName = 'Базовый тонер';
      primaryGoal = 'Подготовка кожи';
    }
  } else if (type.includes('cream') || type.includes('moisturizer')) {
    const creamGoals = [
      { key: 'barrier_repair', name: 'Восстанавливающий крем', goal: 'Укрепление барьера' },
    ];
    creamGoals.sort((a, b) => (functionScores[b.key] || 0) - (functionScores[a.key] || 0));
    const best = creamGoals[0];
    if ((functionScores[best.key] || 0) >= 3) {
      mainName = best.name;
      primaryGoal = best.goal;
    } else {
      mainName = 'Увлажняющий крем';
      primaryGoal = 'Питание и защита';
    }
  } else {
    mainName = `Средство: ${label}`;
    primaryGoal = 'Уход за кожей';
  }

  /**
   * Подтипы не имеют права терять свою форму: крем для глаз — не «крем»
   * вообще, сыворотка для волос — не «активная сыворотка» для лица. Иначе
   * заголовок разбора говорит про другое средство, хотя анализ верный.
   */
  if (type === 'eye_cream' && !/для глаз/i.test(mainName)) {
    mainName = /крем/i.test(mainName)
      ? mainName.replace(/крем/i, 'крем для глаз')
      : `Крем для глаз: ${mainName}`;
    if (!primaryGoal) primaryGoal = 'Уход за контуром глаз';
  }
  if (type === 'hair_serum' && !/волос/i.test(mainName)) {
    mainName = /сыворотк/i.test(mainName)
      ? mainName.replace(/сыворотк/i, 'сыворотка для волос')
      : `Сыворотка для волос: ${mainName}`;
  }

  // Collect all unique functions across ingredients for secondary goal detection
  const allFunctions = new Set<string>();
  ingredients.forEach((ing) => {
    const db = dbMap.get(cleanFn(ing.name));
    if (db?.functions) db.functions.forEach((f) => allFunctions.add(f));
  });

  // Дополнительные цели
  const secondaryGoals: string[] = [];
  if (allFunctions.has('antioxidant')) secondaryGoals.push('Защита от свободных радикалов');
  if (allFunctions.has('sebum_control')) secondaryGoals.push('Регуляция жирности');
  if (allFunctions.has('acne_treatment')) secondaryGoals.push('Борьба с высыпаниями');

  return {
    id: 'archetype_' + Math.random().toString(36).substr(2, 9),
    name: mainName,
    description: `${mainName} с фокусом на ${primaryGoal.toLowerCase()}.`,
    primaryGoal,
    secondaryGoals: secondaryGoals.slice(0, 2),
  };
}
