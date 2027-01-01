/**
 * parseMatchQuery.ts — разбор свободной строки «мне нужна умывалка от корейского
 * бренда Mamonde» в набор фильтров каталога.
 *
 * Детерминированный, без LLM и без сети (см. note в types.ts про весь Match):
 * список шаблонов живёт в lexicon.ts, здесь только порядок их применения.
 * Порядок важен: бренд вычитывается первым, иначе «Bobbi Brown … крем» потерял бы
 * бренд, а «сыворотка» внутри названия бренда съел бы категорию.
 *
 * Ключевое решение по честности: ни одно слово не исчезает молча. Всё, что не
 * стало фильтром, либо признаётся шумом (FILLER_WORDS), либо уходит в textTerms и
 * участвует в поиске как текст. searchProducts отдельно говорит, какие textTerms
 * не помогли найти ни одного товара.
 */
import type { BudgetTier, HairSubCategory, MatchCategoryId } from '../productsCompile';
import { deriveEyeUse, priceClassFromBudget } from '../productsCompile';
import type { ExfoliantKind } from '../shelves';
import type { MatchProduct } from '../types';
import type { SkinComfort, MatchGoalId } from '../faceTypes';
import { RU_TO_EN_INGREDIENT, translateRuIngredientQuery } from '../../ruIngredientNames';
import { normalizeBrandKey } from './brandOrigin';
import { brandEditAllowance, latinToCyrillic, levenshtein, ruToLatin } from './transliterate';
import {
  BRAND_QUERY_ALIASES,
  BUDGET_PATTERNS,
  CATEGORY_PHRASES,
  CATEGORY_STEMS,
  COMFORT_STEMS,
  DESCRIPTIVE_CATEGORY_STEMS,
  DOMAIN_TOKEN_STEMS,
  EYE_QUERY_STEMS,
  FILLER_WORDS,
  GOAL_PHRASES,
  GOAL_STEMS,
  HAIR_SUB_CONTEXT_STEMS,
  HAIR_CONTEXT_PATTERNS,
  HAIR_GOAL_PHRASES,
  HAIR_GOAL_STEMS,
  HAIR_SUB_PHRASES,
  HAIR_SUB_STEMS,
  MAKEUP_REMOVER_STEMS,
  NEGATION_PRE_EN,
  NEGATION_POST_EN,
  NEGATION_STEMS,
  ORIGIN_EXACT,
  ORIGIN_STEMS,
  PREGNANCY_STEMS,
  REACTIVE_STEMS,
  TEXT_SYNONYMS,
  TIER_HINT_STEMS,
  TRAIT_STEMS,
} from './lexicon';

/** Каким отшелушиванием назвали: «скраб» и «кислоты» — разные просьбы. */
const EXFOLIANT_WORDS: [RegExp, ExfoliantKind][] = [
  [/скраб|scrub/, 'scrub'],
  [/кислот|acid|\b[abp]ha\b/, 'acid'],
  [/энзим|enzym|скатк/, 'enzyme'],
];

/**
 * Фильтр, включённый явным действием пользователя (нажатая пилюля уточнения,
 * названная в шаге рутины марка), а не прочитанный между делом. Такие фильтры:
 * (1) строги — цель обязана подтверждаться составом, (2) не снимаются лестницей
 * ослабления молча.
 *
 * `brand` и `hairSub` сюда попали не «на всякий случай»: шаг рутины
 * переопределяется строкой человека (routineProducts.rebuildStep), и без явной
 * метки лестница доходила до снятия марки — «от Косрикс» на полке без COSRX
 * приносила чужие средства, а честный ответ «такой марки на этом шаге нет»
 * становился недостижимым.
 */
export type ExplicitFacet =
  | 'category'
  | 'goals'
  | 'origin'
  | 'traits'
  | 'ingredients'
  | 'priceClass'
  | 'eyeOnly'
  | 'brand'
  | 'hairSub'
  | 'exfoliant';

export interface MatchQueryFacets {
  raw: string;
  lang: 'ru' | 'en';
  category?: MatchCategoryId;
  hairSub?: HairSubCategory;
  /** Подраздел «Скрабов и кислот» (см. shelves.ts). */
  exfoliant?: ExfoliantKind;
  /** «для снятия макияжа» — признак в названии/составе, а не категория каталога. */
  makeupRemover: boolean;
  /**
   * «для кожи вокруг глаз» — требование к зоне, а не категория: глазные средства
   * лежат в cream/gel/pads. Ставится тем же тестом, что вешает на карточку флаг
   * `eye` (deriveEyeUse), поэтому запрос и каталог понимают фразу одинаково.
   */
  eyeOnly: boolean;
  /** Цели из строки только ранжируют; нажатая цель становится фильтром (см. explicit). */
  goals: MatchGoalId[];
  /** Бренд, найденный в каталоге (отображаемое имя). */
  brand?: string;
  /** Нормализованная слитная форма бренда — по ней фильтруем товары. */
  brandCompact?: string;
  /** Как бренд был написан, если в каталоге его нет. */
  brandGuess?: string;
  /**
   * Бренд найден не точным написанием, а транслитерацией или нечётким
   * сравнением («косрикс» → COSRX). Отфильтровать мы его вправе, а вот молчать
   * о том, что прочли чужое написание, — нет: UI обязан показать обе строки.
   */
  brandSuggested?: string;
  /** Ближайшие написания брендов каталога, когда точного нет (до 3, по близости). */
  brandSuggestions?: string[];
  /** Ключ страны/региона: 'korean', 'european', 'asian'… */
  origin?: string;
  /**
   * Класс цены «не дороже выбранного» (0 доступнее … 3 люкс). Рублёвый фильтр
   * ушёл вместе с ценами: наблюдённая цена есть у 14 карточек из 1427, и
   * молча резать выдачу по ним значило бы прятать 1400 подходящих средств.
   */
  priceClass?: BudgetTier;
  /** Сколько рублей человек назвал сам — нужно только честной подписью чипа. */
  statedBudget?: number;
  tierHint?: 'low' | 'high';
  traits: string[];
  comfort?: SkinComfort;
  reactive?: 'yes' | 'no';
  /** Канонические INCI-имена из запроса («ниацинамид» → niacinamide). */
  ingredients: string[];
  /** «безопасно при беременности» — усиливает жёсткий фильтр. */
  pregnancySafe: boolean;
  /** Включено нажатием пилюли, а не прочитано из строки (см. ExplicitFacet). */
  explicit: ExplicitFacet[];
  /** Остаток, который мы всё-таки ищем в тексте карточек. */
  textTerms: string[];
}

/** Индекс названий брендов каталога (пересобирается только при новом списке). */
interface BrandIndex {
  source: MatchProduct[];
  entries: Array<{ display: string; compact: string }>;
  /**
   * Тот же список в кириллической записи. Строится один раз: транслитерация
   * длинного списка брендов на каждый запрос стоила бы заметных миллисекунд,
   * а результат от запроса не зависит.
   */
  cyrillic: Array<{ display: string; compact: string; cyr: string }>;
}
let brandIndex: BrandIndex | null = null;

export function _resetBrandIndexForTests(): void {
  brandIndex = null;
}

function buildBrandIndex(products: MatchProduct[]): BrandIndex {
  const seen = new Set<string>();
  const entries0: Array<{ display: string; compact: string }> = [];
  for (const p of products) {
    const display = (p.b ?? '').trim();
    if (!display) continue;
    const compact = normalizeBrandKey(display).replace(/ /g, '');
    // «AA», «DM», «Q+A»: короткие имена в свободной строке — источник шума.
    if (compact.length < 4 || seen.has(compact)) continue;
    seen.add(compact);
    entries0.push({ display, compact });
  }
  // Длинные имена раньше: «L'Oréal Paris» важнее «L'Oréal».
  const entries = entries0.sort((a, b) => b.compact.length - a.compact.length);
  return {
    source: products,
    entries,
    cyrillic: entries.map((e) => ({
      ...e,
      cyr: latinToCyrillic(e.display).replace(/[^а-яa-z0-9]/g, ''),
    })),
  };
}

/** Нормализация строки запроса: тот же фолдинг, что у имён брендов. */
export function normalizeQuery(raw: string): string {
  return normalizeBrandKey(raw);
}

function detectLang(text: string): 'ru' | 'en' {
  let cyr = 0;
  let lat = 0;
  for (const ch of text) {
    if (/[а-я]/.test(ch)) cyr++;
    else if (/[a-z]/.test(ch)) lat++;
  }
  return cyr >= lat && cyr > 0 ? 'ru' : 'en';
}

/**
 * Шум проверяется уже нормализованным: словарь может содержать «ё» и дефисы,
 * а токен запроса — нет (после ё→е и замены пунктуации на пробел).
 */
const FILLER = new Set([...FILLER_WORDS].map(normalizeQuery).filter(Boolean));

/** Основа совпадает с токеном: короткая — целиком, длинная — как начало слова. */
export function stemMatches(token: string, stem: string): boolean {
  if (token === stem) return true;
  // 4 буквы — уже достаточно специфично («зрел»→«зрелой»), а «тон»/«пор»/«спф»
  // остаются точными, иначе «тонзиллярный» стал бы «тоником».
  return stem.length >= 4 && token.startsWith(stem);
}

/** Найти первую последовательность, ещё не съеденную другим правилом. */
function findSeq(
  tokens: string[],
  consumed: boolean[],
  seq: string[],
  equals: (token: string, needle: string) => boolean,
  allowConsumed = false,
): number[] | null {
  if (seq.length === 0 || seq.length > tokens.length) return null;
  outer: for (let start = 0; start + seq.length <= tokens.length; start++) {
    for (let i = 0; i < seq.length; i++) {
      if ((!allowConsumed && consumed[start + i]) || !equals(tokens[start + i], seq[i]))
        continue outer;
    }
    return seq.map((_, i) => start + i);
  }
  return null;
}

const byStem = (token: string, stem: string) => stemMatches(token, stem);

/**
 * Бренд ищем по «слитной» форме окна токенов: «kiehl s» == «kiehls»,
 * «l oreal paris» == «lorealparis». Сначала точное равенство окна, затем
 * префикс (пользователь пишет «Kiehls», в каталоге «Kiehl's Since 1851») — и при
 * префиксе берётся самое короткое имя, чтобы «nivea» не скатилось в «nivea sun».
 * Подстрока запрещена: иначе любое «…the…» стало бы брендом The Ordinary.
 */
interface BrandEntry {
  display: string;
  compact: string;
}

/** Минимальная длина окна для догадки по префиксу: «clean» ≠ «Clean & Clear». */
const PREFIX_MIN = 5;

/**
 * Названия активов (русские и INCI) выводятся из словаря переводов, чтобы не
 * жить в двух местах. Нужны ровно для одного решения: слово-актив не может быть
 * маркой (см. VOCAB_STEMS). Короткие служебные формы («b3», «c») не попадают:
 * они и так не проходят минимальную длину догадки о бренде.
 */
const INGREDIENT_TOKENS: string[] = (() => {
  const out = new Set<string>();
  for (const [ru, inci] of Object.entries(RU_TO_EN_INGREDIENT)) {
    for (const word of `${ru} ${inci}`.split(/[^0-9a-zа-я]+/i)) {
      const key = normalizeQuery(word);
      if (key.length >= 5) out.add(key);
    }
  }
  return [...out];
})();

/**
 * Слова предметной области: категории, цели, трейты, шаги волос, формы и
 * названия активов.
 *
 * Они не могут быть брендом. Иначе запрос «serum» (самое частое слово
 * категории) через догадку по префиксу находил в каталоге карточку, у которой в
 * поле бренда записано название товара — «Serum aktywne do twarzy C.B3», — и
 * поиск сывороток превращался в фильтр по одному мусорному «бренду». То же
 * происходило с «retinol cream» и «collagen cream»: обычное слово-актив
 * съедалось как марка, а молча снять марку лестница не умеет — человек получал
 * пустой экран вместо сотен подходящих карточек.
 */
const VOCAB_STEMS: string[] = [
  ...CATEGORY_STEMS.map(([s]) => s),
  ...CATEGORY_PHRASES.map(([s]) => s),
  ...GOAL_STEMS.map(([s]) => s),
  ...GOAL_PHRASES.map(([s]) => s),
  // Волосные цели обязаны быть в том же списке, что и лицевые: без них
  // «шампунь от перхоти» терял «перхоти» как догадку о бренде, а запрос это
  // самое слово и есть — не марка, а задача.
  ...HAIR_GOAL_STEMS.map(([s]) => s),
  ...HAIR_GOAL_PHRASES.map(([s]) => s),
  ...TRAIT_STEMS.map(([s]) => s),
  ...HAIR_SUB_STEMS.map(([s]) => s),
  ...HAIR_SUB_PHRASES.map(([s]) => s),
  ...HAIR_SUB_CONTEXT_STEMS.map(([s]) => s),
  // Названия стран и регионов — тоже словарь, а не марка: «крем от европейского
  // бренда» обязан дать страну, а не догадку о бренде «европейского».
  ...ORIGIN_STEMS.map(([s]) => s),
  ...ORIGIN_EXACT.map(([s]) => s),
  ...DOMAIN_TOKEN_STEMS,
  ...INGREDIENT_TOKENS,
];

const isVocabToken = (token: string): boolean =>
  VOCAB_STEMS.some((stem) => stemMatches(token, stem));

function bestBrandFor(entries: BrandEntry[], window: string): BrandEntry | undefined {
  if (window.length < PREFIX_MIN - 1) return undefined;
  const exact = entries.find((e) => e.compact === window);
  if (exact) return exact;
  if (window.length < PREFIX_MIN) return undefined;
  return entries
    .filter((e) => e.compact.startsWith(window))
    .sort((a, b) => a.compact.length - b.compact.length)[0];
}

function findBrandWindow(
  tokens: string[],
  consumed: boolean[],
  entries: BrandEntry[],
): { entry: BrandEntry; indexes: number[] } | null {
  for (let len = Math.min(tokens.length, 5); len >= 1; len--) {
    for (let start = 0; start + len <= tokens.length; start++) {
      const window = tokens.slice(start, start + len);
      if (window.some((_, i) => consumed[start + i])) continue;
      // Окно со словом предметной области брендом не считается: «serum»,
      // «крем», «маска для волос» — это запрос о категории, а не о марке.
      // Однословные настоящие бренды («nivea», «mamonde») при этом работают.
      if (window.some(isVocabToken)) continue;
      const entry = bestBrandFor(entries, window.join(''));
      if (entry) return { entry, indexes: window.map((_, i) => start + i) };
    }
  }
  return null;
}

/** Alias-окно ищется только точным совпадением слитной формы. */
function findAliasWindow(
  tokens: string[],
  consumed: boolean[],
  aliasCompact: string,
): number[] | null {
  for (let len = Math.min(tokens.length, 5); len >= 1; len--) {
    for (let start = 0; start + len <= tokens.length; start++) {
      const window = tokens.slice(start, start + len);
      if (window.some((_, i) => consumed[start + i])) continue;
      if (window.join('') === aliasCompact) return window.map((_, i) => start + i);
    }
  }
  return null;
}

/**
 * Слово-подсказка марки: после него следующее несъеденное слово точно про бренд,
 * даже если мы его не знаем.
 *
 * Без этого марку можно было искать только по совпадению с каталогом, а
 * честный ответ «марки «Селимакс» у нас нет» появлялся лишь для выученных
 * написаний. «от X», «бренд X», «марка X» — явное намерение человека, и оно не
 * должно теряться из-за того, что X не найден.
 */
const BRAND_TRIGGER = ['от', 'бренд', 'марка', 'фирма', 'производитель'];

/**
 * Слово про саму марку в любом падеже: «от европейского бренда» называет
 * бренд, но не является им. Без этого шага последнее слово строки попадало в
 * догадку о марке, и фильтр страны терялся.
 */
const BRAND_NOUN_STEMS = ['бренд', 'марк', 'фирм', 'производител', 'торгов'];
const isBrandNoun = (token: string): boolean =>
  BRAND_NOUN_STEMS.some((stem) => stemMatches(token, stem));

interface FuzzyHit {
  /** Единственный ближайший бренд — им и фильтруем. */
  entry: { display: string; compact: string } | null;
  /** Все ближайшие написания (в том числе единственный) — для подсказок UI. */
  suggestions: string[];
  indexes: number[];
  written: string;
}

/**
 * Нечёткий поиск марки по окну токенов: сверяем кириллическое написание запроса
 * с транслитерированным именем каталога. Допустимое число ошибок (см.
 * `brandEditAllowance`) растёт с длиной, а слово предметной области брендом не
 * считается вообще.
 *
 * Латиницу не угадываем принципиально: регрессия `nivaa крем` показала, что в
 * собственном алфавите каталога опечатка в одну букву приземляется в ДРУГУЮ
 * реальную марку («Nivaa» → NIVEA), а не в ту, что человек имел в виду. Русское
 * написание иностранного бренда так не спорит с латинским индексом — там опечатка
 * и есть главная форма запроса («косрикс», «коссрикс»).
 *
 * Единственный победитель = фильтр + признание в `brandSuggested`. Победителей
 * несколько — не гадаем: выдачу не сужаем, показываем варианты.
 */
function findFuzzyBrand(tokens: string[], consumed: boolean[], index: BrandIndex): FuzzyHit | null {
  for (let len = Math.min(tokens.length, 4); len >= 1; len--) {
    for (let start = 0; start + len <= tokens.length; start++) {
      const window = tokens.slice(start, start + len);
      if (window.some((_, i) => consumed[start + i])) continue;
      if (window.some(isVocabToken)) continue;
      const written = window.join('');
      if (written.length < 5) continue;
      const cyrillic = /[а-яё]/.test(written);
      // Латинские написания угадываем правами exact/prefix, но не Левенштейном.
      if (!cyrillic) continue;
      const allowance = brandEditAllowance(written.length);
      if (allowance === 0) continue;
      const latinForm = ruToLatin(written);

      const scored: Array<{ display: string; compact: string; distance: number }> = [];
      for (const entry of index.cyrillic) {
        const distance = Math.min(
          levenshtein(written, entry.cyr, allowance),
          levenshtein(latinForm, entry.compact, allowance),
        );
        if (distance <= allowance) scored.push({ ...entry, distance });
      }
      if (scored.length === 0) continue;
      scored.sort((a, b) => a.distance - b.distance || a.compact.localeCompare(b.compact));
      const best = scored[0];
      const tied = scored.filter((s) => s.distance === best.distance);
      return {
        entry: tied.length === 1 ? best : null,
        suggestions: scored.slice(0, 3).map((s) => s.display),
        indexes: window.map((_, i) => start + i),
        written,
      };
    }
  }
  return null;
}

/** Окно после слова-подсказки марки: «от селимакс», «бренд garner». */
function findTriggeredBrand(
  tokens: string[],
  consumed: boolean[],
): { indexes: number[]; written: string } | null {
  for (let i = 0; i < tokens.length; i++) {
    if (consumed[i] || !BRAND_TRIGGER.includes(tokens[i])) continue;
    for (let next = i + 1; next < Math.min(tokens.length, i + 3); next++) {
      if (consumed[next] || BRAND_TRIGGER.includes(tokens[next]) || isBrandNoun(tokens[next]))
        continue;
      const word = tokens[next];
      if (word.length < 4 || isVocabToken(word)) continue;
      return { indexes: [next], written: word };
    }
  }
  return null;
}

/** Слитая нормализованная форма имени (для сравнения брендов без пробелов). */
export const compactOf = (raw: string) => normalizeBrandKey(raw).replace(/ /g, '');

/**
 * Ключ «семьи» бренда — нормализованное имя с сохранением слов.
 *
 * Поиск по марке обязан находить и её линейки: в каталоге «Nivea», «Nivea Sun»,
 * «Nivea Men» и «nivea sun» — разные значения поля `b`, и прежнее точное
 * равенство оставляло человеку 20 карточек из 74 его же марки. Граница
 * сравнивается по пробелу, чтобы «nivea» не притягивало выдуманное «niveax».
 */
export const brandFamilyOf = (raw: string) => normalizeBrandKey(raw ?? '');

/** Принадлежит ли карточка семье запрошенного бренда. */
export function brandFamilyMatches(productBrand: string, wantedBrand: string): boolean {
  const wanted = brandFamilyOf(wantedBrand);
  if (!wanted) return true;
  const key = brandFamilyOf(productBrand);
  return key === wanted || key.startsWith(`${wanted} `);
}

/**
 * Совпадение с основой синонима: коротким основам (3 буквы — «мыл», «рук»,
 * «губ») разрешаем быть началом слова, иначе «мыло» и «рук» не нашлись бы.
 */
function synonymMatches(token: string, stem: string): boolean {
  return token === stem || (stem.length >= 3 && token.startsWith(stem));
}

let synonymIndex: Array<[string, string[]]> | null = null;

/**
 * Слово запроса → все формы, которыми оно ищется в карточке.
 *
 * Каталог собран с европейских полок и подписан по-английски, а человек пишет
 * «скраб», «мыло», «термальная вода». Без перевода такое слово не встречалось
 * ни в одном названии и составе, поиск объявлял его ненайденным и на запросе
 * из трёх понятных слов отвечал пустотой.
 */
export function termSearchVariants(term: string): string[] {
  if (!synonymIndex) {
    synonymIndex = TEXT_SYNONYMS.map(
      ([stem, variants]) => [normalizeQuery(stem), variants] as [string, string[]],
    );
  }
  const token = normalizeQuery(term);
  const extra = synonymIndex
    .filter(([stem]) => synonymMatches(token, stem))
    .flatMap(([, variants]) => variants);
  return extra.length ? [term, ...extra] : [term];
}

/**
 * Отображаемое имя бренда каталога по его слитной форме — нужно восстановлению
 * поиска из ссылки: выдуманного бренда в выдаче быть не должно.
 */
export function brandByCompact(compact: string, products: MatchProduct[]): string | undefined {
  if (!brandIndex || brandIndex.source !== products) brandIndex = buildBrandIndex(products);
  return brandIndex.entries.find((e) => e.compact === compact)?.display;
}

/** Съесть последовательность; true, если она была найдена. */
function eatSeq(
  tokens: string[],
  consumed: boolean[],
  seq: string[],
  equals: (token: string, needle: string) => boolean = byStem,
  allowConsumed = false,
): boolean {
  const hit = findSeq(tokens, consumed, seq, equals, allowConsumed);
  if (!hit) return false;
  for (const i of hit) consumed[i] = true;
  return true;
}

/** Первое сработавшее правило из таблицы (порядок = приоритет). */
function eatFirst<T>(
  tokens: string[],
  consumed: boolean[],
  table: Array<[string, T]>,
  allowConsumed = false,
): T | undefined {
  for (const [stem, value] of table) {
    if (eatSeq(tokens, consumed, stem.split(' ').filter(Boolean), byStem, allowConsumed))
      return value;
  }
  return undefined;
}

function isNegated(tokens: string[], consumed: boolean[], index: number): boolean {
  for (let back = 1; back <= 2; back++) {
    const prev = index - back;
    if (prev < 0) break;
    const t = tokens[prev];
    if (NEGATION_STEMS.includes(t) || NEGATION_PRE_EN.includes(t)) return true;
    if (consumed[prev] && back === 1) continue;
    if (!NEGATION_POST_EN.includes(t)) break;
  }
  // «fragrance free» / «parfum free»
  for (let fwd = 1; fwd <= 1; fwd++) {
    const next = tokens[index + fwd];
    if (next && NEGATION_POST_EN.includes(next)) return true;
  }
  return false;
}

function findBudget(tokens: string[], consumed: boolean[]): number | undefined {
  for (let i = 0; i < tokens.length; i++) {
    if (!/^\d{3,6}$/.test(tokens[i])) continue;
    const before = tokens[i - 1];
    const after = tokens[i + 1];
    const explicit =
      (before && (before === 'до' || before === 'max' || before === 'under' || before === 'by')) ||
      (after && /^(руб|₽|rub|rubles|usd|\$)$/.test(after)) ||
      (after === undefined && tokens.length === 1);
    const context = /\b(budget|цена|стоимость|до|under|below|less)\b/.test(tokens.join(' '));
    if (!explicit && !context) continue;
    consumed[i] = true;
    if (before === 'до' || before === 'under' || before === 'max') consumed[i - 1] = true;
    if (after && /^(руб|₽|rub|rubles)$/.test(after)) consumed[i + 1] = true;
    return Number(tokens[i]);
  }
  return undefined;
}

/**
 * RU-название актива в любом падеже: «с ниацинамидом» → niacinamide.
 * Словарь ruIngredientNames даёт точные формы, здесь — основы от тех же ключей,
 * чтобы склоняемое слово не превращалось в «неизвестный термин». Двухсловные
 * ключи («витамин с») тут не участвуют: их ловит проверка пары токенов.
 */
let ruIngredientStems: Array<[string, string]> | null = null;

function ingredientFromToken(token: string): string | undefined {
  const direct = translateRuIngredientQuery(token);
  if (direct) return direct;
  if (token.length < 6 || !/[а-я]/.test(token)) return undefined;
  if (!ruIngredientStems) {
    ruIngredientStems = Object.entries(RU_TO_EN_INGREDIENT)
      .filter(([ru]) => !ru.includes(' ') && ru.length >= 6)
      .map(([ru, inci]) => [normalizeQuery(ru), inci] as [string, string])
      .sort((a, b) => b[0].length - a[0].length);
  }
  for (const [ru, inci] of ruIngredientStems) if (token.startsWith(ru)) return inci;
  return undefined;
}

/**
 * Разобрать строку поиска. `products` нужен только ради индекса названий брендов:
 * мы обещаем то, что реально есть в каталоге, а не любую выдуманную марку.
 */
export function parseMatchQuery(raw: string, products: MatchProduct[]): MatchQueryFacets {
  const normalized = normalizeQuery(raw ?? '');
  const tokens = normalized.split(' ').filter(Boolean);
  const consumed = new Array<boolean>(tokens.length).fill(false);
  const facets: MatchQueryFacets = {
    raw: (raw ?? '').trim(),
    lang: detectLang(normalized),
    makeupRemover: false,
    eyeOnly: false,
    goals: [],
    traits: [],
    ingredients: [],
    pregnancySafe: false,
    explicit: [],
    textTerms: [],
  };
  if (tokens.length === 0) return facets;

  // 1. Бренд — до всего остального (его части речи совпадают с категорией).
  if (!brandIndex || brandIndex.source !== products) brandIndex = buildBrandIndex(products);
  const brandHit = findBrandWindow(tokens, consumed, brandIndex.entries);
  if (brandHit) {
    for (const i of brandHit.indexes) consumed[i] = true;
    facets.brand = brandHit.entry.display;
    facets.brandCompact = brandHit.entry.compact;
  } else {
    // Кириллическое написание: ищем по alias-ключу и принимаем только тот бренд,
    // который действительно есть в каталоге (иначе это не бренд, а текст).
    for (const [alias, value] of Object.entries(BRAND_QUERY_ALIASES)) {
      const hit = findAliasWindow(tokens, consumed, compactOf(alias));
      if (!hit) continue;
      for (const i of hit) consumed[i] = true;
      const target = brandIndex.entries.find((e) => e.compact === compactOf(value));
      if (target) {
        facets.brand = target.display;
        facets.brandCompact = target.compact;
      } else {
        facets.brandGuess = alias;
      }
      break;
    }
    // Ни точного написания, ни выученного alias: пробуем транслитерацию и
    // нечёткое сравнение («косрикс» → COSRX). Это не угадывание ради угадывания:
    // человек имеет полное право написать корейскую марку как слышит.
    if (!facets.brand && !facets.brandGuess) {
      const triggered = findTriggeredBrand(tokens, consumed);
      const fuzzy = findFuzzyBrand(tokens, consumed, brandIndex);
      if (fuzzy?.entry) {
        for (const i of fuzzy.indexes) consumed[i] = true;
        facets.brand = fuzzy.entry.display;
        facets.brandCompact = fuzzy.entry.compact;
        facets.brandSuggested = fuzzy.written;
      } else if (triggered) {
        /* Слово-подсказка («от Селимакс») называет марку прямо: если её нет в
           каталоге, человек обязан услышать именно это, а не «ничего не
           найдено». Без подсказки догадку не объявляем: «восстановление
           барьера» — это задача кожи, а не марка, и сообщение «марки такой-то
           нет» было бы враньём о том, что мы поняли. */
        for (const i of triggered.indexes) consumed[i] = true;
        facets.brandGuess = triggered.written;
        if (fuzzy) facets.brandSuggestions = fuzzy.suggestions;
      }
    }
  }

  // 2. Названный в рублях бюджет → класс цены («до 2000 рублей», «under 1500»).
  // Рублёвого фильтра больше нет: цену мы видели у 14 карточек из 1427, остальным
  // она неизвестна, и молча отсекать их по рублю — значит прятать подходящее.
  // Названная сумма превращается в верхнюю границу класса, а исходная цифра
  // остаётся в `statedBudget` ровно для одного: чип обязан показать, как мы это
  // прочли, а не выдавать класс за волю человека.
  const stated =
    findBudget(tokens, consumed) ??
    (() => {
      const m = BUDGET_PATTERNS.map((re) => normalized.match(re)).find(Boolean);
      const value = m ? Number(m[1]![0]!.replace(/\D/g, '')) : NaN;
      if (!(Number.isFinite(value) && value >= 100)) return undefined;
      const digits = String(value);
      const at = tokens.indexOf(digits);
      if (at >= 0) {
        consumed[at] = true;
        if (tokens[at - 1] === 'до') consumed[at - 1] = true;
      }
      return value;
    })();
  if (stated !== undefined) {
    facets.statedBudget = stated;
    facets.priceClass = priceClassFromBudget(stated);
  }

  // 3. Страна/регион.
  for (const [stem, region] of ORIGIN_EXACT) {
    for (let i = 0; i < tokens.length; i++) {
      if (!consumed[i] && tokens[i] === stem) {
        consumed[i] = true;
        facets.origin = region;
      }
    }
  }
  if (!facets.origin) facets.origin = eatFirst(tokens, consumed, ORIGIN_STEMS);
  facets.tierHint = eatFirst(tokens, consumed, TIER_HINT_STEMS);

  // 4. Категория (+ подтип для волос).
  const hairPhrase = eatFirst(tokens, consumed, HAIR_SUB_PHRASES);
  let hairSub = hairPhrase ?? eatFirst(tokens, consumed, HAIR_SUB_STEMS);
  facets.category =
    eatFirst(tokens, consumed, CATEGORY_PHRASES) ??
    eatFirst(tokens, consumed, CATEGORY_STEMS) ??
    (hairSub ? 'hair' : undefined);
  // Орган сильнее формата. «Сыворотка для роста волос» раньше становилась
  // category=serum: слово «сыворотка» съедалось первым, а «волос» ниже молча
  // доедалось циклом «дубль категории» — запрос про волосы уходил в лицо.
  if (facets.category !== 'hair' && HAIR_CONTEXT_PATTERNS.some((re) => re.test(normalized))) {
    facets.category = 'hair';
    // Форматное слово уже помечено съеденным, поэтому шаг ищем по всем токенам.
    if (!hairSub) {
      hairSub = HAIR_SUB_CONTEXT_STEMS.find(([stem]) =>
        tokens.some((tok) => tok.includes(stem)),
      )?.[1];
    }
  }
  // Шаг мог не распознаться только из-за порядка слов («маска Timotei для
  // волос»), а не из-за смысла. Раз категория уже названа «волосы», одиночная
  // «маска/сыворотка/гель» может означать только волосный шаг — доедаем его.
  if (facets.category === 'hair' && !hairSub) {
    hairSub = eatFirst(tokens, consumed, HAIR_SUB_CONTEXT_STEMS);
  }
  if (facets.category === 'hair' && hairSub) facets.hairSub = hairSub;
  if (facets.category === 'exfoliant') {
    facets.exfoliant = EXFOLIANT_WORDS.find(([re]) => re.test(normalized))?.[1];
  }
  // «шампунь для волос», «умывалка-гель для умывания»: второе и третье упоминание
  // той же категории — не новый фильтр и не текст, а дубль.
  for (let guard = 0; guard < 4; guard++) {
    if (!eatFirst(tokens, consumed, CATEGORY_PHRASES)) break;
  }
  for (let guard = 0; guard < 4; guard++) {
    if (!eatFirst(tokens, consumed, CATEGORY_STEMS)) break;
  }
  for (let guard = 0; guard < 2 && eatFirst(tokens, consumed, ORIGIN_STEMS); guard++);

  // 5. Снятие макияжа — отдельный признак, уточняющий cleanser. Слово может быть
  // уже съедено категорией: «мицеллярная» — это и полка, и сам признак.
  for (const stem of MAKEUP_REMOVER_STEMS) {
    const hit = eatFirst(tokens, consumed, [[stem, true as const]], true);
    if (hit) {
      facets.makeupRemover = true;
      if (!facets.category) facets.category = 'cleanser';
      break;
    }
  }

  // 5б. Зона вокруг глаз — тем же тестом, что вешает флаг `eye` на карточку
  // (deriveEyeUse в productsCompile): слово, сделавшее средство глазным, делает
  // глазным и запрос. Иначе анкета и поиск понимали бы «вокруг глаз» по-разному.
  // EYE_QUERY_STEMS нужны только чтобы съесть токены — иначе «вокруг»/«глаз»
  // уезжали бы в textTerms и интерфейс светил «не учли» без причины.
  if (deriveEyeUse(normalized)) {
    facets.eyeOnly = true;
    for (
      let guard = 0;
      guard < 4 &&
      eatFirst(
        tokens,
        consumed,
        EYE_QUERY_STEMS.map((s) => [s, true as const]),
      );
      guard++
    );
  }

  // 6. Цели: первая — жёсткий фильтр, остальные — бонус.
  //    Словари целей взаимоисключающие по органу: у карточки волос нет ни
  //    курированных support-целей лица, ни cf-тегов, поэтому face-цель в
  //    волосном запросе не подтвердилась бы никогда и только шумела бы в
  //    ранжировании и в подписи «Под ваши задачи».
  if (facets.category === 'hair') {
    // Токен может быть уже съеден шагом или категорией: «термозащита» — это и
    // формат (styling), и цель (hair-heat), а «шампунь от перхоти» обязан дать
    // и шаг, и цель. Без allowConsumed одно из двух молча терялось.
    const hairPhrase = eatFirst(tokens, consumed, HAIR_GOAL_PHRASES, true);
    if (hairPhrase) facets.goals.push(hairPhrase);
    for (const [stem, goal] of HAIR_GOAL_STEMS) {
      if (facets.goals.length >= 3) break;
      let guard = 0;
      while (guard++ < 3) {
        const got = eatFirst(tokens, consumed, [[stem, goal]], true);
        if (!got) break;
        if (!facets.goals.includes(got)) facets.goals.push(got);
      }
    }
  } else {
    const goalPhrases = eatFirst(tokens, consumed, GOAL_PHRASES);
    if (goalPhrases) facets.goals.push(goalPhrases);
    for (const [stem, goal] of GOAL_STEMS) {
      if (facets.goals.length >= 3) break;
      let guard = 0;
      while (guard++ < 3) {
        const got = eatFirst(tokens, consumed, [[stem, goal]]);
        if (!got) break;
        if (!facets.goals.includes(got)) facets.goals.push(got);
      }
    }
    // Просьба к полке SPF — это и есть цель «защита от солнца», даже когда
    // слово уже съедено категорией. Без этого шага «солнцезащитный крем» и
    // «крем с spf» теряли цель (замер: goals=[], cat=cream) и ответ
    // состоял из обычных кремов без фильтров.
    if (facets.category === 'spf' && !facets.goals.includes('sun')) {
      facets.goals.push('sun');
    }
    // Слово формы в списке категорий стоит раньше «солнцезащит», поэтому
    // «солнцезащитный крем» разбирается в cat=cream и токен уже съеден шагом 4.
    // Цель от этого не исчезает: ищем по исходной строке, отдельно отсекая
    // «подсолнечник» (он тоже содержит «солнц»). Прежняя версия ловила
    // «uv» только как точный токен и пропускала «uv-фильтр», «spf 50».
    if (
      !facets.goals.includes('sun') &&
      /(^|[^д])солнц|санскрин|sunscreen|sun[-\s]?screen|\bspf\b|\buva?\b/i.test(normalized)
    ) {
      facets.goals.push('sun');
    }
    // «Солнцезащитный крем», «крем с SPF» — это полка SPF, а не любой крем:
    // раньше первым в ответе стоял крем вообще без фильтров.
    if (facets.category === 'cream' && facets.goals.includes('sun')) facets.category = 'spf';
  }

  // 7. «Без X» → требуемый трейт.
  for (const [stem, trait] of TRAIT_STEMS) {
    for (let i = 0; i < tokens.length; i++) {
      if (consumed[i] || !stemMatches(tokens[i], stem)) continue;
      if (!isNegated(tokens, consumed, i)) continue;
      consumed[i] = true;
      const marker = tokens[i - 1];
      if (marker && (NEGATION_STEMS.includes(marker) || NEGATION_PRE_EN.includes(marker))) {
        consumed[i - 1] = true;
      }
      if (tokens[i + 1] && NEGATION_POST_EN.includes(tokens[i + 1])) consumed[i + 1] = true;
      if (!facets.traits.includes(trait)) facets.traits.push(trait);
    }
  }

  // 8. Тип кожи и реактивность.
  facets.comfort = eatFirst(tokens, consumed, COMFORT_STEMS);
  const reactive = eatFirst(
    tokens,
    consumed,
    REACTIVE_STEMS.map((s) => [s, 'yes' as const]),
  );
  if (reactive) facets.reactive = reactive;
  // Реактивная/чувствительная кожа просит успокаивающий уход. Цель выводится
  // ПОСЛЕ шага реактивности, а не добавляется в GOAL_STEMS: «чувствит» в списке
  // целей съедал токен раньше шага 8, и «уход для чувствительной кожи» терял
  // `reactive: 'yes'` (падение существующего теста). Один токен — один владелец.
  if (facets.reactive === 'yes' && !facets.goals.includes('redness')) {
    facets.goals.push('redness');
  }

  // 9. Беременность.
  if (
    eatFirst(
      tokens,
      consumed,
      PREGNANCY_STEMS.map((s) => [s, true as const]),
    )
  ) {
    facets.pregnancySafe = true;
  }

  // 10. RU-названия активных ингредиентов → канон INCI.
  for (let i = 0; i < tokens.length; i++) {
    if (consumed[i]) continue;
    const pair = tokens[i] + (tokens[i + 1] && !consumed[i + 1] ? ' ' + tokens[i + 1] : '');
    // «с витамином с», «витамина е»: в словаре только именительный падеж.
    const both = translateRuIngredientQuery(pair.replace(/^витамин[а-я]* /, 'витамин '));
    const inci = both ?? ingredientFromToken(tokens[i]);
    if (!inci) continue;
    // Вода есть почти в каждом составе и ничего не отбирает. «Мицеллярная вода»
    // превращалась в «очищение с активом aqua», то есть в любую умывалку.
    if (inci === 'water' || inci === 'aqua') {
      if (facets.category) consumed[i] = true;
      continue;
    }
    consumed[i] = true;
    if (both && pair.split(' ').length === 2) consumed[i + 1] = true;
    if (!facets.ingredients.includes(inci)) facets.ingredients.push(inci);
  }

  // 11. Остаток: шум игнорируем, всё прочее — текстовые term'ы.
  // «Мицеллярная» остаётся и словом поиска: среди очищения сначала идут те, у
  // кого это в названии, а уже потом остальные средства для снятия макияжа.
  const textTerms: string[] = tokens
    .filter((t) => /^(?:мицелл|micell|гидрофильн|выпадени|перхот)/.test(t))
    .slice(0, 1);
  for (let i = 0; i < tokens.length; i++) {
    if (consumed[i]) continue;
    const t = tokens[i];
    const noise =
      t.length < 3 ||
      FILLER.has(t) ||
      NEGATION_STEMS.includes(t) ||
      NEGATION_PRE_EN.includes(t) ||
      NEGATION_POST_EN.includes(t);
    if (noise) {
      consumed[i] = true;
      continue;
    }
    textTerms.push(t);
  }
  /* Слова, назвавшие полку и одновременно описывающие товар («кудр», «букле»),
     обязаны дожить до текстовых term'ов: иначе «всё для ухода за кудрями»
     оставалось голым «для волос», а curl-карточки не всплывали бы наверх.
     synonym-словарь переводит «кудр» в curl/curly, поэтому латинские названия
     тоже находятся. */
  for (const tok of tokens) {
    if (DESCRIPTIVE_CATEGORY_STEMS.some((stem) => tok.includes(stem))) textTerms.push(tok);
  }
  facets.textTerms = [...new Set(textTerms)];
  return facets;
}

/** Короткое описание разобранного для отладки/тестов. */
export function describeFacets(f: MatchQueryFacets): string {
  return [
    f.brand ? `brand=${f.brand}` : '',
    f.origin ? `origin=${f.origin}` : '',
    f.category ? `cat=${f.category}` : '',
    f.hairSub ? `sub=${f.hairSub}` : '',
    f.goals.length ? `goals=${f.goals.join(',')}` : '',
    f.ingredients.length ? `actives=${f.ingredients.join(',')}` : '',
    f.traits.length ? `traits=${f.traits.join(',')}` : '',
    f.priceClass !== undefined
      ? `class=${f.priceClass}${f.statedBudget ? `(≤${f.statedBudget}₽)` : ''}`
      : '',
    f.textTerms.length ? `text=${f.textTerms.join(',')}` : '',
  ]
    .filter(Boolean)
    .join(' | ');
}
