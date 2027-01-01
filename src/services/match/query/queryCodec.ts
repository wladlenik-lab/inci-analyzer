/**
 * queryCodec.ts — состояние поиска «Мэтча» в URL: /match?q=…&cat=…&goal=…
 *
 * Зачем: ответ на «мне нужна корейская умывалка» должен переживать перезагрузку
 * и пересылаться ссылкой, иначе человек теряет подбор. Кодируются именно
 * распарсенные фасеты, а не одна строка: снятый чип — тоже состояние, и
 * «запрос без страны» вернётся на экран только если фасеты помнят.
 *
 * Рука в адресной строке — не доверенный вход. Значения из закрытых справочников
 * движка сверяются с ними, прочие (названия активов, текст-остаток) — только по
 * форме. Неподходящее отбрасывается ПО ОДНОМУ значению, остальной запрос живёт;
 * незнакомый бренд возвращается как `unknownBrand`, чтобы UI честно сказал
 * «такого бренда в каталоге нет», а не молча показал чужие товары.
 */
import type { MatchGoalId, SkinComfort } from '../faceTypes';
import type { BudgetTier, HairSubCategory, MatchCategoryId } from '../productsCompile';
import { budgetCeilingForClass, priceClassFromBudget, PRICE_CLASSES } from '../productsCompile';
import { EXFOLIANT_KINDS, type ExfoliantKind } from '../shelves';
import { FACE_GOALS, HAIR_GOALS } from '../faceTypes';
import { ALL_CATEGORIES } from '../productDb';
import { ORIGIN_EXACT, ORIGIN_STEMS, TRAIT_STEMS } from './lexicon';
import { REFINE_TRAITS, SEARCH_SORT_MODES, type SearchSortMode } from './refineQuery';
import type { ExplicitFacet, MatchQueryFacets } from './parseMatchQuery';

/** Единственный список допустимых режимов сортировки (он же в UI и в ссылке). */
export const SORT_MODES: SearchSortMode[] = SEARCH_SORT_MODES;

const HAIR_SUBS: HairSubCategory[] = [
  'shampoo',
  'conditioner',
  'hair_mask',
  'hair_oil',
  'hair_serum',
  'leave_in',
  'scalp',
  'styling',
];
const COMFORTS: SkinComfort[] = ['dry', 'oily', 'combination', 'comfortable', 'unknown'];
const EXPLICIT: ExplicitFacet[] = [
  'category',
  'goals',
  'origin',
  'traits',
  'ingredients',
  'priceClass',
  'hairSub',
  'exfoliant',
];

const CATEGORY_SET = new Set<string>(ALL_CATEGORIES);
/**
 * Цели, которые ссылка обязана уметь вернуть: и лицевые, и волосные. Без
 * волосных «шампунь от перхоти» открывался бы по ссылке без цели, то есть
 * обещание «по ссылке откроется этот же ответ» снова было бы неполным.
 */
const GOAL_SET = new Set<string>([...FACE_GOALS, ...HAIR_GOALS] as readonly string[]);
const TRAIT_SET = new Set<string>([...TRAIT_STEMS.map(([, trait]) => trait), ...REFINE_TRAITS]);
const REGION_SET = new Set<string>([...ORIGIN_STEMS, ...ORIGIN_EXACT].map(([, region]) => region));
const HAIR_SUB_SET = new Set<string>(HAIR_SUBS);
const EXFOLIANT_SET = new Set<string>(EXFOLIANT_KINDS);
const COMFORT_SET = new Set<string>(COMFORTS);
const EXPLICIT_SET = new Set<string>(EXPLICIT);
const PRICE_CLASS_SET = new Set<string>(PRICE_CLASSES.map(String));
const TIER_SET = new Set<string>(['low', 'high']);
const REACTIVE_SET = new Set<string>(['yes', 'no']);
const SORT_SET = new Set<string>(SORT_MODES);

/** Разумные пределы: ссылку правят рукой, а не генератор. */
const MAX_QUERY_LEN = 120;
const MAX_LIST = 8;
const MAX_TOKEN = 40;
const MIN_BUDGET = 100;
const MAX_BUDGET = 1_000_000;
const BRAND_RE = /^[a-z0-9а-я]{4,40}$/;

/**
 * Свободный токен (название актива, остаток текста): без запятых (они разбивают
 * список в параметре) и без управляющих символов/переводов строк. Проверяем
 * кодами, а не регуляркой по диапазону \x00-\x1f.
 */
function tokenOk(value: string): boolean {
  if (value.length < 2 || value.length > MAX_TOKEN) return false;
  if (value.includes(',') || value !== value.trim()) return false;
  return ![...value].some((ch) => (ch.codePointAt(0) ?? 0) < 0x20);
}

const trimTo = (raw: string | null, max: number): string => (raw ?? '').trim().slice(0, max);

/** Список значений из закрытого справочника: всё неизвестное молча выпадает. */
function knownList(raw: string | null, allowed: Set<string>): string[] {
  return (raw ?? '')
    .split(',')
    .map((x) => x.trim().slice(0, MAX_TOKEN))
    .filter((x) => allowed.has(x))
    .slice(0, MAX_LIST);
}

/** Список свободных токенов (активы, остаток текста): проверяем только форму. */
function tokenList(raw: string | null, minLen: number): string[] {
  return (raw ?? '')
    .split(',')
    .map((x) => x.trim().slice(0, MAX_TOKEN))
    .filter((x) => x.length >= minLen && tokenOk(x))
    .slice(0, MAX_LIST);
}

function knownOne(raw: string | null, allowed: Set<string>): string | undefined {
  const value = trimTo(raw, MAX_TOKEN);
  return allowed.has(value) ? value : undefined;
}

/**
 * Имена параметров, которые пишет энкодер (кроме марки `v`). Один список на
 * энкодер и на «есть ли в ссылке состояние»: шесть фасетов (`sub`, `mk`,
 * `preg`, `tier`, `comfort`, `reactive`) и режим сортировки молча давали ссылку,
 * которая расшифровывалась в null — перезагрузка теряла ограничение пользователя
 * ровно тогда, когда обещание экрана гласит «ссылка возвращает тот же ответ».
 */
export const SEARCH_PARAM_KEYS = [
  'q',
  'cat',
  'sub',
  'brand',
  'origin',
  'goal',
  'trait',
  'act',
  'text',
  'expl',
  'tier',
  'comfort',
  'reactive',
  'sort',
  'cls',
  'sb',
  'mk',
  'preg',
  'eye',
  'exf',
] as const;

/**
 * Класс цены и названная в рублях граница. `budget` из старых ссылок читается
 * наравне с новым `sb`: расшаренная неделю назад ссылка обязана открыть
 * тот же ответ, а не молча потерять фильтр человека.
 */
const LEGACY_BUDGET_PARAM = 'budget';

function rublesParam(raw: string | null): number | undefined {
  const value = Number(trimTo(raw, 10));
  return Number.isInteger(value) && value >= MIN_BUDGET && value <= MAX_BUDGET ? value : undefined;
}

/** Фасеты → параметры. Пишем только то, что отличается от «ничего не выбрано». */
export function encodeSearchState(
  facets: MatchQueryFacets,
  sort: SearchSortMode,
): Record<string, string> {
  const params: Record<string, string> = {};
  // Марка «состояние записал экран»: ссылка, набранная или укороченная рукой,
  // обязана вести себя как живой запрос (разобрать текст заново), а запись экрана
  // обязана сохранять и снятые чипы. Без этой метки два случая неразличимы.
  params.v = '1';
  const put = (key: string, value: string | undefined) => {
    if (value) params[key] = value;
  };
  put('q', facets.raw || undefined);
  put('cat', facets.category);
  put('sub', facets.hairSub);
  put('exf', facets.exfoliant);
  put('brand', facets.brandCompact);
  put('origin', facets.origin);
  put('goal', facets.goals.join(','));
  put('trait', facets.traits.join(','));
  put('act', facets.ingredients.join(','));
  put('text', facets.textTerms.join(','));
  put('expl', facets.explicit.join(','));
  put('tier', facets.tierHint);
  if (facets.comfort && facets.comfort !== 'unknown') put('comfort', facets.comfort);
  put('reactive', facets.reactive);
  put('sort', sort !== 'relevance' ? sort : undefined);
  if (facets.priceClass !== undefined) put('cls', String(facets.priceClass));
  if (facets.statedBudget != null) put('sb', String(facets.statedBudget));
  if (facets.makeupRemover) put('mk', '1');
  if (facets.eyeOnly) put('eye', '1');
  if (facets.pregnancySafe) put('preg', '1');
  return params;
}

export interface DecodedSearchState {
  facets: MatchQueryFacets;
  sort: SearchSortMode;
  /** true — ссылку сгенерировал экран (фасеты точны, включая снятые чипы). */
  serialized: boolean;
  /** Компактная форма бренда из ссылки, которого нет в каталоге. */
  unknownBrand?: string;
}

/**
 * Параметры → состояние. `resolveBrand` обязана вернуть отображаемое имя бренда
 * каталога по его компактной форме; существование бренда проверяется только по
 * каталогу, поэтому она приходит извне.
 */
export function decodeSearchState(
  params: URLSearchParams,
  resolveBrand: (compact: string) => string | undefined,
): DecodedSearchState | null {
  const raw = trimTo(params.get('q'), MAX_QUERY_LEN);
  const goals = knownList(params.get('goal'), GOAL_SET) as MatchGoalId[];
  const traits = knownList(params.get('trait'), TRAIT_SET);
  const ingredients = tokenList(params.get('act'), 3);
  const textTerms = tokenList(params.get('text'), 3);
  const explicit = knownList(params.get('expl'), EXPLICIT_SET) as ExplicitFacet[];
  const category = knownOne(params.get('cat'), CATEGORY_SET) as MatchCategoryId | undefined;
  const hairSub = knownOne(params.get('sub'), HAIR_SUB_SET) as HairSubCategory | undefined;
  const exfoliant =
    category === 'exfoliant'
      ? (knownOne(params.get('exf'), EXFOLIANT_SET) as ExfoliantKind | undefined)
      : undefined;
  const origin = knownOne(params.get('origin'), REGION_SET);
  const tierHint = knownOne(params.get('tier'), TIER_SET) as 'low' | 'high' | undefined;
  const comfort = knownOne(params.get('comfort'), COMFORT_SET) as SkinComfort | undefined;
  const reactive = knownOne(params.get('reactive'), REACTIVE_SET) as 'yes' | 'no' | undefined;
  const sort =
    (knownOne(params.get('sort'), SORT_SET) as SearchSortMode | undefined) ?? 'relevance';
  const classParam = knownOne(params.get('cls'), PRICE_CLASS_SET);
  const rubles = rublesParam(params.get('sb')) ?? rublesParam(params.get(LEGACY_BUDGET_PARAM));
  const priceClass =
    classParam !== undefined
      ? (Number(classParam) as BudgetTier)
      : rubles !== undefined
        ? priceClassFromBudget(rubles)
        : undefined;
  // Ссылка только с классом: его верхняя граница и есть сумма.
  const statedBudget = rubles ?? budgetCeilingForClass(priceClass) ?? undefined;

  const brandParam = trimTo(params.get('brand'), MAX_TOKEN).toLowerCase();
  const compact = BRAND_RE.test(brandParam) ? brandParam : undefined;
  const brand = compact ? resolveBrand(compact) : undefined;
  const makeupRemover = params.get('mk') === '1';
  const eyeOnly = params.get('eye') === '1';
  const pregnancySafe = params.get('preg') === '1';

  const facets: MatchQueryFacets = {
    raw,
    lang: 'ru',
    makeupRemover,
    eyeOnly,
    goals,
    traits,
    ingredients,
    pregnancySafe,
    explicit,
    // Слова-остатки порождены строкой: без строки они бессмысленны.
    textTerms: raw ? textTerms : [],
    category,
    hairSub,
    exfoliant,
    origin,
    tierHint,
    comfort,
    reactive,
    priceClass,
    statedBudget,
    brand,
    brandCompact: brand ? compact : undefined,
  };
  // Состояние есть, если хоть один РАСШИФРОВАННЫЙ фасет чем-то оказался. Список
  // обязан покрывать все параметры из SEARCH_PARAM_KEYS: шесть фасетов (`sub`,
  // `mk`, `preg`, `tier`, `comfort`, `reactive`) и режим сортировки раньше
  // проверялись только в энкодере, и ссылка с одним из них превращалась в null —
  // перезагрузка теряла ограничение пользователя. При этом ссылку из одного
  // мусора (`?goal=mystery`) состояние создавать не должно, поэтому проверяются
  // значения после валидации, а не наличие параметров.
  const hasState =
    raw.length > 0 ||
    !!category ||
    !!hairSub ||
    !!exfoliant ||
    !!brand ||
    !!compact ||
    !!origin ||
    !!tierHint ||
    !!comfort ||
    !!reactive ||
    priceClass !== undefined ||
    statedBudget !== undefined ||
    makeupRemover ||
    eyeOnly ||
    pregnancySafe ||
    goals.length > 0 ||
    traits.length > 0 ||
    ingredients.length > 0 ||
    textTerms.length > 0 ||
    explicit.length > 0 ||
    sort !== 'relevance';
  if (!hasState) return null;
  return {
    facets,
    sort,
    serialized: params.get('v') === '1',
    unknownBrand: compact && !brand ? compact : undefined,
  };
}
