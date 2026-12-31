/**
 * routineProducts.ts — выбор средств для рутины (движок общего этапа).
 *
 * Здесь живёт всё, что делает «подобрать рутину» подбором, а не списком целей:
 *  • сборка черновика по шагам (`buildRoutineDraft`) — тем же ранжировщиком,
 *    что и строка поиска «Мэтча», поэтому рутина и поиск не могут разойтись;
 *  • состояние выбора человека (`RoutineSelection`: снятые галочки, замены,
 *    запрос внутри шага) — отдельно от черновика, чтобы «пересобрать» не
 *    стирало то, что человек уже выбрал руками;
 *  • разрешение черновика в итоговый список (`resolveSteps`) — единственный
 *    источник правды для UI и для записи в косметичку.
 *
 * Слой чистый и детерминированный (без React и без стора): `toBagItem` из
 * routineBuilder превращает выбранный результат в запись косметички, а
 * сохранение делает вызывающий экран — там есть карточка-адресат и тост.
 */
import type { CosmeticGoal, ProductType } from '../../types';
import { ladderRank } from '../../data/goalSynergy';
import type { MatchDb } from './productDb';
import type { MatchProduct, MatchProfileContext } from './types';
import type { MatchCategoryId } from './productsCompile';
import type { MatchGoalId } from './faceTypes';
import {
  brandFamilyMatches,
  parseMatchQuery,
  type ExplicitFacet,
  type MatchQueryFacets,
} from './query/parseMatchQuery';
import { rankWithin, recommendable, supportsGoal } from './query/searchProducts';
import {
  buildRoutinePicks,
  matchShelfForProductType,
  rankForStep,
  type RoutineBuildResult,
  type RoutinePickOptions,
  type TypePick,
} from './routineBuilder';

/** Ключ шага: тип + фазы (`am-pm` у базовых шагов схлопнуты в один пик). */
export const stepKeyOf = (pick: Pick<TypePick, 'productType' | 'phases'>): string =>
  `${pick.productType}:${[...pick.phases].sort().join('-') || 'any'}`;

/**
 * Что человек сделал с черновиком.
 *
 * `excluded` и `replaced` хранят id карточек каталога, а не позиции в списке:
 * пересборка меняет порядок кандидатов, и ссылка по индексу начала бы
 * показывать другое средство под той же галочкой.
 */
export interface RoutineSelection {
  excluded: string[];
  replaced: Record<string, string>;
  queries: Record<string, string>;
}

export const emptySelection = (): RoutineSelection => ({
  excluded: [],
  replaced: {},
  queries: {},
});

export const toggleExcluded = (sel: RoutineSelection, productId: string): RoutineSelection => ({
  ...sel,
  excluded: sel.excluded.includes(productId)
    ? sel.excluded.filter((id) => id !== productId)
    : [...sel.excluded, productId],
});

export const applySwap = (
  sel: RoutineSelection,
  key: string,
  productId: string,
): RoutineSelection =>
  sel.replaced[key] === productId
    ? { ...sel, replaced: withoutKey(sel.replaced, key) }
    : { ...sel, replaced: { ...sel.replaced, [key]: productId } };

export const setStepQuery = (
  sel: RoutineSelection,
  key: string,
  query: string,
): RoutineSelection => ({
  ...sel,
  queries: { ...sel.queries, [key]: query },
});

/** Снять ручную замену шага — «вернуть предложенное». */
export const clearStepOverride = (sel: RoutineSelection, key: string): RoutineSelection => ({
  ...sel,
  replaced: withoutKey(sel.replaced, key),
  queries: withoutKey(sel.queries, key),
});

function withoutKey<T>(map: Record<string, T>, key: string): Record<string, T> {
  const next = { ...map };
  delete next[key];
  return next;
}

/**
 * Черновик подбора: по альтернативы на шаг больше, чем у старого экрана.
 *
 * `alternateLimit: 5` — не щедрость, а следствие того, что шаг теперь
 * переопределяется на месте: человеку нужна замена прямо рядом с предложенным
 * средством, а не кнопка «пересобрать всё».
 */
export function buildRoutineDraft(
  db: MatchDb,
  goals: CosmeticGoal[],
  profile: MatchProfileContext,
  opts: RoutinePickOptions = {},
): RoutineBuildResult {
  return buildRoutinePicks(db, goals, profile, { ...opts, alternateLimit: 5 });
}

/** Кандидаты шага с учётом текстовой просьбы («от Косрикс», «без отдушки»). */
export interface StepRebuild {
  products: MatchProduct[];
  /** Марка названа, но на полке этого шага её нет. */
  unknownBrand?: string;
  /** Сколько карточек этой марки есть в каталоге вообще (для честной фразы). */
  brandElsewhere?: number;
}

/**
 * Переранжирование одного шага по запросу человека.
 *
 * Пул — та же полка и те же обязательные активы шага (иначе «умывалка от
 * Косрикс» вернула бы крем той же марки), фасеты — из разбора строки. Именно
 * поэтому шаг и строка поиска отвечают одинаково на одинаковые слова: у них
 * общий `rankWithin`, а не два похожих ранжировщика.
 */
export function rebuildStep(
  db: MatchDb,
  pick: TypePick,
  goals: CosmeticGoal[],
  profile: MatchProfileContext,
  opts: RoutinePickOptions,
  query: string,
): StepRebuild {
  const base = rankForStep(db, pick.productType, pick.actives, profile, opts, goals);
  const text = query.trim();
  if (!text) return { products: base };

  const typed = parseMatchQuery(text, db.products);
  const shelf = matchShelfForProductType(pick.productType);
  /* Явность только у того, что человек правда назвал в этой строке, И у
     идентичности шага. Лестница снятия обязана стоять на месте именно на них:
     иначе «от Косрикс» на полке без COSRX молча снимала фасет за фасетом и
     приносила в шаг чужие марки (а то и чужую полку), а обещание «марки нет
     для этого шага» вообще никогда не произносилось. */
  const explicit: ExplicitFacet[] = [...typed.explicit, 'category'];
  if (shelf?.hairSub) explicit.push('hairSub');
  if (pick.productType === 'eye_cream') explicit.push('eyeOnly');
  if (typed.brand) explicit.push('brand');
  const facets: MatchQueryFacets = {
    ...typed,
    // Полка шага сильнее слов человека: «сыворотка» внутри шага «умывалка» —
    // это пожелание к формулировке, а не просьба сменить шаг.
    category: shelf?.cat ?? typed.category,
    hairSub: shelf?.hairSub ?? typed.hairSub,
    eyeOnly: pick.productType === 'eye_cream' ? true : typed.eyeOnly,
    ingredients: [...new Set([...pick.actives.map((a) => a.toLowerCase()), ...typed.ingredients])],
    goals: typed.goals.length
      ? typed.goals
      : [...new Set(goals.flatMap((g) => stepGoalsOf(g)) as MatchGoalId[])],
    explicit: [...new Set(explicit)],
  };
  const { eligible } = recommendable(base, profile, facets.pregnancySafe, {
    qualityGate: false,
  });
  const ranked = rankWithin(eligible, facets).scored.map((s) => s.product);
  if (ranked.length > 0) return { products: ranked };

  // Пусто: если названа марка, обязаны сказать, есть ли она где-то ещё, —
  // «у марки нет средств» и «у марки нет СРЕДСТВ ЭТОГО ШАГА» разные ответы.
  const brand = facets.brand;
  if (brand) {
    return {
      products: [],
      unknownBrand: brand,
      brandElsewhere: db.products.filter((p) => brandFamilyMatches(p.b, brand)).length,
    };
  }
  return { products: [] };
}

/** Цели, которым служит косметическая цель карточки (для шага без активов). */
function stepGoalsOf(goal: CosmeticGoal): MatchGoalId[] {
  switch (goal) {
    case 'hydration':
      return ['dryness', 'basic'];
    case 'acne':
      return ['breakouts', 'blackheads'];
    case 'pore_minimizing':
      return ['blackheads'];
    case 'brightening':
    case 'even_tone':
      return ['marks'];
    case 'antiaging':
    case 'firming':
      return ['lines'];
    case 'soothing':
      return ['redness', 'basic'];
    case 'barrier_repair':
      return ['basic', 'dryness'];
    default:
      return [];
  }
}

/** Итоговый шаг: то, что реально будет записано в косметичку. */
export interface ResolvedStep {
  key: string;
  pick: TypePick;
  /** Позиция в списке кандидатов, показанная как «предложенное». */
  product: MatchProduct | null;
  candidates: MatchProduct[];
  included: boolean;
  /** Шаг переопределен человеком вручную (замена или свой запрос). */
  overridden: boolean;
  query: string;
  /** Марка названа в запросе шага, но на этой полке её нет (честный ответ UI). */
  unknownBrand?: string;
  /** Сколько карточек этой марки в каталоге вообще (для фразы «но не этого шага»). */
  brandElsewhere?: number;
  /** Кандидаты были, но ни один не подошёл человеку (см. `suitableSteps`). */
  noneFits?: boolean;
}

/**
 * Черновик + выбор человека → шаги, которые покажут экран и запишут косметичку.
 *
 * Порядок показа — лестница ухода (умывание → … → SPF), а не порядок выбора:
 * человек читает список как инструкцию, и утренняя пенка обязана стоять перед
 * ночным кремом независимо от того, какой шаг закрывался первым.
 */
export function resolveSteps(
  build: RoutineBuildResult,
  sel: RoutineSelection,
  db: MatchDb,
  goals: CosmeticGoal[],
  profile: MatchProfileContext,
  opts: RoutinePickOptions,
): ResolvedStep[] {
  return build.picks
    .map((pick) => resolveOne(build, pick, sel, db, goals, profile, opts))
    .sort((a, b) => ladderRank(a.pick.productType) - ladderRank(b.pick.productType));
}

function resolveOne(
  build: RoutineBuildResult,
  pick: TypePick,
  sel: RoutineSelection,
  db: MatchDb,
  goals: CosmeticGoal[],
  profile: MatchProfileContext,
  opts: RoutinePickOptions,
): ResolvedStep {
  const key = stepKeyOf(pick);
  const query = sel.queries[key] ?? '';
  const cache = stepCache(build);
  const cached = query ? cache.get(key) : undefined;
  const rebuilt = query ? (cached ?? rebuildStep(db, pick, goals, profile, opts, query)) : null;
  if (rebuilt) cache.set(key, rebuilt);

  const candidates = rebuilt
    ? rebuilt.products
    : [pick.product, ...pick.alternates].filter((x): x is MatchProduct => Boolean(x));
  const replacement = sel.replaced[key];
  const product =
    (replacement ? (candidates.find((p) => p.i === replacement) ?? null) : null) ??
    candidates[0] ??
    null;

  return {
    key,
    pick,
    product,
    candidates,
    included: product ? !sel.excluded.includes(product.i) : false,
    overridden: Boolean(replacement || query || rebuilt?.unknownBrand),
    query,
    ...(rebuilt?.unknownBrand ? { unknownBrand: rebuilt.unknownBrand } : {}),
    ...(rebuilt?.brandElsewhere != null ? { brandElsewhere: rebuilt.brandElsewhere } : {}),
  };
}

/**
 * Кэш переранжированных шагов на время одного черновика.
 *
 * Без него каждый рендер списка снова гонял бы `rankWithin` по пулу, а список
 * перерисовывается на каждый чекбокс. `WeakMap` — чтобы не держать старые
 * черновики: новый подбор (или «пересобрать») сбрасывает кэш сам собой.
 */
const STEP_CACHE = new WeakMap<RoutineBuildResult, Map<string, StepRebuild>>();

function stepCache(build: RoutineBuildResult): Map<string, StepRebuild> {
  const existing = STEP_CACHE.get(build);
  if (existing) return existing;
  const created = new Map<string, StepRebuild>();
  STEP_CACHE.set(build, created);
  return created;
}

/** Новый черновик обязан начать с чистого кэша — иначе покажет прошлый запрос. */
export function forgetStepCache(build: RoutineBuildResult): void {
  STEP_CACHE.delete(build);
}

export function primeStepCache(build: RoutineBuildResult): void {
  stepCache(build);
}

/**
 * Пересборка: вся или только отмеченных шагов.
 *
 * Сохранённые вручную замены/исключения остаются там, где человек их поставил,
 * и снимаются только на тех шагах, которые он попросил пересобрать: «пересобрать
 * крем» не имеет права молча вернуть прежнюю умывалку, которую он тоже менял.
 */
export function rebuildSteps(
  db: MatchDb,
  goals: CosmeticGoal[],
  profile: MatchProfileContext,
  opts: RoutinePickOptions,
  previous: RoutineBuildResult,
  sel: RoutineSelection,
  keys: string[],
  /** Шаги на экране: среди них бывают замены, которых в черновике нет. */
  shown: ResolvedStep[] = [],
): { build: RoutineBuildResult; selection: RoutineSelection } {
  if (keys.length === previous.picks.length) {
    const fresh = buildRoutineDraft(db, goals, profile, opts);
    primeStepCache(fresh);
    return { build: fresh, selection: emptySelection() };
  }
  const targets = new Set(keys);
  const rebuiltPicks: TypePick[] = previous.picks.map((pick) => {
    const key = stepKeyOf(pick);
    if (!targets.has(key)) return pick;
    const ranked = rankForStep(db, pick.productType, pick.actives, profile, opts, goals);
    const product = ranked[0] ?? null;
    return {
      ...pick,
      product,
      alternates: ranked.slice(1, (opts.alternateLimit ?? 5) + 1),
    };
  });
  const build: RoutineBuildResult = {
    picks: rebuiltPicks,
    unmet: rebuiltPicks.filter((p) => p.required && !p.product).map((p) => p.productType),
  };
  primeStepCache(build);
  return { build, selection: cleanSelection(sel, build, targets, shown) };
}

function cleanSelection(
  sel: RoutineSelection,
  build: RoutineBuildResult,
  rebuilt: Set<string>,
  shown: ResolvedStep[],
): RoutineSelection {
  const replaced: Record<string, string> = {};
  const queries: Record<string, string> = {};
  for (const pick of build.picks) {
    const key = stepKeyOf(pick);
    if (rebuilt.has(key)) continue;
    if (sel.replaced[key]) replaced[key] = sel.replaced[key];
    if (sel.queries[key]) queries[key] = sel.queries[key];
  }
  const alive = new Set(
    build.picks.flatMap(
      (p) => [p.product?.i, ...p.alternates.map((a) => a.i)].filter(Boolean) as string[],
    ),
  );
  for (const step of shown)
    if (!rebuilt.has(step.key)) for (const { i } of step.candidates) alive.add(i);
  return {
    // Снятая галочка с пропавшего средства не должна молча переехать на другую
    // карточку с тем же id: чистим то, чего в новом черновике нет.
    excluded: sel.excluded.filter((id) => alive.has(id)),
    replaced,
    queries,
  };
}

/**
 * Признаки, которыми шаг объясняет выбор (общий словарь с выдачей поиска).
 *
 * «Почему это» обязано называть то, за что карточка реально попала в шаг:
 * совпавшие активы слота и подтверждённые цели. Если ни того, ни другого нет,
 * объяснение пустое, и UI показывает только качество формулы — выдумывать
 * причину («просто хорошее средство») значит обесценивать настоящие.
 */
export function stepReasons(step: ResolvedStep): { actives: string[]; concerns: string[] } {
  const p = step.product;
  if (!p) return { actives: [], concerns: [] };
  const actives = step.pick.actives
    .map((a) => a.toLowerCase())
    .filter((a) => p.ci.some((inci) => inci.includes(a)));
  const concerns = (p.face?.support ?? []).filter((s) => s.level === 'direct').map((s) => s.goal);
  return { actives, concerns };
}

/** Подтверждает ли карточка цель шага — тот же тест, что у выдачи поиска. */
export function stepGoalConfirmed(p: MatchProduct, goals: string[]): boolean {
  return goals.some((g) => supportsGoal(p, g as never));
}

/** Категория полки шага — нужна подписям и «похожим средствам». */
export function stepShelf(type: ProductType): MatchCategoryId | null {
  return matchShelfForProductType(type)?.cat ?? null;
}
