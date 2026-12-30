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
import { ALLERGY_GROUPS, type AllergyGroup } from '../data/allergyGroups';
import { canonicalIngredientName, isIngredientIndexReady } from './cosingResolver';
import {
  RU_TO_EN_INGREDIENT,
  translateExactRuIngredient,
  translateRuIngredientQuery,
} from './ruIngredientNames';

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
  /** Сделано из этого сырья: повод предупредить, а не запретить. */
  derived: (ingredient: string) => boolean;
  /** false — поняли не всё, и «в составе нет» утверждать нельзя. */
  recognized: boolean;
}

/** «Shea (Butyrospermum Parkii) Butter»: важно и то, что в скобках, и то, что вокруг. */
const forms = (name: string): string[] => [plain(name), plain(name.replace(/\([^)]*\)/g, ' '))];

/** Слова, которые сами по себе аллергена не называют. */
const FILLER =
  /^(?:масл\S*|экстракт\S*|вода|сок|порош\S*|сем\S*|лист\S*|цвет\S*|аллерг\S*|на|в|от|к|все|любы\S*|разны\S*|натуральн\S*|эфирн\S*|кислот\S*|косточ\S*|зародыш\S*|плод\S*|кор[аыне]\S*|стебл\S*|аптечн\S*|лекарствен\S*|китайск\S*|азиатск\S*|группа|oils?|extracts?|butter|water|juice|powder|seeds?|leaf|flower|acids?|allergy|allergic|to|all|any|of|the|mix|products?)$/;

/** Вещество по точному имени: как напечатано, из словаря или из справочника. */
function exactRule(text: string): AllergyRule | null {
  const colour = /^ci \d{5}$/.test(plain(text)) ? plain(text) : null;
  const latin =
    colour ??
    translateExactRuIngredient(text) ??
    (/[а-яё]/i.test(text) ? null : text.toLowerCase().trim()) ??
    (/ /.test(text.trim()) ? null : translateRuIngredientQuery(text));
  if (!latin) return null;
  const known = ALLERGEN_SYNONYMS[latin] ?? latin;
  const canonical = canonicalIngredientName(known);
  // Короткое незнакомое слово («tea», «mel») ловило бы чужие имена.
  const usable = canonical !== null || plain(known).length >= 5;
  return {
    // Бытовое имя («witch hazel») справочник тоже знает, но на этикетке стоит другое.
    // Понятым считаем только то, что входит в официальное название.
    recognized: canonical !== null && hasPhrase(canonical, known),
    matches: (name) =>
      usable &&
      (hasPhrase(name, known) ||
        hasPhrase(name, latin) ||
        (canonical !== null &&
          (hasPhrase(name, canonical) || canonicalIngredientName(name) === canonical))),
    derived: () => false,
  };
}

/** Один аллерген. Точное имя проверяется всегда, группа только добавляет к нему. */
function ruleFor(allergen: string): AllergyRule {
  const said = plain(allergen);
  const isAcid = /(?:^| )(?:кислот\S*|acids?)(?= |$)/.test(said);
  // Название могли переписать прямо с упаковки: «Cucumis Sativus Extract».
  const isPrinted = (group: AllergyGroup) =>
    group.printed instanceof RegExp && group.printed.test(said);
  let groups = ALLERGY_GROUPS.filter(
    (group) => (group.said.test(said) || isPrinted(group)) && (!isAcid || group.acid === true),
  );
  if (groups.some((group) => !group.yieldsToPlant && group.printed instanceof RegExp))
    groups = groups.filter((group) => !group.yieldsToPlant);

  const whole = exactRule(allergen);
  const parts: AllergyRule[] = whole && !groups.some((group) => group.wholeName) ? [whole] : [];
  let recognized = whole?.recognized === true;

  if (groups.length > 0) {
    parts.push({
      recognized: true,
      matches: (name) =>
        groups.some((group) => forms(name).some((form) => group.printed.test(form))),
      derived: (name) =>
        groups.some((group) => forms(name).some((form) => group.derived?.test(form) === true)),
    });
    // «Орехи клубника», «ланолин никель»: каждое слово должно быть чьим-то.
    const covered = new Set<string>();
    for (const group of groups) {
      if (isPrinted(group)) said.split(' ').forEach((token) => covered.add(token));
      const hit = group.said.exec(said);
      if (!hit) continue;
      const end = said.indexOf(' ', hit.index + hit[0].length);
      for (const token of said.slice(hit.index, end < 0 ? undefined : end).split(' '))
        covered.add(token);
    }
    // Вся запись целиком — известное вещество («сульфат цинка»): разбирать нечего.
    const rest = (recognized ? '' : said)
      .split(' ')
      .filter((token) => token.length > 1 && !covered.has(token) && !FILLER.test(token))
      .map((token) => (token === said ? null : ruleFor(token)));
    for (const rule of rest) if (rule) parts.push(rule);
    recognized = recognized || rest.every((rule) => rule?.recognized === true);
  }

  return {
    recognized,
    matches: (name) => parts.some((part) => part.matches(name)),
    derived: (name) => parts.some((part) => part.derived(name)),
  };
}

/**
 * «Орехи, мёд», «ланолин. никель», «отдушки и орехи» — разные аллергены.
 * Запятая в «1,2-гександиол» и дробь в «каприлик/каприк» — часть имени.
 */
export function splitAllergies(text: string): string[] {
  const whole = text.trim().replace(/\bC\.?\s*I\.?\s*(?=\d{5})/gi, 'CI ');
  if (translateExactRuIngredient(whole) || canonicalIngredientName(whole)) return [whole];
  return whole
    .replace(/(\d),\s?(?=\d)/g, '$1\uE000')
    .split(/[,;/+&\n]|\.\s| и | and /i)
    .map((part) => part.replace(/\uE000/g, ',').trim())
    .filter((part) => plain(part) !== '');
}

const rules = new Map<string, AllergyRule>();

/** Подбор спрашивает об одной аллергии тысячи карточек, поэтому ответы запоминаются. */
function allergyRule(allergy: string): AllergyRule {
  const key = `${isIngredientIndexReady()}:${allergy}`;
  const cached = rules.get(key);
  if (cached) return cached;
  const parts = splitAllergies(allergy).map(ruleFor);
  const memo = (ask: (name: string) => boolean) => {
    const answers = new Map<string, boolean>();
    return (name: string): boolean => {
      let answer = answers.get(name);
      if (answer === undefined) {
        answer = ask(name);
        answers.set(name, answer);
      }
      return answer;
    };
  };
  const rule: AllergyRule = {
    recognized: parts.length > 0 && parts.every((part) => part.recognized),
    matches: memo((name) => parts.some((part) => part.matches(name))),
    derived: memo((name) => parts.some((part) => part.derived(name))),
  };
  rules.set(key, rule);
  return rule;
}

const NO_ALLERGY =
  /^(?:(?:у меня )?(?:нет|нету|не было|без|никаких)(?: аллерг\S*)?|аллерг\S* (?:нет|нету|не было)|не знаю|отсутству\S*|no|none|nothing|n a|no allerg\S*|)$/;

/** «Нет», «—», «аллергии нет» в поле аллергий — это не аллерген. */
export const namedAllergies = (allergies: string[] | undefined): string[] =>
  (allergies ?? []).filter((name) => !NO_ALLERGY.test(plain(name)));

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

/** Ингредиенты из того же сырья, что и аллерген. */
export function findAllergyDerivatives(
  ingredients: string[],
  allergies: string[] | undefined,
): string[] {
  const list = (allergies ?? []).map(allergyRule);
  return ingredients.filter((name) =>
    list.some((rule) => rule.derived(name) && !rule.matches(name)),
  );
}

export const isRecognizedAllergy = (allergy: string): boolean => allergyRule(allergy).recognized;

/** Та же аллергия, названная иначе: «Отдушки» и «Fragrance». Сомневаемся — значит, разные. */
export function isSameAllergy(a: string, b: string): boolean {
  if (plain(a) === plain(b)) return true;
  if (splitAllergies(a).length > 1 || splitAllergies(b).length > 1) return false;
  const single = (name: string) => plain(name).split(' ').length === 1;
  const groupsOf = (name: string) => ALLERGY_GROUPS.filter(({ said }) => said.test(plain(name)));
  const [left, right] = [groupsOf(a), groupsOf(b)];
  if (left.length > 0 || right.length > 0)
    return (
      single(a) &&
      single(b) &&
      left.length === right.length &&
      left.every((group) => right.includes(group))
    );
  return normalizeAllergenName(a) === normalizeAllergenName(b);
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
