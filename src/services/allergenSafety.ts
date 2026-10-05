/**
 * allergenSafety.ts — EU-список аромат-аллергенов в составе.
 *
 * COSING несёт по компоненту флаг `g` (`allergenFlag`): это вещества, которые
 * ЕС обязал декларировать в составе, потому что они самая частая причина
 * контактной реакции (Linalool, Limonene, Citronellol, Geraniol…).
 *
 * Раньше этот факт жил только в строке `warnings` legacy-ветки, которую не
 * читал ни один рендерящийся компонент, и в нарратив не попадал: итог —
 * карточка «формула чистая» на средстве с двумя аллергенами из списка. Теперь
 * детектор один, а дальше факт едет как структурированное поле результата.
 */
import type { IngredientDBEntry } from '../data/ingredientsDatabase';

export function collectAllergenNames(entries: (IngredientDBEntry | null | undefined)[]): string[] {
  const out: string[] = [];
  for (const entry of entries) {
    if (entry?.allergenFlag === true && !out.includes(entry.name)) out.push(entry.name);
  }
  return out;
}
