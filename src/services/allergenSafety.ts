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
  /** Родственное вещество или то же сырьё: повод предупредить, а не запретить. */
  derived: (ingredient: string) => boolean;
  /** false — поняли не всё, и «в составе нет» утверждать нельзя. */
  recognized: boolean;
  /** Поняли хотя бы часть. */
  partly: boolean;
}

/** «Shea (Butyrospermum Parkii) Butter»: важно и то, что в скобках, и то, что вокруг. */
const forms = (name: string): string[] => [plain(name), plain(name.replace(/\([^)]*\)/g, ' '))];

/** Слова, которые сами по себе аллергена не называют. */
const FILLER =
  /^(?:масл\S*|экстракт\S*|вода|сок|порош\S*|сем\S*|лист\S*|цвет\S*|аллерг\S*|на|в|от|к|все|любы\S*|разны\S*|натуральн\S*|эфирн\S*|кислот\S*|косточ\S*|зародыш\S*|плод\S*|кор[аыне]\S*|стебл\S*|аптечн\S*|лекарствен\S*|китайск\S*|азиатск\S*|группа|oils?|extracts?|butter|water|juice|powder|seeds?|leaf|flower|acids?|allergy|allergic|to|all|any|of|the|mix|products?)$/;

interface ExactName {
  /** Как это стоит на этикетке, по словарю или по самой записи. */
  printed: string[];
  canonical: string | null;
  /**
   * Имя официальное. Бытовое («witch hazel») справочник тоже находит, но на упаковке
   * стоит другое, и «не нашли» тогда ничего не значит.
   */
  official: boolean;
}

function exactName(text: string): ExactName | null {
  const colour = /^ci \d{5}$/.test(plain(text)) ? plain(text) : null;
  const latin =
    colour ??
    translateExactRuIngredient(text) ??
    (/[а-яё]/i.test(text) ? null : text.toLowerCase().trim());
  if (!latin) return null;
  const known = ALLERGEN_SYNONYMS[latin] ?? latin;
  const canonical = canonicalIngredientName(known);
  const translated = /[а-яё]/i.test(text);
  if (!canonical && !translated) return null;
  return {
    printed: [...new Set([known, latin])],
    canonical,
    official: canonical !== null && hasPhrase(canonical, known),
  };
}

/** Эти имена стоят внутри чужих: cetyl alcohol — не спирт, diazolidinyl urea — не мочевина. */
const INSIDE_OTHERS = /^(?:alcohol|urea)$/;

const matchesExact = (name: string, exact: ExactName): boolean =>
  exact.printed.some((printed) =>
    INSIDE_OTHERS.test(printed) ? plain(name) === printed : hasPhrase(name, printed),
  ) ||
  (exact.canonical !== null &&
    ((!INSIDE_OTHERS.test(exact.canonical) && hasPhrase(name, exact.canonical)) ||
      canonicalIngredientName(name) === exact.canonical));

/** «Гераниола» → geraniol: словарная форма с другим окончанием. */
function baseForm(word: string): string | null {
  if (!/^[а-я]{5,}$/.test(word)) return null;
  for (let cut = 1; cut <= 2; cut++)
    for (const ending of ['', 'а', 'я', 'о', 'е', 'ь', 'й']) {
      const found = translateExactRuIngredient(word.slice(0, -cut) + ending);
      if (found) return found;
    }
  return null;
}

/** Сколько слов с начала фразы занимает название группы; 0 — это не она. */
function groupSpan(group: AllergyGroup, words: string[]): number {
  let span = 0;
  for (let count = 1; count <= Math.min(4, words.length); count++) {
    const hit = group.said.exec(plain(words.slice(0, count).join(' ')));
    if (!hit || hit.index !== 0) continue;
    const before = plain(words.slice(0, count - 1).join(' ')).length;
    if (count === 1 || hit[0].trimEnd().length > before) span = count;
  }
  return span;
}

/**
 * «Орехи.мёд», «ланолин(отдушка)» — два слова, «бета-глюкан» и «PEG-40» — одно.
 * Слитное остаётся целым, только если вместе с соседями это известное название.
 */
function wordsOf(allergen: string): string[] {
  const latin = /[а-яё]/i.test(allergen) ? null : exactName(allergen);
  const text = latin?.official ? allergen : allergen.replace(/[()[\]{}]/g, ' ');
  const raw = text.split(/\s+/).filter((word) => plain(word) !== '');
  const isName = (phrase: string): boolean => {
    const name = exactName(phrase);
    return name !== null && (name.official || /[а-яё]/i.test(phrase));
  };
  return raw.flatMap((word, at) => {
    const pieces = plain(word).split(' ');
    if (pieces.length === 1) return [word];
    for (let from = Math.max(0, at - 5); from <= at; from++)
      for (let to = at + 1; to <= Math.min(raw.length, from + 6); to++)
        if (isName(raw.slice(from, to).join(' '))) return [word];
    return pieces;
  });
}

/** Служебные слова из одной буквы; прочие одиночные буквы — недочитанное название. */
const LONE_LETTER = /^[вксиауо]$/;

/**
 * Запись читается слово за словом: самое длинное известное название, затем
 * следующее. Люди пишут «витамин с ниацинамид» и «орехи ланолин» без запятых, и
 * каждое слово обязано быть чьим-то, иначе запись понята не вся.
 */
function ruleFor(allergen: string): AllergyRule {
  const words = wordsOf(allergen);
  const exact: ExactName[] = [];
  const main = new Set<AllergyGroup>();
  const related = new Set<AllergyGroup>();
  const guesses: string[] = [];
  let understood = 0;
  let missed = 0;

  for (let at = 0; at < words.length; ) {
    let name: ExactName | null = null;
    let length = 0;
    for (let count = Math.min(6, words.length - at); count > 0 && !name; count--) {
      const phrase = words.slice(at, at + count).join(' ');
      if (count === 1 && words.length > 1 && FILLER.test(plain(phrase))) break;
      name = exactName(phrase);
      if (name) length = count;
    }
    const spans = ALLERGY_GROUPS.map((group) => ({
      group,
      span: groupSpan(group, words.slice(at)),
    })).filter(
      ({ group, span }) =>
        // «Яблочной кислоты» — это не яблоко.
        span > 0 && (group.acid || !/^(?:кислот|acids?$)/i.test(words[at + span] ?? '')),
    );
    const widest = Math.max(0, ...spans.map(({ span }) => span));

    if (name && length >= widest) {
      const phrase = plain(words.slice(at, at + length).join(' '));
      const latin = !/[а-я]/.test(phrase);
      exact.push(name);
      let covered = false;
      for (const group of ALLERGY_GROUPS) {
        const onLabel = group.printed instanceof RegExp && group.printed.test(phrase);
        // Имя с этикетки говорит само за себя: «benzyl benzoate» — не соль бензойной кислоты.
        const family = groupSpan(group, words.slice(at)) === length;
        const bySaid =
          group.said.test(phrase) &&
          (family || !(latin && name.official && group.printed instanceof RegExp));
        if (!onLabel && !bySaid) continue;
        if (/(?:^| )(?:кислот\S*|acids?)(?= |$)/.test(phrase) && !group.acid) continue;
        const precise = length > groupSpan(group, words.slice(at)) || (onLabel && !bySaid);
        if (group.family && precise) related.add(group);
        else {
          main.add(group);
          covered = true;
        }
      }
      if (name.official || covered) understood++;
      else missed++;
      at += length;
    } else if (widest > 0) {
      for (const { group } of spans) main.add(group);
      understood++;
      at += widest;
    } else {
      const word = words[at];
      const nominative = baseForm(plain(word));
      const inflected = nominative ?? translateRuIngredientQuery(plain(word));
      const guess = inflected ? exactName(inflected) : null;
      if (guess) {
        exact.push(guess);
        // По одной основе «диметиконола» похож на диметикон: ищем, но понятым не считаем.
        if (guess.official && nominative) understood++;
        else missed++;
      } else if (
        !FILLER.test(plain(word)) &&
        !LONE_LETTER.test(plain(word)) &&
        // «1) орехи» — номер строки, а не часть названия.
        !(at === 0 && /^\d$/.test(plain(word)))
      ) {
        missed++;
        // Незнакомое слово всё равно ищем как есть, но короткое ловило бы чужие имена.
        if (plain(word).length >= 5) guesses.push(word);
      }
      at++;
    }
  }

  // «Эфирное масло лаванды» — это лаванда, а не все эфирные масла.
  const plants = [...main].filter((group) => group.scented);
  const oneOil = /эфирно\S* масл|essential oil(?!s)/.test(plain(allergen));
  if (oneOil && plants.length === 1 && main.size === 2 && understood === 2)
    for (const group of main) if (group.yieldsToPlant) main.delete(group);

  const inGroups = (groups: Set<AllergyGroup>, name: string, pattern: 'printed' | 'derived') =>
    [...groups].some((group) => forms(name).some((form) => group[pattern]?.test(form) === true));
  return {
    recognized: understood > 0 && missed === 0,
    partly: understood > 0,
    matches: (name) =>
      exact.some((entry) => matchesExact(name, entry)) ||
      guesses.some((guess) => hasPhrase(name, guess)) ||
      (words.length > 1 && hasPhrase(name, allergen)) ||
      inGroups(main, name, 'printed'),
    derived: (name) => inGroups(main, name, 'derived') || inGroups(related, name, 'printed'),
  };
}

/** «Витамины А, Е и С» → «витамин А, витамин Е, витамин С»: одна буква ничего не называет. */
const nameEachVitamin = (text: string): string =>
  text.replace(
    /(витамин|vitamin)[а-яs]*[\s-]+((?:[a-hkpа-екнр]\d{0,2}(?![a-zа-яё0-9])(?:\s*[,+&/-]\s*|\s+(?:и|and)\s+|\s+|$))+)/gi,
    (_, head: string, letters: string) => {
      const tail = /(?:[,+&/-]|\s(?:и|and)|\s)\s*$/i.exec(letters)?.[0] ?? '';
      const names = letters.match(/[a-hkpа-екнр]\d{0,2}(?![a-zа-яё0-9])/gi) ?? [];
      return names.map((letter) => `${head} ${letter}`).join(', ') + tail;
    },
  );

/**
 * «Орехи, мёд», «ланолин. никель», «отдушки и орехи» — разные аллергены.
 * Запятая в «1,2-гександиол» и дробь в «каприлик/каприк» — часть имени.
 */
export function splitAllergies(text: string): string[] {
  const whole = nameEachVitamin(text.trim()).replace(/\bC\.?\s*I\.?\s*(?=\d{5})/gi, 'CI ');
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
    partly: parts.some((part) => part.partly),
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

  // Подбор отсеивает «неизвестно» целиком, поэтому здесь это только запись, в которой
  // не понято ни слова. Строже отвечает «Подходит мне?».
  const unrecognizedAllergy = allergies.find((allergy) => {
    const normalized = normalizeAllergenName(allergy);
    return !allergyRule(allergy).partly && (normalized.length < 3 || /[а-яё]/i.test(normalized));
  });
  if (unrecognizedAllergy) {
    return { status: 'unknown', reason: 'unrecognized-allergy', allergy: unrecognizedAllergy };
  }

  if (!compositionComplete) return { status: 'unknown', reason: 'incomplete-formula' };
  return { status: 'clear' };
}
