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
import { ALLERGY_GROUPS } from '../data/allergyGroups';
import { canonicalIngredientName, isIngredientIndexReady } from './cosingResolver';
import { RU_TO_EN_INGREDIENT, translateRuIngredientQuery } from './ruIngredientNames';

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

/** Строчные буквы, без «ё» и знаков; «C.I. 77491» → «ci 77491». */
const plain = (value: string): string =>
  value
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\bc\.?\s*i\.?\s*(?=\d{5})/g, 'ci ')
    .replace(/[^a-zа-я0-9]+/g, ' ')
    .trim();

const singular = (token: string): string =>
  token.length > 3 && token.endsWith('s') ? token.slice(0, -1) : token;

/** Слова аллергена стоят в имени подряд и целиком: «mel» в «melaleuca» — не мёд. */
function hasPhrase(name: string, phrase: string): boolean {
  const haystack = plain(name).split(' ').map(singular);
  const needle = plain(phrase).split(' ').map(singular);
  if (needle.length === 0 || needle[0] === '') return false;
  return haystack.some((_, start) =>
    needle.every((token, offset) => haystack[start + offset] === token),
  );
}

interface AllergyRule {
  matches: (ingredient: string) => boolean;
  /** false — такого аллергена мы не знаем, и «в составе нет» утверждать нельзя. */
  recognized: boolean;
}

/** Один аллерген: группа из справочника либо точное имя вещества. */
function ruleFor(allergen: string): AllergyRule {
  const said = plain(allergen);
  const found = ALLERGY_GROUPS.filter((group) => group.said.test(said));
  const exact = found.filter((group) => !group.broad);
  const groups = exact.length > 0 ? exact : found;
  if (groups.length > 0)
    return {
      recognized: true,
      // «Shea (Butyrospermum Parkii) Butter»: важно и то, что в скобках, и то, что вокруг.
      matches: (name) => {
        const forms = [plain(name), plain(name.replace(/\([^)]*\)/g, ' '))];
        return groups.some((group) => forms.some((form) => group.printed.test(form)));
      },
    };

  const translated = /^ci \d{5}$/.test(said) ? said : normalizeAllergenName(allergen);
  const inflected = said.includes(' ') ? null : translateRuIngredientQuery(said);
  const known = /[а-я]/.test(translated) && inflected ? inflected : translated;
  const canonical = canonicalIngredientName(known);
  const readable = known.length >= 3 && !/[а-я]/i.test(known);
  // Короткое незнакомое слово («tea», «mel») ловило бы чужие имена.
  const usable = readable && (canonical !== null || known.length >= 5);
  return {
    recognized: readable && (canonical !== null || !isIngredientIndexReady()),
    matches: (name) =>
      usable &&
      (hasPhrase(name, known) ||
        (canonical !== null &&
          (hasPhrase(name, canonical) || canonicalIngredientName(name) === canonical))),
  };
}

const rules = new Map<string, AllergyRule>();

/**
 * Правило для записи из профиля. В одну строку пишут и несколько аллергенов
 * («орехи, мёд»): совпасть может любой, а «узнано» — только если узнаны все.
 * Подбор спрашивает об этом тысячи карточек, поэтому ответы запоминаются.
 */
function allergyRule(allergy: string): AllergyRule {
  const key = `${isIngredientIndexReady()}:${allergy}`;
  const cached = rules.get(key);
  if (cached) return cached;
  const parts = allergy
    .split(/[,;/+&\n]| и | and /i)
    .map((part) => part.trim())
    .filter(Boolean)
    .map(ruleFor);
  const answers = new Map<string, boolean>();
  const rule: AllergyRule = {
    recognized: parts.length > 0 && parts.every((part) => part.recognized),
    matches: (name) => {
      let answer = answers.get(name);
      if (answer === undefined) {
        answer = parts.some((part) => part.matches(name));
        answers.set(name, answer);
      }
      return answer;
    },
  };
  rules.set(key, rule);
  return rule;
}

/** «Нет», «—», «не знаю» в поле аллергий — это не аллерген. */
export const namedAllergies = (allergies: string[] | undefined): string[] =>
  (allergies ?? []).filter(
    (name) => !/^(?:нет|нету|нет аллергии|не знаю|отсутству\S*|no|none|n a|)$/.test(plain(name)),
  );

/** Все пары «аллергия из профиля – ингредиент этикетки». */
export function findAllergyMatches(
  ingredients: string[],
  allergies: string[] | undefined,
): AllergyMatch[] {
  return (allergies ?? []).flatMap((allergy) => {
    const rule = allergyRule(allergy);
    return ingredients
      .filter((ingredient) => rule.matches(ingredient))
      .map((ingredient) => ({ ingredient, allergy }));
  });
}

export const isRecognizedAllergy = (allergy: string): boolean => allergyRule(allergy).recognized;

/** Та же аллергия, названная иначе: «Отдушки» и «Fragrance». */
export function isSameAllergy(a: string, b: string): boolean {
  const groupOf = (name: string) => ALLERGY_GROUPS.find(({ said }) => said.test(plain(name)));
  const group = groupOf(a);
  return group ? group === groupOf(b) : normalizeAllergenName(a) === normalizeAllergenName(b);
}

export function findAllergyMatch(
  ingredients: string[],
  allergies: string[] | undefined,
): AllergyMatch | undefined {
  return findAllergyMatches(ingredients, allergies)[0];
}

/** A common safety decision for Match and routine scheduling. */
export function evaluateAllergySafety(
  ingredients: string[],
  allergies: string[] | undefined,
  compositionComplete = true,
): AllergySafety {
  allergies = namedAllergies(allergies);
  if (allergies.length === 0) return { status: 'clear' };

  const match = findAllergyMatch(ingredients, allergies);
  if (match) return { status: 'match', match };

  // Подбор отсеивает «неизвестно» целиком, поэтому здесь причина — только имя,
  // которое совсем не прочитать. Строже отвечает «Подходит мне?».
  const unrecognizedAllergy = allergies.find((allergy) => {
    const normalized = normalizeAllergenName(allergy);
    return !isRecognizedAllergy(allergy) && (normalized.length < 3 || /[а-яё]/i.test(normalized));
  });
  if (unrecognizedAllergy) {
    return { status: 'unknown', reason: 'unrecognized-allergy', allergy: unrecognizedAllergy };
  }

  if (!compositionComplete) return { status: 'unknown', reason: 'incomplete-formula' };
  return { status: 'clear' };
}
