/**
 * refineQuery.ts — «уточнить подбор» для уже найденного по строке запроса.
 *
 * Идея пользователя: «нажал фильтр антиэйдж — и получили сыворотки Bobbi Brown с
 * антиэйдж-эффектом». То есть после поиска фильтры должны НЕ только считываться
 * из текста, но и добавляться нажатием.
 *
 * Два правила, которые делают поверхность честной:
 *  1. Показываем только те варианты, которые что-то меняют (count > 0), и сразу
 *     пишем число. Пилюля «витамины», после которой экран пустеет, хуже молчания.
 *  2. Считаем по тому же `passesHardFilters`, которым живёт сама выдача, поэтому
 *     «пилюля обещает 12» и «выдача покажет 12» — одно и то же число, а не два
 *     независимых предположения.
 *
 * Группа целей — стандартная фасетная OR: нажал «антиэйдж» и «постакне» → подойдёт
 * средство, подтверждающее любую из целей, а не только их пересечение. Скор при
 * этом растёт за каждую подтверждённую цель, так что выбранный смысл наверху.
 */
import type { FaceGoal } from '../faceTypes';
import { HAIR_GOALS, isHairGoal } from '../faceTypes';
import type { MatchCategoryId } from '../productsCompile';
import { priceClassFromBudget } from '../productsCompile';
import { BUDGET_PRESETS, typicalPrice } from '../priceGuide';
import type { MatchProduct } from '../types';
import type { GoalResult } from '../goalEngine';
import { FACE_GOALS } from '../faceTypes';
import { BRAND_COUNTRY_ADJECTIVE } from '../../../data/brand-origins';
import { brandOriginOf } from './brandOrigin';
import { passesHardFilters } from './searchProducts';
import type { ExplicitFacet, MatchQueryFacets } from './parseMatchQuery';

export type RefineKind = 'goal' | 'category' | 'origin' | 'trait' | 'priceClass' | 'eye';

/** Смысл пилюли для UI: включено / сужает / заменяет / вытаскивает из пустоты. */
export type RefineMode = 'on' | 'narrow' | 'swap' | 'recover';

export interface RefineOption {
  kind: RefineKind;
  /** Значение фасета: id цели/категории/региона/трейта или класс цены. */
  value: string;
  /** Стабильный ключ для data-testid и React: 'goal:lines', 'priceClass:1'. */
  key: string;
  /** i18n-ключ подписи. */
  labelKey: string;
  /** Сколько карточек останется после включения. */
  count: number;
  active: boolean;
  mode: RefineMode;
}

/** Категории лица для уточнения: то, что реально умеет фильтровать каталог. */
export const REFINE_CATEGORIES: MatchCategoryId[] = [
  'cleanser',
  'exfoliant',
  'toner',
  'serum',
  'cream',
  'mask',
  'pads',
  'spf',
  'hair',
];

export const REFINE_TRAITS = [
  'no-fragrance',
  'no-alcohol',
  'no-sls',
  'no-silicones',
  'vegan-friendly',
];

/** Готовые суммы в шторке фильтров. Свою человек вписывает рядом. */
export const REFINE_BUDGETS = BUDGET_PRESETS.map(String);

/**
 * Какие цели предлагать в уточнениях: волосный запрос получает волосные цели,
 * остальные — лицевые. Волосный контекст определяется не только категорией, но и
 * шагом волос или уже названной волосной целью: иначе после «от перхоти»
 * пилюля предложила бы «первые морщинки», которые карточка волос подтвердить не
 * может, и нажатие опустошило бы экран.
 */
export function goalCandidates(facets: MatchQueryFacets): string[] {
  const hairContext =
    facets.category === 'hair' ||
    facets.hairSub !== undefined ||
    facets.exfoliant !== undefined ||
    facets.goals.some((goal) => isHairGoal(goal));
  return hairContext ? [...HAIR_GOALS] : [...FACE_GOALS];
}

/** Регионы, которые есть смысл предлагать: они приходят из самих результатов. */
const ORIGIN_CAP = 6;

const LABELS: Record<RefineKind, string> = {
  goal: 'match.search.refine.goal',
  category: 'match.search.refine.category',
  origin: 'match.search.refine.origin',
  trait: 'match.search.refine.trait',
  priceClass: 'match.search.refine.priceClass',
  eye: 'match.search.refine.eye',
};

export const refineGroupLabelKey = (kind: RefineKind): string => LABELS[kind];

/**
 * i18n-ключ подписи цели. Лицевые живут в `match.quick.goals.*` (короткие
 * подписи для чипов), волосные — в `match.goals.<id>.title`, то есть ровно там,
 * откуда их берёт GoalPicker в анкете. Один помощник на чипы, пилюли и подпись
 * карточки: иначе ключ начали бы собирать в трёх местах и они бы разошлись,
 * а в интерфейс снова поехал сырой id.
 */
export function goalLabelKey(goal: string): string {
  return isHairGoal(goal) ? `match.goals.${goal}.title` : `match.quick.goals.${goal}`;
}

/** Подпись варианта: у цели/категории/трейта/страны ключи уже есть в словаре. */
export function refineOptionLabelKey(kind: RefineKind, value: string): string {
  switch (kind) {
    case 'goal':
      return goalLabelKey(value);
    case 'category':
      return `match.picker.categories.${value}`;
    case 'trait':
      return `match.traits.${value}`;
    case 'origin':
      return `match.search.origins.${value}`;
    case 'priceClass':
      // Подпись класса — тот же словарь, что печатает карточка результата.
      return `match.budget.preset${value}`;
    case 'eye':
      // Один возможный вариант («только для кожи вокруг глаз»), подпись — в том
      // же словаре фильтров, что и «без отдушек»/«веган».
      return 'match.filters.eye';
  }
}

/**
 * Набранная фраза — это новый запрос, но молча выбрасывать то, что человек
 * выбрал руками (тип средства и бюджет на шаге подбора), нельзя: после «с
 * ниацинамидом» в подборке кремов он получил бы шампунь и чужую цену, то есть
 * ровно тот же класс поломки, что и подмена режима.
 *
 * Наследуем только то, о чём текст ничего не сказал, и вместе с пометкой
 * «выбрано нажатием» — иначе лестница ослабления сняла бы бюджет без спроса.
 * Снятый вручную чип при этом остаётся снятым: facet уже undefined.
 */
export function mergeTypedQuery(
  next: MatchQueryFacets,
  prev: MatchQueryFacets | null,
): MatchQueryFacets {
  if (!prev) return next;
  const merged: MatchQueryFacets = { ...next };
  const explicit = new Set<ExplicitFacet>(next.explicit);
  if (!next.category && prev.category) {
    merged.category = prev.category;
    if (prev.explicit.includes('category')) explicit.add('category');
    // Подтип волоса живёт вместе с категорией: «уход за волосами» без шага
    // — это другой вопрос, чем «маска для волос».
    if (!next.hairSub && prev.hairSub) merged.hairSub = prev.hairSub;
    if (!next.exfoliant && prev.exfoliant) merged.exfoliant = prev.exfoliant;
  }
  if (next.priceClass == null && prev.priceClass != null) {
    merged.priceClass = prev.priceClass;
    merged.statedBudget = prev.statedBudget;
    if (prev.explicit.includes('priceClass')) explicit.add('priceClass');
  }
  if (!next.goals.length && prev.goals.length) {
    merged.goals = prev.goals;
    if (prev.explicit.includes('goals')) explicit.add('goals');
  }
  // Порядок фиксирован: `explicit` попадает в ссылку, а ссылка обязана быть
  // одинаковой для одинакового состояния, а не зависеть от истории кликов.
  const ORDER: ExplicitFacet[] = [
    'category',
    'goals',
    'origin',
    'traits',
    'ingredients',
    'priceClass',
    'eyeOnly',
  ];
  merged.explicit = ORDER.filter((f) => explicit.has(f));
  return merged;
}

/** Новый набор фасетов с включённым/выключенным вариантом. */
export function applyRefinement(facets: MatchQueryFacets, option: RefineOption): MatchQueryFacets {
  const on = !option.active;
  const explicit = new Set<ExplicitFacet>(facets.explicit);
  switch (option.kind) {
    case 'goal': {
      const goal = option.value as FaceGoal;
      const rest = facets.goals.filter((g) => g !== goal);
      if (!on) return { ...facets, goals: rest };
      // Явность добавляется один раз: иначе вторая нажатая пилюля цели пишет в
      // ссылку `expl=goals,goals`.
      explicit.add('goals');
      return { ...facets, goals: [goal, ...rest], explicit: [...explicit] };
    }
    case 'category': {
      if (!on)
        return {
          ...facets,
          category: undefined,
          hairSub: undefined,
          exfoliant: undefined,
          makeupRemover: false,
        };
      return {
        ...facets,
        category: option.value as MatchCategoryId,
        // Подраздел принадлежит своей полке: у кремов нет ни «шампуня», ни «скраба».
        hairSub: option.value === 'hair' ? facets.hairSub : undefined,
        exfoliant: option.value === 'exfoliant' ? facets.exfoliant : undefined,
        explicit: explicit.has('category') ? facets.explicit : [...facets.explicit, 'category'],
      };
    }
    case 'origin': {
      if (!on) return { ...facets, origin: undefined };
      return {
        ...facets,
        origin: option.value,
        explicit: explicit.has('origin') ? facets.explicit : [...facets.explicit, 'origin'],
      };
    }
    case 'eye': {
      // Нажатая пилюя — явное требование, поэтому оно попадает в `explicit` и
      // лестница ослабления не снимет его молча.
      if (!on)
        return {
          ...facets,
          eyeOnly: false,
          explicit: facets.explicit.filter((e) => e !== 'eyeOnly'),
        };
      return {
        ...facets,
        eyeOnly: true,
        explicit: explicit.has('eyeOnly') ? facets.explicit : [...facets.explicit, 'eyeOnly'],
      };
    }
    case 'trait': {
      const traits = on
        ? [...new Set([...facets.traits, option.value])]
        : facets.traits.filter((t) => t !== option.value);
      const explicitTraits: ExplicitFacet[] = traits.length
        ? [...new Set([...facets.explicit, 'traits' as ExplicitFacet])]
        : facets.explicit.filter((e) => e !== 'traits');
      return { ...facets, traits, explicit: explicitTraits };
    }
    case 'priceClass': {
      if (!on)
        return {
          ...facets,
          priceClass: undefined,
          statedBudget: undefined,
          explicit: facets.explicit.filter((e) => e !== 'priceClass'),
        };
      return {
        ...facets,
        priceClass: priceClassFromBudget(Number(option.value)),
        statedBudget: Number(option.value),
        explicit: explicit.has('priceClass') ? facets.explicit : [...facets.explicit, 'priceClass'],
      };
    }
  }
}

function matchIds(eligible: MatchProduct[], next: MatchQueryFacets): string[] {
  const out: string[] = [];
  for (const p of eligible) if (passesHardFilters(p, next)) out.push(p.i);
  return out.sort();
}

/** Не больше N замен/«выходов из пустоты» в одной группе — стену пилюль не вводим. */
const SWAP_CAP = 4;
/** А на пустом экране показываем максимум N вариантов «куда деться». */
const RECOVER_CAP = 6;

/** Сколько карточек оставил бы вариант (без среза на экран в 30). */
const countOf = (ids: string[]): number => ids.length;

/** Регионы, которые действительно что-то меняют в текущем запросе.
 * Дедупликация по составу карточек: если «азиатский» оставляет ровно тот же
 * набор, что уже предложенный «корейский», вторая пилюля — шум, а не фильтр.
 */
function originCandidates(eligible: MatchProduct[], facets: MatchQueryFacets): string[] {
  const tally = new Map<string, number>();
  for (const p of eligible) {
    const origin = brandOriginOf(p.b);
    if (!origin) continue;
    for (const region of [origin.adjective, ...origin.regions]) {
      // 'k-beauty'/'j-beauty' — синонимы страны, отдельной пилюли не просим.
      if (region.endsWith('-beauty')) continue;
      tally.set(region, (tally.get(region) ?? 0) + 1);
    }
  }
  const specific = new Set<string>(Object.values(BRAND_COUNTRY_ADJECTIVE) as string[]);
  // Сначала конкретные страны, потом собирательные: «французский» полезнее
  // «европейского», даже если второй тег встречает больше карточек.
  const order = [...tally.keys()]
    .filter((region) => region !== facets.origin)
    .sort(
      (a, b) =>
        Number(specific.has(b)) - Number(specific.has(a)) ||
        (tally.get(b) ?? 0) - (tally.get(a) ?? 0) ||
        a.localeCompare(b),
    );
  const typed = facets.origin ? [facets.origin, ...order] : order;

  const kept: string[] = [];
  const keptIds = new Set<string>();
  const seen = new Set<string>();
  for (const region of typed) {
    const ids = eligible
      .filter((p) => passesHardFilters(p, { ...facets, origin: region }))
      .map((p) => p.i)
      .sort();
    if (ids.length === 0) continue;
    const signature = ids.join('|');
    if (seen.has(signature)) continue;
    // Собирательный регион («азиатский») нужен только тогда, когда он даёт
    // карточки, которых нет среди уже предложенных стран. Иначе это та же
    // полка с другим названием.
    const aggregate = !specific.has(region);
    if (aggregate && ids.every((id) => keptIds.has(id))) continue;
    seen.add(signature);
    ids.forEach((id) => keptIds.add(id));
    kept.push(region);
    if (kept.length >= ORIGIN_CAP) break;
  }
  return kept;
}

export interface RefineGroup {
  kind: RefineKind;
  labelKey: string;
  options: RefineOption[];
}

/**
 * Группы уточнений для текущей выдачи.
 *
 * Вариант предлагается в одном из четырёх смыслов, и UI рисует их по-разному:
 *  • on      — уже включён (снимается повторным нажатием);
 *  • narrow  — сужает ответ (число на пилюле меньше текущего);
 *  • swap    — заменяет значение уже отфильтрованной группы («показать не
 *              корейские, а французские»): ответ не меньше, но ДРУГОЙ, и без
 *              такой пилюли человеку пришлось бы переписывать строку;
 *  • recover — текущий запрос ничего не нашёл: показываем ближайшие живые полки,
 *              чтобы пустой экран был тупиком с выходом, а не тупиком.
 * Пустая группа не показывается вовсе: не «серая» пилюля, а её отсутствие.
 */
export function refineOptions(eligible: MatchProduct[], facets: MatchQueryFacets): RefineGroup[] {
  // Текущий размер ответа — тоже без ослабления: сравнение «до/после» честно
  // только с тем же набором жёстких фильтров.
  const current = matchIds(eligible, facets).length;
  const build = (
    kind: RefineKind,
    values: string[],
    active: (value: string) => boolean,
    groupFiltered: boolean,
  ): RefineOption[] => {
    const seen = new Set<string>();
    const out: RefineOption[] = [];
    let extras = 0;
    for (const value of values) {
      const option: RefineOption = {
        kind,
        value,
        key: `${kind}:${value}`,
        labelKey: refineOptionLabelKey(kind, value),
        count: 0,
        active: active(value),
        mode: 'narrow',
      };
      const ids = matchIds(eligible, applyRefinement(facets, option));
      option.count = countOf(ids);
      if (option.active) {
        option.mode = 'on';
        out.push(option);
        continue;
      }
      if (option.count === 0) continue;
      if (current === 0) option.mode = 'recover';
      else if (option.count < current) option.mode = 'narrow';
      else if (groupFiltered) option.mode = 'swap';
      else continue;
      // Две пилюли, дающие ровно один и тот же набор карточек, — шум.
      const signature = ids.join('|');
      if (seen.has(signature)) continue;
      seen.add(signature);
      // Замены и «выходы из пустоты» полезны дозировано: стена пилюль вместо
      // списка товаров — тоже плохой ответ.
      if (option.mode !== 'narrow' && ++extras > SWAP_CAP) continue;
      out.push(option);
    }
    if (current === 0) {
      // На пустом экране важнее всего «куда деться» — самые населённые полки первыми.
      out.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
      return out.slice(0, RECOVER_CAP);
    }
    return out;
  };

  const groups: Array<[RefineKind, string[], (value: string) => boolean, boolean]> = [
    // Цели предлагаем того органа, про который запрос: лицевые цели карточка
    // волос подтвердить не может, и наоборот. Число на пилюле считается по
    // реальной выдаче, поэтому заведомо пустых вариантов здесь не бывает.
    [
      'goal',
      goalCandidates(facets),
      (v) => facets.goals.includes(v as FaceGoal),
      facets.goals.length > 0,
    ],
    ['category', REFINE_CATEGORIES, (v) => facets.category === v, !!facets.category],
    ['origin', originCandidates(eligible, facets), (v) => facets.origin === v, !!facets.origin],
    ['trait', REFINE_TRAITS, (v) => facets.traits.includes(v), facets.traits.length > 0],
    [
      'priceClass',
      REFINE_BUDGETS,
      (v) => facets.statedBudget === Number(v),
      facets.priceClass != null,
    ],
    // Зона вокруг глаз: одна пилюя, и она предлагается только когда что-то
    // меняет (build() отбрасывает варианты с count === 0).
    ['eye', ['1'], () => facets.eyeOnly, facets.eyeOnly],
  ];

  return groups
    .map(([kind, values, active, groupFiltered]) => ({
      kind,
      labelKey: LABELS[kind],
      options: build(kind, values, active, groupFiltered),
    }))
    .filter((g) => g.options.length > 0);
}

/**
 * Режимы сортировки выдачи.
 *
 * `popularity` из списка убран не из-за формы, а по честности: прежний `pop`
 * это `класс бренда + число магазинов + флаг seed`, и у 936 карточек из 1413 он
 * равен 40 — то есть «по популярности» на практике означало «по id каталога».
 * Теперь это `demand` — востребованность по сверяемым факторам (см. `dem` в
 * productsCompile), а пока факторов нет, порядок хотя бы не врёт о спросе.
 * `price-asc|desc` сортирует по классу цены: точных цен в выдаче больше нет.
 */
export type SearchSortMode =
  | 'relevance'
  | 'demand'
  | 'quality'
  | 'price-asc'
  | 'price-desc'
  | 'newest'
  | 'brand';

export const SEARCH_SORT_MODES: SearchSortMode[] = [
  'relevance',
  'demand',
  'quality',
  'price-asc',
  'price-desc',
  'newest',
  'brand',
];

/** Востребованность: новый `dem`, а до его расчёта — прежний прокси `pop`. */
const demandOf = (p: MatchProduct): number => p.dem ?? p.pop ?? 0;
/** Новизна = дата, когда карточка попала в НАШ каталог, а не дата релиза. */
const seenOf = (p: MatchProduct): string => p.firstSeen ?? '';

/**
 * Уточнение уже упорядоченного релевантностью списка: сортировка меняет только
 * порядок, но не состав — «релевантность» всегда остаётся точкой возврата.
 * Каждая ветка обязана быть детерминированной (полный tie-break до `i`), иначе
 * расшаренная ссылка возвращала бы другой порядок тех же карточек.
 */
export function sortSearchResults(results: GoalResult[], mode: SearchSortMode): GoalResult[] {
  if (mode === 'relevance') return results;
  const out = [...results];
  const byScoreThenId = (a: GoalResult, b: GoalResult) =>
    b.score - a.score || a.product.i.localeCompare(b.product.i);
  switch (mode) {
    case 'quality':
      return out.sort((a, b) => (b.product.q ?? 0) - (a.product.q ?? 0) || byScoreThenId(a, b));
    case 'demand':
      return out.sort((a, b) => demandOf(b.product) - demandOf(a.product) || byScoreThenId(a, b));
    case 'price-asc':
      return out.sort(
        (a, b) => typicalPrice(a.product) - typicalPrice(b.product) || byScoreThenId(a, b),
      );
    case 'price-desc':
      return out.sort(
        (a, b) => typicalPrice(b.product) - typicalPrice(a.product) || byScoreThenId(a, b),
      );
    case 'newest':
      return out.sort(
        (a, b) =>
          // Карточка без даты попадания в каталог не может быть «новинкой».
          seenOf(b.product).localeCompare(seenOf(a.product)) || byScoreThenId(a, b),
      );
    case 'brand':
      return out.sort(
        (a, b) =>
          a.product.b.localeCompare(b.product.b) ||
          a.product.n.localeCompare(b.product.n) ||
          a.product.i.localeCompare(b.product.i),
      );
    default:
      return results;
  }
}
