import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import {
  isPregnancyCautionIngredient,
  isPregnancySafeOverride,
  isPregnancyUnsafeIngredient,
} from './retinoids';

export type PregnancySafetyStatus = 'safe' | 'unsafe' | 'unknown';

export function classifyIngredientPregnancySafety(
  ingredientName: string,
  dbEntry?: IngredientDBEntry | null,
): PregnancySafetyStatus {
  if (isPregnancySafeOverride(ingredientName)) {
    return 'safe';
  }

  if (isPregnancyUnsafeIngredient(ingredientName, dbEntry ?? undefined)) {
    return 'unsafe';
  }

  if (isPregnancyCautionIngredient(ingredientName, dbEntry ?? undefined)) {
    return 'unknown';
  }

  const dbValue = dbEntry?.pregnancySafe;
  // Волна 0: class_inferred `true` (наследие regex-семейств — пептиды/ферменты) НЕ
  // является авторитетным «safe»: такой ингредиент даёт 'unknown', чтобы продукт из
  // одних пептидов не получал ложный статус «беременность-безопасен». В продакшене
  // pregnancySafe:true бывает только у expert (прямой overlay) или class_inferred
  // (семейство), поэтому гейт по class_inferred точен и обратно-совместим.
  if (dbValue === true) return dbEntry?.evidenceTier === 'class_inferred' ? 'unknown' : 'safe';
  if (dbValue === false) return 'unsafe';
  return 'unknown';
}

/** 4 состояния беременности для UI (safe/unsafe/caution/unknown). */
export type PregnancyUiState = 'safe' | 'unsafe' | 'caution' | 'unknown';

/**
 * ЕДИНЫЙ источник правды для беременности-метки в UI — чтобы карточка
 * ингредиента и попап в результатах анализа не разъезжались (этот баг
 * чинили дважды). Паттерны retinoids первичны; class_inferred `true` не даёт 'safe'.
 */
export function resolvePregnancyUiState(
  ingredientName: string,
  dbEntry?: IngredientDBEntry | null,
): PregnancyUiState {
  if (isPregnancySafeOverride(ingredientName)) return 'safe';
  if (isPregnancyUnsafeIngredient(ingredientName, dbEntry ?? undefined)) return 'unsafe';
  if (isPregnancyCautionIngredient(ingredientName, dbEntry ?? undefined)) return 'caution';
  if (dbEntry?.pregnancySafe === true) {
    return dbEntry.evidenceTier === 'class_inferred' ? 'unknown' : 'safe';
  }
  if (dbEntry?.pregnancySafe === false) return 'unsafe';
  return 'unknown';
}

/**
 * Граница «следового хвоста» INCI-листа: компоненты с позиции ≥ 10
 * (1-based) присутствуют в малых концентрациях, поэтому отсутствие данных
 * по ним не должно ронять статус всего продукта в «нет данных».
 */
export const TRACE_TAIL_POSITION = 10;

export function classifyProductPregnancySafety(
  ingredients: Array<{ name: string }>,
  dbMap: Map<string, IngredientDBEntry>,
  cleanNameFn: (name: string) => string,
): { status: PregnancySafetyStatus; unsafe: string[]; unknown: string[]; caution: string[] } {
  const unsafe: string[] = [];
  const unknown: string[] = [];
  const caution: string[] = [];
  let knownCount = 0;
  let significantUnknownCount = 0;

  ingredients.forEach((ing, index) => {
    const position = index + 1; // порядок массива = позиции в INCI-листе
    const dbEntry = dbMap.get(cleanNameFn(ing.name));
    const s = classifyIngredientPregnancySafety(ing.name, dbEntry ?? null);
    if (s === 'unsafe') unsafe.push(ing.name);
    else if (s === 'unknown') {
      unknown.push(ing.name);
      // Известное «осторожно» (UV-фильтры, ароматические аллергены) — это не
      // «нет данных»: UI обязан сказать «осторожно», а не «неизвестно».
      if (isPregnancyCautionIngredient(ing.name, dbEntry ?? undefined)) caution.push(ing.name);
      if (position < TRACE_TAIL_POSITION) significantUnknownCount += 1;
    } else knownCount += 1;
  });

  if (unsafe.length > 0) return { status: 'unsafe', unsafe, unknown, caution };
  // Явные клинические caution-ингредиенты (салицилаты, парабены, УФ-фильтры и т.д.)
  // требуют осторожности при беременности независимо от позиции в INCI-списке,
  // тогда как *нераспознанные* компоненты в следовом хвосте (position >= 10) не роняют статус.
  if (significantUnknownCount > 0 || caution.length > 0 || knownCount === 0) {
    return { status: 'unknown', unsafe, unknown, caution };
  }
  return { status: 'safe', unsafe, unknown, caution };
}
