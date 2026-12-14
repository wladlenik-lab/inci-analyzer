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
import { RU_TO_EN_INGREDIENT } from './ruIngredientNames';

export function collectAllergenNames(entries: (IngredientDBEntry | null | undefined)[]): string[] {
  const out: string[] = [];
  for (const entry of entries) {
    if (entry?.allergenFlag === true && !out.includes(entry.name)) out.push(entry.name);
  }
  return out;
}

const ALLERGEN_SYNONYMS: Record<string, string> = {
  fragrance: 'parfum',
  perfume: 'parfum',
  отдушки: 'parfum',
  'vitamin e': 'tocopherol',
  'vitamin c': 'ascorbic acid',
  'tea tree oil': 'melaleuca alternifolia',
  'green tea extract': 'camellia sinensis',
  'aloe vera': 'aloe',
};

export function normalizeAllergenName(value: string): string {
  const base = value
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-zа-яё0-9]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const translated = RU_TO_EN_INGREDIENT[base] ?? base;
  return ALLERGEN_SYNONYMS[translated] ?? ALLERGEN_SYNONYMS[base] ?? translated;
}

export interface AllergyMatch {
  ingredient: string;
  allergy: string;
}

export type AllergySafety =
  | { status: 'clear' }
  | { status: 'match'; match: AllergyMatch }
  | {
      status: 'unknown';
      reason: 'incomplete-formula' | 'unrecognized-allergy';
      allergy?: string;
    };

export function findAllergyMatch(
  ingredients: string[],
  allergies: string[] | undefined,
): AllergyMatch | undefined {
  if (!allergies?.length) return undefined;
  const normalizedIngredients = ingredients.map((name) => ({
    name,
    normalized: normalizeAllergenName(name),
  }));
  for (const allergy of allergies) {
    const normalizedAllergy = normalizeAllergenName(allergy);
    if (normalizedAllergy.length < 3) continue;
    const hit = normalizedIngredients.find(
      ({ normalized }) =>
        normalized.length >= 3 &&
        (normalized === normalizedAllergy ||
          normalized.includes(normalizedAllergy) ||
          normalizedAllergy.includes(normalized)),
    );
    if (hit) return { ingredient: hit.name, allergy };
  }
  return undefined;
}

/** A common safety decision for Match and routine scheduling. */
export function evaluateAllergySafety(
  ingredients: string[],
  allergies: string[] | undefined,
  compositionComplete = true,
): AllergySafety {
  if (!allergies?.length) return { status: 'clear' };

  const match = findAllergyMatch(ingredients, allergies);
  if (match) return { status: 'match', match };

  const unrecognizedAllergy = allergies.find((allergy) => {
    const normalized = normalizeAllergenName(allergy);
    return normalized.length < 3 || /[а-яё]/i.test(normalized);
  });
  if (unrecognizedAllergy) {
    return { status: 'unknown', reason: 'unrecognized-allergy', allergy: unrecognizedAllergy };
  }

  if (!compositionComplete) return { status: 'unknown', reason: 'incomplete-formula' };
  return { status: 'clear' };
}
