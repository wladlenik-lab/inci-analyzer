/**
 * pregnancySafety.ts — shared pregnancy safety checks for all analyzers.
 *
 * WHY:
 * - раньше каждый анализатор сам решал, проверять ли беременность;
 * - в результате только ExfoliantAnalyzer и SPFAnalyzer что-то делали;
 * - SerumAnalyzer, CreamAnalyzer, RetinolAnalyzer и все hair-анализаторы
 *   молча пропускали беременность;
 * - это создавало риск: пользователь с pregnancy=true мог получить
 *   рекомендацию продукта с ретинолом.
 *
 * HOW:
 * - единая функция checkPregnancySafety() возвращает RedFlag[];
 * - каждый анализатор вызывает её в конце сбора red flags;
 * - использует isPregnancyUnsafeIngredient / isPregnancyCautionIngredient
 *   из retinoids.ts (pattern-based + DB fallback).
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { RedFlag } from '../../types/productAnalysis';
import {
  isPregnancyUnsafeIngredient,
  isPregnancyCautionIngredient,
} from '../retinoids';

export interface PregnancyCheckInput {
  ingredients: Ingredient[];
  profile: UserProfile;
  dbMap?: Map<string, IngredientDBEntry>;
}

/**
 * Check all ingredients for pregnancy safety.
 * Returns RedFlag[] — empty array if profile.pregnancy is false or no issues found.
 */
export function checkPregnancySafety(input: PregnancyCheckInput): RedFlag[] {
  const { ingredients, profile, dbMap } = input;
  const flags: RedFlag[] = [];

  if (!profile.pregnancy) return flags;

  const unsafe = ingredients.filter((ing) => {
    const db = dbMap?.get(ing.name.toLowerCase());
    return isPregnancyUnsafeIngredient(ing.name, db);
  });

  if (unsafe.length > 0) {
    flags.push({
      id: 'pregnancy_unsafe_ingredients',
      severity: 'critical',
      message: `Небезопасно при беременности: ${unsafe.map((i) => i.name).join(', ')}`,
      recommendation:
        'Избегайте ретиноидов и гидрохинона во время беременности. Проконсультируйтесь с врачом.',
    });
  }

  const caution = ingredients.filter((ing) => {
    const db = dbMap?.get(ing.name.toLowerCase());
    return isPregnancyCautionIngredient(ing.name, db);
  });

  if (caution.length > 0) {
    flags.push({
      id: 'pregnancy_caution_ingredients',
      severity: 'warning',
      message: `Требует осторожности при беременности: ${caution.map((i) => i.name).join(', ')}`,
      recommendation:
        'Салициловая кислота и бензоилпероксид в низких концентрациях обычно допустимы, но проконсультируйтесь с врачом.',
    });
  }

  return flags;
}
