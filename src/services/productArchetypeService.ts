/**
 * Product Archetype Service — Phase 4.3
 * 
 * Анализирует состав и тип продукта для определения его "архетипа" (назначения).
 * Примеры: "Увлажняющая сыворотка с антивозрастным эффектом", "Кислотный тонер".
 */

import { Ingredient } from "../types";
import { IngredientDBEntry } from "../data/ingredientsDatabase";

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
export function determineProductArchetype(
  productType: string,
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>
): ProductArchetype {
  const type = productType.toLowerCase();
  const goals: string[] = [];
  
  // Собираем функции всех ингредиентов
  const allFunctions = new Set<string>();
  ingredients.forEach(ing => {
    const db = dbMap.get(ing.name.toLowerCase());
    if (db?.functions) {
      db.functions.forEach(f => allFunctions.add(f));
    }
  });

  // Логика определения архетипа
  let mainName = '';
  let primaryGoal = '';

  if (type.includes('serum')) {
    if (allFunctions.has('anti_aging')) {
      mainName = 'Антивозрастная сыворотка';
      primaryGoal = 'Борьба с признаками старения';
    } else if (allFunctions.has('brightening')) {
      mainName = 'Осветляющая сыворотка';
      primaryGoal = 'Выравнивание тона кожи';
    } else if (allFunctions.has('hydration')) {
      mainName = 'Увлажняющая сыворотка';
      primaryGoal = 'Глубокое увлажнение';
    } else {
      mainName = 'Активная сыворотка';
      primaryGoal = 'Целенаправленный уход';
    }
  } else if (type.includes('toner')) {
    if (allFunctions.has('exfoliation')) {
      mainName = 'Отшелушивающий тонер';
      primaryGoal = 'Обновление кожи';
    } else if (allFunctions.has('soothing')) {
      mainName = 'Успокаивающий тонер';
      primaryGoal = 'Снятие раздражения';
    } else {
      mainName = 'Базовый тонер';
      primaryGoal = 'Подготовка кожи';
    }
  } else if (type.includes('cream') || type.includes('moisturizer')) {
    if (allFunctions.has('barrier_repair')) {
      mainName = 'Восстанавливающий крем';
      primaryGoal = 'Укрепление барьера';
    } else {
      mainName = 'Увлажняющий крем';
      primaryGoal = 'Питание и защита';
    }
  } else {
    mainName = `Средство: ${productType}`;
    primaryGoal = 'Уход за кожей';
  }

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
