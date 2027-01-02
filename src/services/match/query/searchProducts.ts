/**
 * searchProducts.ts — поиск по каталогу «Мэтча» по разобранной строке запроса.
 *
 * ОТЛИЧИЕ ОТ курастного подбора: quick-ранжирование (faceRanking) перебирает
 * только сверенный с первоисточниками набор, и по-прежнему решает, что ставить
 * в шаги рутины. Поиск честно идёт по ВСЕМУ каталогу, иначе «умывалка Mamonde»
 * возвращала бы пустоту при 12 кура-позициях. Поэтому набранная в строке цель —
 * это скоринг и пометки карточки, а не медицинский допуск.
 *
 * Два режима строгости цели (goal) — осознанные:
 *  • текст запроса (strictGoals=false): «сыворотка от прыщей» не должно превращать
 *    запрос в пустой экран из-за одного лишнего слова — цель только ранжирует;
 *  • нажатый чип/пилюля (strictGoals=true): явное действие пользователя — фильтр,
 *    и он обязан фильтровать («нажал антиэйдж — покажи средства с антиэйдж-доказательством»).
 *
 * Что никогда не ослабляется: аллергии профиля, беременность, декоративная
 * косметика, порог качества, а также сам названный бренд. Что ослабляется по
 * очереди и ОБЯЗАТЕЛЬНО сообщает об этом: трейты → активы → класс цены →
 * страна → категория (с названным брендом категория снимается первой — «у бренда
 * нет такой категории» обычная ситуация).
 */
import type { GoalResult } from '../goalEngine';
import { QUALITY_GATE } from '../goalEngine';
import { allergyBlocked } from '../faceRanking';
import { typicalPrice } from '../priceGuide';
import { exfoliantKind, onShelf } from '../shelves';
import type { MatchProduct, MatchProfileContext } from '../types';
import type { FaceGoal, MatchGoalId, RetailOffer } from '../faceTypes';
import { isHairGoal } from '../faceTypes';
import { getGoal } from '../../../data/match-goals';
import { isNonCareProduct, type MatchCategoryId } from '../productsCompile';
import { brandOriginOf, originMatchesRegion } from './brandOrigin';
import { brandFamilyMatches, termSearchVariants, type MatchQueryFacets } from './parseMatchQuery';

/** «Смывает макияж» — признак в названии/составе, а не категория каталога. */
const MAKEUP_REMOVER_RE =
  /micell|мицелл|makeup|make up|maquill|demaqu|cleansing oil|cleansing balm|cleansing water|cleansing gel|cleansing foam|remover|сняти.{0,12}макияж|смывк|гидрофильн/i;

/** Цель → теги bestFor (`cf`), которые её подтверждают в кура-необходимом каталоге. */
const GOAL_TO_CF: Record<FaceGoal, string[]> = {
  basic: ['daily', 'barrier'],
  dryness: ['dry', 'dehydrated', 'very dry', 'moistur', 'hydrating'],
  breakouts: ['acne', 'blemish', 'breakout', 'anti-bacterial'],
  // Чёрные точки — это кератолитики и «поры», а не «жирная кожа» вообще:
  // `oily`/`sebum` отсюда убраны, иначе две разные цели отвечали одним списком
  // (аудит фиксировал это как SAME_ANSWER cream/toner: blackheads = shine).
  blackheads: ['blackheads', 'pores', 'exfoliating'],
  // Жирный блеск — себум и матирование: признак `oily` в каталоге есть у 257
  // карточек, то есть цель закрывается данными, а не выдумывается.
  shine: ['oily'],
  redness: ['redness', 'sensitive', 'soothing', 'rosacea', 'calming'],
  marks: ['pigmentation', 'dark spots', 'dull', 'dullness', 'brightening', 'uneven tone'],
  lines: ['aging', 'wrinkles', 'fine lines', 'firming', 'mature', 'expression lines'],
  sun: ['sun', 'uv', 'spf'],
};

export type RelaxableFacet =
  | 'traits'
  | 'ingredients'
  | 'priceClass'
  | 'origin'
  | 'category'
  /** Шаг для волос (`hc`): «маска» и «шампунь» — разные ответы, а не «hair». */
  | 'hairSub'
  /** Подраздел «Скрабов и кислот». */
  | 'exfoliant'
  /** Назначение «для кожи вокруг глаз» (`eye`): обычный крем для лица не
   *  отвечает запросу про глаза, даже если категория совпадает. */
  | 'eyeOnly'
  /**
   * Марка. Снимается последней и только когда карточек не осталось вовсе:
   * догадка о бренде обязана иметь выход, иначе опечатка в названии марки
   * («syoss» при трёх карточках ниже порога) превращалась в пустой экран без
   * единого объяснения.
   */
  | 'brand';

/**
 * Сколько карточек показывает экран поиска: счётчики уточнений обязаны это учитывать.
 *
 * Прежние 30 были не «умным дозированием», а следствием того, что дальше список
 * никто не листал: при 1427 карточках в каталоге человек видел 30 и зацикливался
 * на них (фидбек 13.10.2026: «постоянно выдаёт одно и то же, хотя качественных
 * средств сотни»). Теперь потолок — 240, а экран выдаёт их порциями.
 */
export const SEARCH_DISPLAY_CAP = 240;

/**
 * Сколько верхних карточек пересеивается ради разнообразия. Ниже этого списка
 * человек листает долго, и перестановка там уже не меняет впечатления, а стоит
 * дороже (перебор O(n²)).
 */
const DIVERSIFY_HEAD = 60;

/** Сколько баллов «годности» весит личная поправка: шкала самой годности около 11. */
const PERSONAL_WEIGHT = 3;

export interface SearchOutcome {
  facets: MatchQueryFacets;
  /** Полное совпадение со всеми применёнными фильтрами. */
  results: GoalResult[];
  /** Прошли всё, кроме страны: её происхождение мы подтвердить не можем. */
  unverified: GoalResult[];
  /** Что пришлось снять, чтобы выдача не стала пустой. */
  relaxed: RelaxableFacet[];
  /** Текстовые слова запроса, которые не встретились ни в одной карточке. */
  unmatchedTerms: string[];
  /** Сколько карточек отсеяно безопасностью (а не отсутствием совпадений). */
  safetyExcluded: number;
  scanned: number;
  /** Сколько средств подошло всего: список показывает не больше `limit`. */
  total: number;
}

/** Карточка со скором — общий формат поиска и «похожих/в пару». */
export interface Scored {
  product: MatchProduct;
  /** Итог: `relevance + bonus`. Остаётся числом, которым живут «похожие», ссылки и тесты. */
  score: number;
  /**
   * Насколько карточка соответствует ЗАПРОСУ (марка, полка, активы, цель,
   * класс цены, слова в тексте) — без примеси качества и востребованности.
   */
  relevance: number;
  /** Насколько карточка годная как средство: гигиена формулы, востребованность, кураст. */
  bonus: number;
  /** Поправка под человека: что ему близко и что он уже видел. */
  personal?: number;
  matched: string[];
  /** В поиске — подтверждённые цели (MatchGoalId), в «похожих» — теги bestFor. */
  matchedConcerns: string[];
  matchedTraits: string[];
  originVerified: boolean;
  signals: number;
  hits: number;
}

/** Результат жёсткой проверки: прошла ли + чем именно (нужно для объяснений). */
export interface HardMatch {
  pass: boolean;
  actives: string[];
  traits: string[];
  /** Подтверждённые цели — лица или волос (см. supportsGoal). */
  concerns: MatchGoalId[];
  originVerified: boolean;
}

const matchesCategory = (p: MatchProduct, cat: MatchCategoryId | undefined): boolean =>
  cat === undefined || onShelf(p, cat);

/**
 * Бытовое имя актива → формы, которыми он записан в составе. «Витамин С» — это
 * аскорбиновая кислота и её производные; буквально «vitamin c» в INCI не пишут,
 * поэтому условие не выполнялось ни у кого и молча снималось.
 */
const ACTIVE_FAMILIES: Record<string, RegExp> = {
  'vitamin c': /\bascorb(?:ic|yl|ate)/,
  'vitamin e': /\btocopher(?:ol|yl)/,
  'vitamin a': /\bretin(?:ol|al|yl)|\bretinoate\b/,
  peptides: /\b(?:oligo|di|tri|tetra|penta|hexa|hepta|octa|nona|deca)?peptide/,
  ceramides: /\bceramide\b/,
};

/** Все написания компонента с его карточки: «sodium hyaluronate» — это ещё девять имён. */
const KNOWN_FORMS = new Map<string, ReadonlySet<string>>();
export const rememberActiveForms = (id: string, names: readonly string[]): void => {
  KNOWN_FORMS.set(id, new Set(names));
};

function hasActives(p: MatchProduct, ingredients: string[]): string[] {
  if (ingredients.length === 0) return [];
  const ci = p.ci;
  return ingredients.filter((want) => {
    const family = ACTIVE_FAMILIES[want];
    const forms = KNOWN_FORMS.get(want);
    return ci.some((name) =>
      family ? family.test(name) : forms?.has(name) || name.includes(want),
    );
  });
}

function cfHits(p: MatchProduct, goals: MatchGoalId[]): string[] {
  if (!p.cf || goals.length === 0) return [];
  const table = GOAL_TO_CF as Record<string, string[]>;
  const needles = goals.flatMap((g) => table[g] ?? []);
  return p.cf.filter((tag) => needles.some((needle) => tag.toLowerCase().includes(needle)));
}

/**
 * Какие курированные маркеры цели ухода за волосами реально есть в составе
 * карточки. Список тот же, по которому ранжирует анкета (GOALS.markers в
 * match-goals.ts): если бы текстовый поиск считал соответствие сам, две
 * поверхности отвечали бы по-разному, а «шампунь от перхоти» мог бы
 * подтвердить цель у средства без противогрибковых активов.
 *
 * Сравнение точное (без подстрок): лучше не подтвердить цель, чем приписать
 * товару несуществующее свойство.
 */
export function hairGoalMarkerHits(p: MatchProduct, goal: string): string[] {
  if (!isHairGoal(goal)) return [];
  const markers = getGoal(goal)?.markers ?? [];
  if (markers.length === 0) return [];
  return markers.filter((marker) => p.ci.includes(marker));
}

/** Подтверждает ли карточка цель: кура support, маркеры волос или тег bestFor. */
const goalAnswers = new WeakMap<MatchProduct, Map<string, boolean>>();

/** Работает ли средство на цель. Карточка не меняется, поэтому ответ помним. */
export function supportsGoal(p: MatchProduct, goal: MatchGoalId): boolean {
  let answers = goalAnswers.get(p);
  if (!answers) goalAnswers.set(p, (answers = new Map()));
  let answer = answers.get(goal);
  if (answer === undefined) answers.set(goal, (answer = checkGoal(p, goal)));
  return answer;
}

function checkGoal(p: MatchProduct, goal: MatchGoalId): boolean {
  if (p.face?.support.some((s) => s.goal === goal)) return true;
  if (hairGoalMarkerHits(p, goal).length > 0) return true;
  return cfHits(p, [goal]).length > 0;
}

function textHit(p: MatchProduct, term: string): boolean {
  return textWeight(p, term) > 0;
}

/**
 * Вес совпадения слова запроса с карточкой: бренд важнее названия, название
 * важнее тега, тег важнее актива.
 *
 * Прежний `textHit` искал подстроку по склеенной строке «бренд название состав
 * теги» и давал за любое совпадение одинаковые +6. Из-за этого «увлажняющий» в
 * составе чужого средства тянуло карточку так же, как слово в её названии, а
 * редкий бренд спорил с обычным текстом этикетки.
 */
export function textWeight(p: MatchProduct, term: string): number {
  const variants = termSearchVariants(term);
  const has = (field: string) => variants.some((variant) => field.includes(variant));
  if (has(p.b.toLowerCase())) return 3;
  if (has(p.n.toLowerCase())) return 2;
  if ((p.cf ?? []).some((tag) => has(tag.toLowerCase()))) return 1;
  if (p.ci.some((inci) => has(inci))) return 0.5;
  return 0;
}

/**
 * Цена товара, если она нам известна (кура-оффер), иначе undefined.
 *
 * НЕ для UI: цифру мы видели у 14 карточек из 1427, и показывать её выборочно
 * — значит врать про остальные (фидбек 13.10.2026). Помощник остался внутренним:
 * на нём считается востребованность (dem) и курастный ранжировщик `faceRanking`.
 */
export function knownPrice(p: MatchProduct): number | undefined {
  const offers = p.face?.offers ?? [];
  const prices = offers
    .map((o) => o.price?.value)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  return prices.length ? Math.min(...prices) : undefined;
}

/**
 * Оффер, который лёг в доказательную часть карточки: самый дешёвый из известных.
 * Тот же критерий, что у `knownPrice` — иначе подпись рейтинга и внутреннего
 * расчёта выгоды смотрели бы в разные предложения.
 *
 * Нарочно НЕ требует свежести цены: протухшее наблюдение — это помеченный факт
 * (`FaceEvidence` печатает дату наблюдения у оценки), а не исчезнувшее средство.
 * Раньше строгость была убийственной: все 12 курастных позиций имели цены старше
 * семидневного коридора, и «подобрать за меня» честно отвечал пустотой.
 *
 * В интерфейсе цифры этого оффера больше нет — он участвует только в
 * востребованности (`dem`) и в курастном ранжировщике.
 */
export function cheapestOffer(p: MatchProduct): RetailOffer | undefined {
  const offers = p.face?.offers ?? [];
  if (!offers.length) return undefined;
  return [...offers].sort(
    (a, b) =>
      (a.price?.value ?? Number.POSITIVE_INFINITY) - (b.price?.value ?? Number.POSITIVE_INFINITY) ||
      a.retailer.localeCompare(b.retailer),
  )[0];
}

/**
 * Кура-причина в карточке обязана относиться к запрошенной цели: support[0]
 * у многоцелевого средства — это «базовое увлажнение», и показывать её вместо
 * ответа на «постакне» значит объяснять не то, за что карточку подняли.
 */
function pickSupport(face: NonNullable<MatchProduct['face']>, goal?: MatchGoalId) {
  const fallback = {
    goal: 'basic' as const,
    level: 'supporting' as const,
    basis: 'formula' as const,
    sources: [],
    reason: { en: '', ru: '' },
  };
  if (!goal) return face.support[0] ?? fallback;
  const direct = face.support.find((s) => s.goal === goal && s.level === 'direct');
  return direct ?? face.support.find((s) => s.goal === goal) ?? face.support[0] ?? fallback;
}

/**
 * Единственный источник правды о жёстких фильтрах. Его же использует подсчёт
 * вариантов уточнения (refineQuery), поэтому «пилюля обещает N» и «выдача покажет
 * N» не могут разойтись.
 */
const withinPrice = (p: MatchProduct, facets: MatchQueryFacets): boolean => {
  if (facets.statedBudget != null) return typicalPrice(p) <= facets.statedBudget;
  return facets.priceClass === undefined || p.t <= facets.priceClass;
};

export function hardMatch(
  p: MatchProduct,
  facets: MatchQueryFacets,
  dropped: RelaxableFacet[] = [],
): HardMatch {
  const off = new Set(dropped);
  // Активы и трейты считаем всегда: они нужны и для объяснения карточки,
  // даже когда соответствующий жёсткий фильтр уже снят лестницей.
  const actives = facets.ingredients.length ? hasActives(p, facets.ingredients) : [];
  const traits = facets.traits.filter((t) => p.tr.includes(t));
  const concerns = facets.goals.filter((g) => supportsGoal(p, g));
  const origin = brandOriginOf(p.b);
  const originVerified =
    !facets.origin || off.has('origin') || originMatchesRegion(origin, facets.origin);

  let pass = true;
  // Марка ищется по «семье», а не точным равенством имени: линейки одной марки
  // («Nivea Sun», «Garnier Ultra Doux») записаны в каталоге отдельными значениями.
  if (facets.brand && !off.has('brand') && !brandFamilyMatches(p.b, facets.brand)) pass = false;
  if (!off.has('category') && !matchesCategory(p, facets.category)) pass = false;
  // Названный шаг для волос — такое же требование, как категория: без него
  // «маска для волос» и «шампунь от перхоти» выдавали один и тот же список.
  // Каталог уже фильтрует так же в анкетном подборе (goalEngine: `p.hc !==
  // filters.hairSub`), поэтому две поверхности не разойдутся.
  if (facets.hairSub && !off.has('hairSub') && p.hc !== facets.hairSub) pass = false;
  if (facets.exfoliant && !off.has('exfoliant') && exfoliantKind(p) !== facets.exfoliant)
    pass = false;
  // Зона вокруг глаз — требование к формату, а не пожелание. Без этой проверки
  // «крем для кожи вокруг глаз» выдавал 3 глазных средства из 30 обычных кремов.
  if (facets.eyeOnly && !off.has('eyeOnly') && p.eye !== 1) pass = false;
  if (!off.has('ingredients') && facets.ingredients.length && actives.length === 0) pass = false;
  if (!off.has('traits') && facets.traits.length && traits.length !== facets.traits.length)
    pass = false;
  // Названа сумма — сравниваем с обычной ценой такого средства (см. priceGuide):
  // магазинной цены каталог не знает. Без суммы остаётся класс марки.
  if (!off.has('priceClass') && !withinPrice(p, facets)) pass = false;
  if (!off.has('origin') && facets.origin && origin && !originMatchesRegion(origin, facets.origin))
    pass = false;
  if (facets.makeupRemover && !MAKEUP_REMOVER_RE.test(`${p.n} ${p.ci.join(' ')}`)) pass = false;
  // Явно выбранная цель — требование, а не пожелание (см. шапку модуля).
  if (facets.explicit.includes('goals') && facets.goals.length && concerns.length === 0)
    pass = false;

  return { pass, actives, traits, concerns, originVerified };
}

/** Только булев ответ жёсткой проверки — то же, чем считается число в уточнениях. */
export function passesHardFilters(
  p: MatchProduct,
  facets: MatchQueryFacets,
  dropped: RelaxableFacet[] = [],
): boolean {
  return hardMatch(p, facets, dropped).pass;
}

function scoreOne(p: MatchProduct, facets: MatchQueryFacets, hard: HardMatch): Scored {
  const matched: string[] = [...hard.actives, ...hard.traits];
  let hits = 0;
  let signals = 0;
  let score = 0;

  if (facets.brand) score += 40;
  if (facets.category && matchesCategory(p, facets.category)) score += 25;
  signals += facets.brand ? 1 : 0;
  signals += facets.category ? 1 : 0;
  hits += facets.brand ? 1 : 0;
  hits += facets.category && matchesCategory(p, facets.category) ? 1 : 0;

  // Подтип волоса — отдельный сигнал: когда лестница сняла фильтр (напр. с
  // названным брендом), правильный шаг всё равно обязан быть выше чужого.
  if (facets.hairSub) {
    signals += 1;
    if (p.hc === facets.hairSub) {
      score += 18;
      hits += 1;
      matched.push(`hc:${facets.hairSub}`);
    }
  }
  // Глазная зона — тот же вес, что шаг волос, но в `matched` не попадает:
  // карточка показывает требование отдельным чипом, а в строке про активы оно
  // было бы дублем (см. matchedTokenLabel).
  if (facets.eyeOnly) {
    signals += 1;
    if (p.eye === 1) {
      score += 18;
      hits += 1;
    }
  }
  if (facets.ingredients.length) {
    score += 14 * hard.actives.length;
    signals += facets.ingredients.length;
    hits += hard.actives.length;
  }
  if (facets.traits.length) {
    score += 8 * hard.traits.length;
    signals += facets.traits.length;
    hits += hard.traits.length;
  }
  if (facets.priceClass !== undefined) {
    // Жёсткий фильтр уже не пустил дороже выбранного класса; в ранжировании это
    // работает как «чем доступнее — тем выше», чтобы «не дороже среднего» не
    // превращалось в случайный срез по люксу.
    score += 4 + 2 * (facets.priceClass - p.t);
    signals += 1;
    hits += 1;
  }
  if (facets.origin) {
    const origin = brandOriginOf(p.b);
    if (origin && originMatchesRegion(origin, facets.origin)) {
      score += 14;
      signals += 1;
      hits += 1;
    }
    // Страну не подтвердить — не отбрасываем, но и не считаем совпадением:
    // такая карточка попадёт в отдельную корзину `unverified`.
  }
  if (hard.concerns.length) {
    // OR по целям (см. refineQuery): подтверждение любой цели даёт базу,
    // а число подтверждений поднимает карточку выше — нажатая цель всплывает.
    score += 10 + 2 * Math.min(3, hard.concerns.length);
    signals += Math.max(1, facets.goals.length);
    hits += 1;
  } else if (facets.goals.length) {
    signals += Math.max(1, facets.goals.length);
  }
  if (facets.makeupRemover) {
    score += 12;
    signals += 1;
    hits += 1;
  }
  const termWeights = facets.textTerms.map((t) => textWeight(p, t)).filter((w) => w > 0);
  score += 4 * termWeights.reduce((sum, w) => sum + w, 0);
  if (!facets.brand && !facets.category && termWeights.length > 0) score += 10;
  signals += facets.textTerms.length;
  hits += termWeights.length;

  if (facets.tierHint === 'low' && p.t <= 1) score += 6;
  if (facets.tierHint === 'high' && p.t >= 2) score += 6;
  if (facets.reactive === 'yes') {
    const calm = ['no-fragrance', 'no-alcohol'].filter((t) => p.tr.includes(t));
    score += 4 * calm.length;
    matched.push(...calm.filter((t) => !matched.includes(t)));
  }
  if (facets.comfort && p.face?.comfort.includes(facets.comfort)) score += 6;

  /* Санскрин на полке крема — не «не тот товар», а товар с другим назначением.
     Если человек просит уход (цель названа или полка не «spf»), он получает
     увлажняющий крем, а не солнцезащитку: без этого штрафа «Crème Solaire SPF 30»
     и «Cien sun kid 50SPF» стояли в верху ответа на «крем для атопичной кожи»,
     потому что их cf подтверждают и сухость, и чувствительность. Штраф
     умеренный: средство с защитой остаётся в ответе, но ниже по существу. */
  const isSunCard = p.c.includes('spf') || p.spf != null;
  if (isSunCard && facets.category && facets.category !== 'spf' && !facets.goals.includes('sun'))
    score -= 10;

  // Бонус «годности» отделён от релевантности и НЕ смешивается с ней в одно
  // число. Раньше `(p.q ?? 60)/25 + demandOf(p)/60 + (p.face ? 6 : 0)` давали до
  // ~10 баллов поверх скорых совпадений, а шаг текстового веса — 4: то есть
  // карточка, подошедшая хуже, могла перепрыгнуть ту, что подошла лучше, просто
  // потому что она популярнее. Теперь порядок такой: сначала слой соответствия
  // запросу, а уже внутри него — востребованность и качество (см. `byScore`).
  const bonus = (p.q ?? 60) / 25 + demandOf(p) / 60 + (p.face ? 6 : 0);

  return {
    product: p,
    score: score + bonus,
    relevance: score,
    bonus,
    matched: [...new Set(matched)],
    matchedConcerns: hard.concerns,
    matchedTraits: hard.traits,
    originVerified: hard.originVerified,
    signals,
    hits,
  };
}

/**
 * Честный дифференцированный процент совпадения (15..99%):
 * вместо плоского `hits / signals * 100`, который выдавал «100% совпадение»
 * десяти сывороткам подряд при одном фильтре категории, итоговый % монотонно
 * следует тем же двум осям, что и ранжирование `byScore`:
 *  • совпадение с критериями запроса `hits / signals` (55%);
 *  • итоговый `bonus` формулы (гигиена `q`, спрос `dem`, кураст `face`, 40%).
 * Это исключает перевёртыши («#1 = 75%» выше «#3 = 82%») и не присваивает
 * непроверенным карточкам каталога ложные «100%».
 */
export function computeMatchPercent(s: Scored): number {
  if (s.signals === 0) return 0;
  const queryRatio = Math.min(s.hits, s.signals) / s.signals;
  // Максимальный bonus: q=100 (+4.0) + dem=100 (+1.67) + curated face (+6.0) ≈ 11.67.
  const bonusNorm = Math.max(0, Math.min(1, s.bonus / 11.67));
  const raw = queryRatio * 55 + bonusNorm * 40;
  return Math.max(15, Math.min(99, Math.round(raw)));
}

/** Scored → GoalResult: переиспользуем карточку результатов Match без правок UI. */
export function toGoalResult(s: Scored, requestedGoals: MatchGoalId[] = []): GoalResult {
  const percent = computeMatchPercent(s);
  // Объяснение берём по цели, которую подтвердила ИМЕННО эта карточка. В
  // «похожих средствах» запрошенных целей нет, и matchedConcerns там хранят
  // теги bestFor — для них остаётся первое кура-объяснение.
  const goal = requestedGoals.find((g) => (s.matchedConcerns as string[]).includes(g));
  return {
    product: s.product,
    face: s.product.face
      ? {
          support: pickSupport(s.product.face, goal ?? requestedGoals[0]),
          offer: cheapestOffer(s.product),
          status: 'eligible',
          components: {
            fit: Math.round(s.score),
            tolerance: 0,
            value: 0,
            popularity: 0,
            retailer: 0,
          },
        }
      : undefined,
    score: Math.round(s.score * 100) / 100,
    percent,
    matchedMarkers: s.hits,
    totalSignals: s.signals,
    matched: s.matched,
    matchedTraits: s.matchedTraits,
    matchedConcerns: s.matchedConcerns,
  };
}

/**
 * Порядок: сначала слой соответствия запросу, затем «годность» (качество +
 * востребованность + кураст), затем хэш подписи запроса (см. `hashKey`).
 * Экспорт сохранён: на этом же порядке стоят тесты и «похожие средства».
 *
 * Сортировка по «востребованности» как отдельный режим при этом НЕ меняется:
 * там `dem` — единственный критерий, а не второй слой.
 */
export const byScore = (a: Scored, b: Scored): number =>
  b.relevance - a.relevance ||
  b.bonus + (b.personal ?? 0) - (a.bonus + (a.personal ?? 0)) ||
  b.score - a.score ||
  (b.product.q ?? 0) - (a.product.q ?? 0) ||
  demandOf(b.product) - demandOf(a.product) ||
  a.product.i.localeCompare(b.product.i);

/** Востребованность карточки: новый `dem`, а до его расчёта — прежний `pop`. */
export const demandOf = (p: MatchProduct): number => p.dem ?? p.pop ?? 0;

/**
 * Стабильный 32-битный хэш (FNV-1a).
 *
 * Нужен ровно для одного: прежний tie-break «по id каталога» означал, что при
 * равных скорах человек ВСЕГДА получал одних и тех же 10 карточек на любом
 * запросе (замер: у 936 из 1413 одинаковый `pop`). Хэш от «подпись запроса + id»
 * даёт разный, но детерминированный порядок для разных запросов и тот же
 * порядок для одинакового — расшаренная ссылка обязана возвращать ровно тот же
 * экран, включая порядок.
 */
export function hashKey(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Подпись ответа: всё, что определило набор и скоры, кроме сортировки и
 * снятых фильтров. Два одинаковых запроса обязаны дать одну и ту же ротацию.
 */
export function querySignature(f: MatchQueryFacets): string {
  return [
    f.raw.trim().toLowerCase(),
    f.category ?? '',
    f.hairSub ?? '',
    f.exfoliant ?? '',
    f.brand ?? '',
    f.origin ?? '',
    [...f.goals].sort().join(','),
    [...f.traits].sort().join(','),
    [...f.ingredients].sort().join(','),
    f.priceClass ?? '',
    f.statedBudget ?? '',
    f.eyeOnly ? 'eye' : '',
    f.makeupRemover ? 'mk' : '',
  ].join('|');
}

/**
 * Сходство двух карточек для «не показывать рядом одинаковое».
 * Та же марка — сильнее всего; тот же набор полок и тот же набор cf-тегов —
 * слабее, но тоже повтор: «десять кремов Garnier с глиной» и «десять одинаковых
 * по задачам средств» читаются человеком как «выдача кончилась».
 */
function similarity(a: MatchProduct, b: MatchProduct): number {
  let s = 0;
  if (a.b.toLowerCase() === b.b.toLowerCase()) s += 0.6;
  if (a.c.join(',') === b.c.join(',')) s += 0.2;
  const cfA = [...(a.cf ?? [])].sort().join('|');
  const cfB = [...(b.cf ?? [])].sort().join('|');
  if (cfA && cfA === cfB) s += 0.2;
  return Math.min(1, s);
}

/**
 * Пересборка верхнего окна ради разнообразия (MMR-lite, жадно).
 *
 * Раньше список был строго по скору, и на «крем для лица» первыми шли 10
 * карточек двух-трёх марок с близкими скорами: человек видел повтор и делал
 * вывод, что каталог пуст. Жадный отбор штрафует похожесть на только что
 * выставленные карточки, не трогая само ранжирование: скор по-прежнему решает
 * всё, а разнообразие лишь меняет местами одинаково сильных кандидатов.
 *
 * Для запроса про одну марку пересборка выключается: там повтор бренда и есть
 * ответ.
 */
export function diversify(
  scored: Scored[],
  opts: { window?: number; lambda?: number } = {},
): Scored[] {
  const window = opts.window ?? 12;
  const lambda = opts.lambda ?? 14;
  const pool = scored.map((s) => ({
    s,
    pct: computeMatchPercent({ ...s, bonus: s.bonus + (s.personal ?? 0) }),
  }));
  const out: Scored[] = [];
  while (pool.length > 0) {
    let maxPct = -1;
    for (const item of pool) {
      if (item.pct > maxPct) maxPct = item.pct;
    }
    let pick = -1;
    let bestRank = Number.NEGATIVE_INFINITY;
    const recent = out.slice(-window);
    for (let i = 0; i < pool.length; i++) {
      const candidate = pool[i];
      if (candidate.pct < maxPct) continue;
      let penalty = 0;
      for (const placed of recent) penalty += similarity(candidate.s.product, placed.product);
      const rank = candidate.s.score + (candidate.s.personal ?? 0) - lambda * penalty;
      if (rank > bestRank + 1e-9) {
        bestRank = rank;
        pick = i;
      }
    }
    out.push(pool.splice(pick >= 0 ? pick : 0, 1)[0].s);
  }
  return out;
}

/**
 * Порядок снятия фильтров, когда совпадений нет. Без бренда снимаем сначала
 * пожелания (трейты), потом активы, класс цены, страну, затем подтип волоса и
 * только в конце категорию: снять «маску» ради «любого волоса» честнее, чем
 * снять категорию ради чужого органа. С названным брендом — наоборот: категория
 * у бренда вполне может отсутствовать («у Mamonde нет умывалок»), и снять её
 * честнее, чем молча снять пожелания.
 *
 * Марка замыкает оба порядка: раньше она не снималась вообще, и любое слово,
 * которое догадка ошибочно приняла за бренд, означало пустой экран.
 */
export function ladderFor(facets: MatchQueryFacets): RelaxableFacet[] {
  // Зона вокруг глаз снимается последней из «форматных» требований: молча
  // подменить глазное средство обычным кремом для лица — самый обидный вид
  // «мы не нашли, вот похожее». Пожелания («без …»), активы и класс цены уходят
  // раньше.
  return facets.brand
    ? [
        'hairSub',
        'exfoliant',
        'category',
        'eyeOnly',
        'origin',
        'priceClass',
        'ingredients',
        'traits',
        'brand',
      ]
    : [
        'traits',
        'ingredients',
        'priceClass',
        'origin',
        'hairSub',
        'exfoliant',
        'category',
        'eyeOnly',
        'brand',
      ];
}

/** Явно выбранный пользователем фильтр не снимаем молча: он и есть запрос. */
const userChosen = (facets: MatchQueryFacets): Set<RelaxableFacet> =>
  new Set<RelaxableFacet>([
    ...(facets.brand ? ['brand' as const] : []),
    ...(facets.traits.length ? ['traits' as const] : []),
    ...(facets.ingredients.length ? ['ingredients' as const] : []),
    ...(facets.priceClass !== undefined ? ['priceClass' as const] : []),
    ...(facets.origin ? ['origin' as const] : []),
    ...(facets.category ? ['category' as const] : []),
    ...(facets.hairSub ? ['hairSub' as const] : []),
    ...(facets.exfoliant ? ['exfoliant' as const] : []),
    ...(facets.eyeOnly ? ['eyeOnly' as const] : []),
  ]);

/**
 * «Можно показать в подборе»: безопасность профиля (аллергии, беременность),
 * отсутствие декоративной косметики, реальное наличие и порог качества.
 * Одно место на поиск, «похожие средства», шаги рутины и уточнения, чтобы эти
 * списки никогда не расходились.
 *
 * Порог качества отключается явно (`qualityGate: false`): он описывает политику
 * ПОДБОРА («не советуем сомнительное»), а не право карточки существовать в
 * ответе на конкретный запрос.
 */
export function recommendable(
  products: MatchProduct[],
  profile: MatchProfileContext,
  wantPregnancySafe = false,
  opts: { qualityGate?: boolean } = {},
): { eligible: MatchProduct[]; safetyExcluded: number } {
  const preg = wantPregnancySafe || profile.pregnancy;
  const gate = opts.qualityGate !== false;
  let safetyExcluded = 0;
  const eligible = products.filter((p) => {
    // Декоративная косметика и ароматы попадают в уходовые категории каталога
    // из-за слов в названии («cream shadow stick» → cream, «…Essence … Parfum»
    // → serum) — в подборе ухода их быть не должно.
    if (isNonCareProduct(p)) return false;
    if (allergyBlocked(p, profile.allergies)) {
      safetyExcluded++;
      return false;
    }
    if (preg && (p.p === 1 || p.face?.pregnancy === 'avoid')) {
      safetyExcluded++;
      return false;
    }
    if (gate && !p.face && (p.q ?? 0) < QUALITY_GATE) return false;
    // «Нет в наличии» — факт, а не устаревшая цифра: свежесть цены прощает,
    // отсутствие — нет. Снимается только та карточка, про наличие которой мы
    // знаем достоверно и у которой НИ ОДИН оффер не in_stock; 1411 карточек без
    // офферов остаются в выдаче (правило наследует решение `cheapestOffer`).
    const offers = p.face?.offers ?? [];
    if (
      offers.length > 0 &&
      !offers.some((o) => o.stock?.value === 'in_stock') &&
      offers.some((o) => o.stock?.value === 'out_of_stock')
    ) {
      return false;
    }
    return true;
  });
  return { eligible, safetyExcluded };
}

/**
 * Набор, по которому живёт выдача поиска: безопасность всегда, порог качества —
 * только когда человек просит «подбери», а не «покажи конкретное».
 *
 * Замер на живом каталоге: `q` — это гигиена формулы (отдушка, спирт,
 * комедогенность), и из-за него марку было невозможно НАЙТИ: у «Syoss» 4
 * карточки, 3 ниже порога → «syoss» отвечал пустотой, «Nivea» показывал 20 из
 * 74, «Garnier» — 36 из 70. Искать-то средство человек не переставал.
 * Ранжирование при этом опускает такие карточки вниз, а не прячет.
 *
 * Один помощник на `searchProducts` и на панель уточнений: иначе «пилюля
 * обещает N» и «выдача покажет N» снова разойдутся.
 */
export function searchEligible(
  products: MatchProduct[],
  profile: MatchProfileContext,
  facets: MatchQueryFacets,
): { eligible: MatchProduct[]; safetyExcluded: number } {
  const lookingForSomething =
    Boolean(facets.brand) || Boolean(facets.brandGuess) || facets.textTerms.length > 0;
  return recommendable(products, profile, facets.pregnancySafe, {
    qualityGate: !lookingForSomething,
  });
}

/**
 * Ранжирование уже отобранной безопасностью выборки. Отдельная функция, потому
 * что уточнения считают варианты на том же `eligible`, не повторяя фильтр.
 */
export function rankWithin(
  eligible: MatchProduct[],
  facets: MatchQueryFacets,
  personal?: MatchProfileContext['personal'],
): { scored: Scored[]; relaxed: RelaxableFacet[] } {
  // Лестница снятия не трогает то, что человек включил сам: иначе чип,
  // нажатый секунду назад, молча исчезал бы из запроса. `explicit` перечисляет
  // такие фасеты — пилюли выдачи и требования шага рутины (полка шага и
  // названная в его строке марка).
  const explicit = new Set<string>(facets.explicit);
  const ladder = ladderFor(facets).filter((f) => !explicit.has(f));
  const present = userChosen(facets);
  // Порядок равных скоров зависит от подписи запроса (см. `hashKey`): один и тот
  // же запрос обязан давать одну и ту же выдачу (ссылка — обещание того же
  // экрана), а разные запросы — разные, иначе человек годами видит одних и тех
  // же десять карточек.
  const rotation = `${querySignature(facets)}${personal ? `|${personal.seed}` : ''}`;
  const run = (dropped: RelaxableFacet[]) => {
    const out: Scored[] = [];
    for (const p of eligible) {
      const hard = hardMatch(p, facets, dropped);
      if (!hard.pass) continue;
      const scored = scoreOne(p, facets, hard);
      // Вкус и новизна решают только среди одинаково подошедших запросу.
      if (personal) scored.personal = PERSONAL_WEIGHT * personal.weight(p);
      out.push(scored);
    }
    out.sort(
      (a, b) =>
        byScore(a, b) ||
        hashKey(`${rotation}|${a.product.i}`) - hashKey(`${rotation}|${b.product.i}`),
    );
    // Разнообразие — для «подбери», а не для «покажи марку X»: там повтор
    // бренда и есть ответ. И только верхнее окно: переставлять весь список
    // дороже (O(n²)) и бесполезно — его листают медленно.
    if (facets.brand) return out;
    const head = out.slice(0, DIVERSIFY_HEAD);
    return [...diversify(head), ...out.slice(head.length)];
  };

  let dropped: RelaxableFacet[] = [];
  let scored = run(dropped);
  while (scored.length === 0 && dropped.length < ladder.length) {
    dropped = [...dropped, ladder[dropped.length]];
    scored = run(dropped);
  }
  // Сообщаем только о тех фильтрах, которые в запросе действительно были:
  // «сняли класс цены» при запросе без него — обман пользователя.
  return { scored, relaxed: dropped.filter((f) => present.has(f)) };
}

export function searchProducts(
  products: MatchProduct[],
  facets: MatchQueryFacets,
  profile: MatchProfileContext,
  limit = SEARCH_DISPLAY_CAP,
): SearchOutcome {
  const { eligible, safetyExcluded } = searchEligible(products, profile, facets);
  const { scored, relaxed } = rankWithin(eligible, facets, profile.personal);

  const verified = scored.filter((s) => s.originVerified);
  const results = verified.slice(0, limit);
  const unverified = facets.origin ? scored.filter((s) => !s.originVerified).slice(0, limit) : [];
  const unmatchedTerms = facets.textTerms.filter((term) => !eligible.some((p) => textHit(p, term)));

  // Распознано ли в запросе хоть одно ограничение. Без этого «zzzqqq» (и любой
  // текст не про косметику) выдавал ВЕСЬ каталог — 30 карточек с подписью
  // «фильтров не нашли» и «не учли: zzzqqq». Формально честно, но по факту
  // человек видит товары, которых не спрашивал, и не понимает, что ответа нет.
  const facetsRecognized =
    Boolean(facets.brand) ||
    Boolean(facets.category) ||
    Boolean(facets.hairSub) ||
    Boolean(facets.exfoliant) ||
    Boolean(facets.origin) ||
    facets.priceClass !== undefined ||
    facets.goals.length > 0 ||
    facets.traits.length > 0 ||
    facets.ingredients.length > 0 ||
    facets.makeupRemover ||
    facets.eyeOnly ||
    facets.tierHint !== undefined ||
    facets.pregnancySafe ||
    facets.comfort !== undefined ||
    facets.reactive !== undefined;
  // Запрос свёлся к одному тексту, и ни одно слово не совпало ни с одной
  // карточкой — значит честный ответ «ничего не найдено». Пустой экран в UI уже
  // есть (match.search.emptyTitle + панель уточнений как выход).
  // Второе условие — разговорные слова без признаков выбора: «какой-нибудь
  // хороший уход», «посоветуй средство». Разбор такие слова отбрасывает как
  // шум, поэтому `textTerms` пуст: человек получил 30 случайных карточек, хотя
  // спросил не средство, а «что-нибудь». Это не режим просмотра (там строка
  // пустая), а непонятый запрос — отвечать надо честной пустотой с выходом.
  const nothingFound =
    !facetsRecognized &&
    (facets.textTerms.length === 0
      ? facets.raw.trim().length > 0
      : unmatchedTerms.length === facets.textTerms.length);

  return {
    facets,
    results: nothingFound ? [] : results.map((x) => toGoalResult(x, facets.goals)),
    unverified: nothingFound ? [] : unverified.map((x) => toGoalResult(x, facets.goals)),
    relaxed: nothingFound ? [] : relaxed,
    unmatchedTerms,
    safetyExcluded,
    scanned: eligible.length,
    total: nothingFound ? 0 : verified.length,
  };
}

/**
 * Сколько средств покажет поиск при таком выборе — число для кнопки до запуска.
 * Те же проверки, что у выдачи, но без сортировки и без смягчения фильтров: ноль
 * здесь значит «по этим условиям ничего нет», а не «покажем похожее».
 */
export function countMatches(
  products: MatchProduct[],
  facets: MatchQueryFacets,
  profile: MatchProfileContext,
): number {
  return searchEligible(products, profile, facets).eligible.filter((p) => {
    const hard = hardMatch(p, facets);
    return hard.pass && hard.originVerified;
  }).length;
}
