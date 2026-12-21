import type { Ingredient } from '../../types';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { normalizeIngredientName, hasNormalizedFunction } from '../../data/ingestRegistry';

/** Short random ID for analyzer red-flag / recommendation records. */
export const genId = (): string => Math.random().toString(36).substring(2, 15);

/** Case-insensitive trimmed ingredient name helper. */
export function normalizeName(name: string): string {
  return name.toLowerCase().trim();
}

/** Find unique ingredient names matching any substring in `catalog`. */
export function findByCatalog(ingredients: Ingredient[], catalog: readonly string[]): string[] {
  const found: string[] = [];
  for (const ing of ingredients) {
    const name = normalizeName(ing.name);
    if (catalog.some((cat) => name.includes(cat))) found.push(ing.name);
  }
  return Array.from(new Set(found));
}

/** Find unique ingredient names matching `catalog` via INCI name, DB aliases, or hair functions. */
export function findByCatalogWithDb(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  catalog: readonly string[],
  checkHairFunctions = false,
): string[] {
  const found: string[] = [];
  for (const ing of ingredients) {
    const normalized = normalizeIngredientName(ing.name);
    const db = dbMap.get(normalized);
    const searchString = (ing.name + ' ' + (db?.aliases?.join(' ') || '')).toLowerCase();
    if (catalog.some((cat) => searchString.includes(cat))) {
      found.push(ing.name);
      continue;
    }
    if (
      checkHairFunctions &&
      catalog.some((cat) => hasNormalizedFunction(db?.hairFunctions, cat))
    ) {
      found.push(ing.name);
    }
  }
  return Array.from(new Set(found));
}
