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
 * очереди и ОБЯЗАТЕЛЬНО сообщает об этом: трейты → активы → бюджет → страна →
 * категория (с названным брендом категория снимается первой — «у бренда нет
 * такой категории» обычная ситуация).
 */
import type { GoalResult } from '../goalEngine';
import { QUALITY_GATE } from '../goalEngine';
import { allergyBlocked } from '../faceRanking';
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
  blackheads: ['blackheads', 'pores', 'sebum', 'oily', 'exfoliating'],
  redness: ['redness', 'sensitive', 'soothing', 'rosacea', 'calming'],
  marks: ['pigmentation', 'dark spots', 'dull', 'dullness', 'brightening', 'uneven tone'],
  lines: ['aging', 'wrinkles', 'fine lines', 'firming', 'mature', 'expression lines'],
  sun: ['sun', 'uv', 'spf'],
};

export type RelaxableFacet =
  | 'traits'
  | 'ingredients'
  | 'budget'
  | 'origin'
  | 'category'
  /** Шаг для волос (`hc`): «маска» и «шампунь» — разные ответы, а не «hair». */
  | 'hairSub'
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
 */
export const SEARCH_DISPLAY_CAP = 30;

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
}

/** Карточка со скором — общий формат поиска и «похожих/в пару». */
export interface Scored {
  product: MatchProduct;
  score: number;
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

function matchesCategory(p: MatchProduct, cat: MatchCategoryId | undefined): boolean {
  if (!cat) return true;
  return p.c.includes(cat);
}

function hasActives(p: MatchProduct, ingredients: string[]): string[] {
  if (ingredients.length === 0) return [];
  const ci = p.ci;
  return ingredients.filter(
    (want) => ci.includes(want) || ci.some((n) => n === want || n.includes(want)),
  );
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
export function supportsGoal(p: MatchProduct, goal: MatchGoalId): boolean {
  if (p.face?.support.some((s) => s.goal === goal)) return true;
  if (hairGoalMarkerHits(p, goal).length > 0) return true;
  return cfHits(p, [goal]).length > 0;
}

function textHit(p: MatchProduct, term: string): boolean {
  const hay = `${p.b} ${p.n} ${p.ci.join(' ')} ${(p.cf ?? []).join(' ')}`.toLowerCase();
  // Русская форма ищется и своими переводами: каталог подписан по-английски,
  // и «скраб» без вариантов не встречался бы ни в одной карточке.
  return termSearchVariants(term).some((variant) => hay.includes(variant));
}

/** Цена товара, если она нам известна (кура-оффер), иначе undefined. */
export function knownPrice(p: MatchProduct): number | undefined {
  const offers = p.face?.offers ?? [];
  const prices = offers
    .map((o) => o.price?.value)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  return prices.length ? Math.min(...prices) : undefined;
}

/**
 * Оффер, который человек увидит на полке: самый дешёвый из известных.
 * Тот же критерий, что у `knownPrice` — иначе подпись цены на карточке и
 * фильтр бюджета смотрели бы в разные предложения.
 *
 * Нарочно НЕ требует свежести цены: протухшее наблюдение — это помеченная
 * карточка (`FaceEvidence` сама печатает `match.quick.stale`), а не
 * исчезнувшее средство. Раньше строгость была убийственной: все 12 курастных
 * позиций имели цены старше семидневного коридора, и «подобрать за меня»
 * честно отвечал пустотой.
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
  // Зона вокруг глаз — требование к формату, а не пожелание. Без этой проверки
  // «крем для кожи вокруг глаз» выдавал 3 глазных средства из 30 обычных кремов.
  if (facets.eyeOnly && !off.has('eyeOnly') && p.eye !== 1) pass = false;
  if (!off.has('ingredients') && facets.ingredients.length && actives.length === 0) pass = false;
  if (!off.has('traits') && facets.traits.length && traits.length !== facets.traits.length)
    pass = false;
  if (!off.has('budget') && facets.budget != null) {
    const price = knownPrice(p);
    if (price !== undefined && price > facets.budget) pass = false;
    // Цену мы знаем лишь для кура-карточек: без цены бюджет ограничиваем классом.
    if (price === undefined && facets.tierHint !== 'low' && p.t > 1) pass = false;
  }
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
  if (facets.budget != null) {
    const price = knownPrice(p);
    if (price !== undefined) {
      score += 6;
      hits += 1;
    }
    signals += 1;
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
  const termHits = facets.textTerms.filter((t) => textHit(p, t));
  score += 6 * termHits.length;
  if (!facets.brand && !facets.category && termHits.length > 0) score += 10;
  signals += facets.textTerms.length;
  hits += termHits.length;

  if (facets.tierHint === 'low' && p.t <= 1) score += 6;
  if (facets.tierHint === 'high' && p.t >= 2) score += 6;
  if (facets.reactive === 'yes') {
    const calm = ['no-fragrance', 'no-alcohol'].filter((t) => p.tr.includes(t));
    score += 4 * calm.length;
    matched.push(...calm.filter((t) => !matched.includes(t)));
  }
  if (facets.comfort && p.face?.comfort.includes(facets.comfort)) score += 6;

  // Базовая приемлемость качества: кура-товар проверен вручную, остальные — по
  // внутреннему качеству каталога.
  score += (p.q ?? 60) / 25 + (p.pop ?? 0) / 60;
  if (p.face) score += 6;

  return {
    product: p,
    score,
    matched: [...new Set(matched)],
    matchedConcerns: hard.concerns,
    matchedTraits: hard.traits,
    originVerified: hard.originVerified,
    signals,
    hits,
  };
}

/** Scored → GoalResult: переиспользуем карточку результатов Match без правок UI. */
export function toGoalResult(s: Scored, requestedGoals: MatchGoalId[] = []): GoalResult {
  const percent = s.signals === 0 ? 0 : Math.round((Math.min(s.hits, s.signals) / s.signals) * 100);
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

/** Порядок: скор → качество → популярность → id (детерминированно). */
export const byScore = (a: Scored, b: Scored): number =>
  b.score - a.score ||
  (b.product.q ?? 0) - (a.product.q ?? 0) ||
  (b.product.pop ?? 0) - (a.product.pop ?? 0) ||
  a.product.i.localeCompare(b.product.i);

/**
 * Порядок снятия фильтров, когда совпадений нет. Без бренда снимаем сначала
 * пожелания (трейты), потом активы, бюджет, страну, затем подтип волоса и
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
  // «мы не нашли, вот похожее». Пожелания («без …»), активы и бюджет уходят
  // раньше.
  return facets.brand
    ? ['hairSub', 'category', 'eyeOnly', 'origin', 'budget', 'ingredients', 'traits', 'brand']
    : ['traits', 'ingredients', 'budget', 'origin', 'hairSub', 'category', 'eyeOnly', 'brand'];
}

/** Явно выбранный пользователем фильтр не снимаем молча: он и есть запрос. */
const userChosen = (facets: MatchQueryFacets): Set<RelaxableFacet> =>
  new Set<RelaxableFacet>([
    ...(facets.brand ? ['brand' as const] : []),
    ...(facets.traits.length ? ['traits' as const] : []),
    ...(facets.ingredients.length ? ['ingredients' as const] : []),
    ...(facets.budget != null ? ['budget' as const] : []),
    ...(facets.origin ? ['origin' as const] : []),
    ...(facets.category ? ['category' as const] : []),
    ...(facets.hairSub ? ['hairSub' as const] : []),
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
): { scored: Scored[]; relaxed: RelaxableFacet[] } {
  // Лестница снятия не трогает то, что пользователь включил сам: иначе чип,
  // нажатый секунду назад, молча исчезал бы из запроса. Сравнение через Set:
  // `explicit` перечисляет фасеты, включённые нажатием, а `hairSub` пока
  // приходит только из текста и пилюли уточнения не имеет.
  const explicit = new Set<string>(facets.explicit);
  const ladder = ladderFor(facets).filter((f) => !explicit.has(f));
  const present = userChosen(facets);
  const run = (dropped: RelaxableFacet[]) => {
    const out: Scored[] = [];
    for (const p of eligible) {
      const hard = hardMatch(p, facets, dropped);
      if (!hard.pass) continue;
      out.push(scoreOne(p, facets, hard));
    }
    return out.sort(byScore);
  };

  let dropped: RelaxableFacet[] = [];
  let scored = run(dropped);
  while (scored.length === 0 && dropped.length < ladder.length) {
    dropped = [...dropped, ladder[dropped.length]];
    scored = run(dropped);
  }
  // Сообщаем только о тех фильтрах, которые в запросе действительно были:
  // «сняли бюджет» при запросе без бюджета — обман пользователя.
  return { scored, relaxed: dropped.filter((f) => present.has(f)) };
}

export function searchProducts(
  products: MatchProduct[],
  facets: MatchQueryFacets,
  profile: MatchProfileContext,
  limit = SEARCH_DISPLAY_CAP,
): SearchOutcome {
  const { eligible, safetyExcluded } = searchEligible(products, profile, facets);
  const { scored, relaxed } = rankWithin(eligible, facets);

  const results = scored.filter((s) => s.originVerified).slice(0, limit);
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
    Boolean(facets.origin) ||
    facets.budget != null ||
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
  };
}
