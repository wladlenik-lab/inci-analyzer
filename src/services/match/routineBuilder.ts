/**
 * routineBuilder.ts — «Мэтч» full-routine mode (plan Part B, Step B6).
 *
 * Turns a set of CosmeticGoals into concrete catalog product picks, one per
 * needed step, reusing the SAME slot knowledge as the Cosmetic Bag wizard
 * (`getGoalSlots`) so Match and the mentor never disagree about what a routine
 * requires. Safety (pregnancy, declared allergies) and our quality gate are
 * enforced per pick, and picks are de-duplicated so one product is not counted
 * twice across steps. This layer is pure + deterministic (no store/React); the
 * only side-effecting helper is `toBagItem`, which produces a CosmeticBagItem the
 * store's `addToCosmeticBag` can accept directly.
 */
import type {
  ActiveRequirementMode,
  CosmeticBagItem,
  CosmeticGoal,
  Ingredient,
  ProductType,
} from '../../types';
import { getGoalSlots, ladderRank, type GoalSlot } from '../../data/goalSynergy';
import type { MatchDb } from './productDb';
import { tagForActiveName, unwantedTags } from '../routine/scheduleEngine';
import { allergyExcludes, QUALITY_GATE } from './goalEngine';
import type { MatchProduct, MatchProfileContext } from './types';
import type { BudgetTier, HairSubCategory, MatchCategoryId } from './productsCompile';
import { activeStringsToTags, classifyInciList } from '../routine/ingredientTags';
import type { ActiveTag } from '../routine/types';
import type { FaceIntent, MatchGoalId } from './faceTypes';
import { parseMatchQuery, type MatchQueryFacets } from './query/parseMatchQuery';
import { rankWithin, searchEligible } from './query/searchProducts';

/**
 * A Match category (+ optional hair step) that can fill a routine step type.
 *
 * Это маппинг на ПОЛКУ каталога, а не утверждение о средстве: у «Мэтча» нет
 * отдельных стеллажей под кислоты, ретиноид или точечное средство, и шаг
 * закрывается тем, что на своей полке действительно работает.
 */
const TYPE_TO_MATCH: Record<
  ProductType,
  { cat: MatchCategoryId; hairSub?: HairSubCategory } | null
> = {
  cleanser: { cat: 'cleanser' },
  toner: { cat: 'toner' },
  essence: { cat: 'serum' },
  serum: { cat: 'serum' },
  ampoule: { cat: 'serum' },
  eye_cream: { cat: 'cream' },
  cream: { cat: 'cream' },
  spf: { cat: 'spf' },
  mask: { cat: 'mask' },
  pads: { cat: 'pads' },
  exfoliant: { cat: 'exfoliant' },
  retinol: { cat: 'serum' },
  spot_treatment: { cat: 'serum' },
  face_oil: { cat: 'cream' },
  shampoo: { cat: 'hair', hairSub: 'shampoo' },
  conditioner: { cat: 'hair', hairSub: 'conditioner' },
  hair_mask: { cat: 'hair', hairSub: 'hair_mask' },
  hair_oil: { cat: 'hair', hairSub: 'hair_oil' },
  hair_serum: { cat: 'hair', hairSub: 'hair_serum' },
  leave_in: { cat: 'hair', hairSub: 'leave_in' },
  scalp_care: { cat: 'hair', hairSub: 'scalp' },
  scalp_scrub: { cat: 'hair', hairSub: 'scalp' },
  hair_spf: { cat: 'hair', hairSub: 'leave_in' },
  styling: { cat: 'hair', hairSub: 'styling' },
  other: null,
};

/**
 * Полка каталога для типа средства из разбора.
 *
 * Наружу эта таблица затем, чтобы «похожие средства» на экране результата и
 * сборка рутины брали один и тот же маппинг. Второй маппинг «работает» ровно
 * до того дня, как два экрана начнут советовать разное на одном и том же
 * составе, — заметить это по одному экрану невозможно.
 */
export function matchShelfForProductType(
  type: ProductType,
): { cat: MatchCategoryId; hairSub?: HairSubCategory } | null {
  return TYPE_TO_MATCH[type] ?? null;
}

const HAIR_SUB_TO_TYPE: Record<HairSubCategory, ProductType> = {
  shampoo: 'shampoo',
  conditioner: 'conditioner',
  hair_mask: 'hair_mask',
  hair_oil: 'hair_oil',
  hair_serum: 'hair_serum',
  leave_in: 'leave_in',
  scalp: 'scalp_care',
  styling: 'styling',
};

const DEDICATED_EXFOLIANT_RE =
  /\b(peeling\s+gel|peeling\s+solution|enzyme\s+powder(?:\s+peeling)?|powder\s+exfoliator|gommage|exfoliant|exfoliating\s+(?:gel|liquid|fluid|solution|powder))\b|пилинг[- ]?скатк|пилинг[- ]?гел|гоммаж|эксфолиант/iu;
const NON_EXFOLIANT_STEP_RE =
  /\b(cleanser|cleansing|wash|foaming|toner|tonic|pads?|sheet\s?mask|tuchmaske|spf|sunscreen)\b|умыв|пенк|тоник|тонер|пэд|тканев/iu;

/** Best-effort ProductType for a catalog product (used when adding to the bag
 *  directly from discovery results, where there is no authoritative slot). */
export function matchProductType(p: MatchProduct): ProductType {
  if (p.c.includes('hair')) {
    return p.hc ? HAIR_SUB_TO_TYPE[p.hc] : 'other';
  }
  if (
    !p.c.includes('spf') &&
    !p.c.includes('pads') &&
    DEDICATED_EXFOLIANT_RE.test(p.n) &&
    !NON_EXFOLIANT_STEP_RE.test(p.n)
  ) {
    return 'exfoliant';
  }
  const order: Array<[MatchCategoryId, ProductType]> = [
    ['spf', 'spf'],
    ['exfoliant', 'exfoliant'],
    ['serum', 'serum'],
    ['toner', 'toner'],
    ['cleanser', 'cleanser'],
    ['mask', 'mask'],
    ['pads', 'pads'],
    ['cream', 'cream'],
  ];
  for (const [cat, type] of order) {
    if (!p.c.includes(cat)) continue;
    // Крем с подтверждённым назначением «вокруг глаз» — это eye_cream, а не
    // универсальный cream. Без флага `eye` НЕ выдаём обычный крем за глазной.
    if (cat === 'cream' && p.eye) return 'eye_cream';
    return type;
  }
  return 'other';
}

/** Build a CosmeticBagItem from a catalog product.
 *
 *  ВАЖНО про честность данных: `p.ci` — это ТОЛЬКО совпавшее подмножество INCI,
 *  распознанное каталогом (нераспознанные токены этикетки отсутствуют, позиции
 *  идут подряд без учёта пропусков). Это НЕ гарантия полной формулы, поэтому
 *  `compositionComplete: false` — downstream/UI обязаны трактовать такой состав
 *  как «из каталога, сверьте с этикеткой», а не как введённый пользователем полный
 *  список. Имена канонические и в порядке этикетки, так что mentor/classifier
 *  может тегировать активы как обычно (по имени, а не по позиции). */
export function toBagItem(
  p: MatchProduct,
  productType: ProductType,
  timeOfDay: 'am' | 'pm' | 'both',
): CosmeticBagItem {
  const ingredients: Ingredient[] = (p.face?.rawInci ?? p.ci).map((name, idx) => ({
    name: name.charAt(0).toUpperCase() + name.slice(1),
    russianName: name,
    rating: 'unknown' as const,
    functions: [],
    concentration: '',
    isMarketing: false,
    position: idx,
  }));
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `cat:${p.i}:${Math.random().toString(36).slice(2)}`,
    name: p.n,
    productType,
    ingredients,
    rawComposition: ingredients.map((i) => i.name).join(', '),
    isFromCatalog: true,
    catalogProductId: p.i,
    ...(p.face
      ? {
          catalogFormula: {
            sourceUrl: p.face.formulaSource.url,
            checkedAt: p.face.formulaSource.checkedAt,
            version: p.face.formulaVersion,
          },
        }
      : {}),
    // Состав из каталога — совпавшее подмножество, а не сверенная с этикеткой
    // полная формула. Флаг честно помечает неполноту для downstream/UI.
    compositionComplete: p.face?.complete === true,
    addedAt: new Date().toISOString(),
    timeOfDay,
  };
}

function positionScore(actives: string[], ci: string[]): { early: number; total: number } {
  const pos = new Map<string, number>();
  ci.forEach((n, idx) => {
    if (!pos.has(n)) pos.set(n, idx);
  });
  let early = 0;
  let total = 0;
  for (const a of actives) {
    const p = pos.get(a.toLowerCase());
    if (p !== undefined) {
      total++;
      if (p <= 7) early++;
    }
  }
  return { early, total };
}

/**
 * Содержит ли каталожный продукт нужный актив слота. Общий критерий с движком
 * наставника: сначала дешёвый подстрочный поиск по каноническим INCI-именам
 * («ceramide» → «ceramide np», «peptide» → «acetyl hexapeptide-8», «zinc» →
 * «zinc pca»), затем — те же теги активов, что использует classifyItem
 * («retinol» в плане ловит и retinal/retinyl через тег 'retinoid').
 */
const ciTagCache = new WeakMap<readonly string[], Map<string, ActiveTag[]>>();

function getCachedTags(p: MatchProduct, type: ProductType): ActiveTag[] {
  let perProduct = ciTagCache.get(p.ci);
  if (!perProduct) {
    perProduct = new Map();
    ciTagCache.set(p.ci, perProduct);
  }
  const cacheKey = `${type}:${p.n}:${p.ci.length}`;
  let tags = perProduct.get(cacheKey);
  if (!tags) {
    tags = classifyInciList(p.ci, p.n, type);
    perProduct.set(cacheKey, tags);
  }
  return tags;
}

function productSatisfiesActives(
  p: MatchProduct,
  actives: string[],
  wantedTags: ActiveTag[],
  type: ProductType,
  activeMode: ActiveRequirementMode,
): boolean {
  if (actives.length === 0 && wantedTags.length === 0) return true;

  if (activeMode === 'allOf') {
    if (actives.length > 0) {
      let tags: ActiveTag[] | undefined;
      return actives.every((active) => {
        const normalized = active.toLowerCase();
        if (p.ci.some((name) => name.includes(normalized))) return true;
        const requiredTags = activeStringsToTags([active]);
        if (requiredTags.length === 0) return false;
        tags ??= getCachedTags(p, type);
        return requiredTags.every((required) => tags!.includes(required));
      });
    }
    const tags = getCachedTags(p, type);
    return wantedTags.every((required) => tags.includes(required));
  }

  const substringMatch = actives.some((active) => {
    const normalized = active.toLowerCase();
    return p.ci.some((name) => name.includes(normalized));
  });
  if (substringMatch) return true;
  if (wantedTags.length === 0) return false;
  const tags = getCachedTags(p, type);
  return wantedTags.some((required) => tags.includes(required));
}

/** Фазы пика → время суток для косметички (сохраняет AM/PM-назначение рутины). */
export function phaseToTimeOfDay(phases: Array<'am' | 'pm'>): 'am' | 'pm' | 'both' {
  const hasAm = phases.includes('am');
  const hasPm = phases.includes('pm');
  if (hasAm && hasPm) return 'both';
  if (hasAm) return 'am';
  if (hasPm) return 'pm';
  return 'both';
}

export interface RoutinePickOptions {
  tier?: BudgetTier;
  faceIntent?: FaceIntent;
  now?: number;
  includeOptional?: boolean;
  /** How many alternates to keep per step. */
  alternateLimit?: number;
  /**
   * Класс цены «не дороже выбранного» (`undefined` — не выбирали). По умолчанию
   * шаг цену не ограничивает: подставить туда молча средний класс — тот же вид
   * «мы не нашли», только вызванный фильтром, о котором его не просили.
   *
   * Рублёвого лимита больше нет: цену мы видели у 14 карточек из 1427.
   */
  priceClass?: BudgetTier | null;
  /** Названная сумма, ₽. Точнее класса, поэтому важнее его. */
  budget?: number | null;
}

export interface TypePick {
  productType: ProductType;
  phases: Array<'am' | 'pm'>;
  required: boolean;
  actives: string[];
  /** Present on newly built picks; optional for legacy/custom fixtures. */
  activeMode?: ActiveRequirementMode;
  product: MatchProduct | null;
  alternates: MatchProduct[];
}

export interface RoutineBuildResult {
  picks: TypePick[];
  /** Required step types for which the catalog had no acceptable product. */
  unmet: ProductType[];
}

/**
 * Шаг рутины обязан отвечать по всему каталогу.
 *
 * Прежняя лицевая ветвь фильтровала `p.face` — то есть 12 курастных карточек
 * (cleanser 1, toner 1, serum 3, cream 5, eye_cream 0, spf 2, mask 0) — и
 * дополнительно требовала точного совпадения цели с `face.support`, а гейт
 * `reactive:'unknown' && activeLevel!=='basic' && !activeConfirmed` отбрасывал
 * все `targeted`/`intensive` формулы как потенциально опасные. Замер на живом
 * каталоге: 3 шага закрыто из 5–6 при любой цели, шаг «сыворотка» не закрывался
 * НИ ПРИ ОДНОЙ цели (9 целей × 6 комбо), крем для глаз не закрывался вовсе.
 * Человек видел «каталог не смог закрыть шаг» при 1423 карточках в базе.
 *
 * Теперь шаг идёт тем же путём, что и строка поиска: `recommendable` (честь
 * безопасности и порога качества) + `rankWithin` (единый ранжировщик с
 * бонусом курастной карточке). Цель шага — OR-набор: подтверждённая цель
 * поднимает карточку вверх, а отсутствие подтверждения не превращает ответ
 * в пустоту. Бюджет шагом не спрашивали — молча ограничивать его дефолтными
 * 3000 ₽ значит воспроизвести ту же пустоту другим фильтром.
 */

/** Косметические цели косметички → цели подбора, которые их обслуживают. */
const COSMETIC_GOAL_TO_MATCH_GOALS: Record<CosmeticGoal, MatchGoalId[]> = {
  hydration: ['dryness', 'basic'],
  acne: ['breakouts', 'blackheads'],
  brightening: ['marks'],
  even_tone: ['marks'],
  antiaging: ['lines'],
  firming: ['lines'],
  soothing: ['redness', 'basic'],
  barrier_repair: ['basic', 'dryness'],
  pore_minimizing: ['blackheads'],
};

/** Тег актива шага → цели, которым этот актив служит. */
const TAG_TO_MATCH_GOALS: Array<[ActiveTag, MatchGoalId[]]> = [
  ['retinoid', ['lines']],
  ['peptide', ['lines']],
  ['vitamin_c', ['marks']],
  ['arbutin', ['marks']],
  ['tranexamic', ['marks']],
  ['niacinamide', ['marks', 'blackheads']],
  ['aha', ['blackheads', 'marks']],
  ['bha', ['blackheads']],
  ['azelaic', ['breakouts', 'marks']],
  ['benzoyl_peroxide', ['breakouts']],
  ['centella', ['redness']],
  ['hyaluronic', ['dryness']],
  ['ceramide', ['basic', 'dryness']],
];

/** Базовые цели по форме шага, когда активов и выбранных целей нет вовсе. */
function stepBaseGoals(type: ProductType): MatchGoalId[] {
  if (type === 'spf') return ['sun'];
  if (type === 'cleanser') return ['basic'];
  if (type === 'eye_cream' || type === 'cream') return ['basic', 'dryness', 'redness'];
  if (type === 'toner' || type === 'essence' || type === 'pads') return ['basic', 'dryness'];
  return ['dryness', 'basic'];
}

/** OR-набор целей шага: выбранные цели + цели его активов + база по форме. */
function stepGoals(
  type: ProductType,
  actives: string[],
  wantedTags: ActiveTag[],
  routineGoals: CosmeticGoal[],
): MatchGoalId[] {
  const out = new Set<MatchGoalId>();
  for (const g of routineGoals) for (const m of COSMETIC_GOAL_TO_MATCH_GOALS[g] ?? []) out.add(m);
  const tags = new Set<ActiveTag>([...wantedTags, ...activeStringsToTags(actives)]);
  for (const [tag, goals] of TAG_TO_MATCH_GOALS) {
    if (tags.has(tag)) for (const m of goals) out.add(m);
  }
  for (const g of stepBaseGoals(type)) out.add(g);
  return [...out];
}

/**
 * Санскрин на полке «крем» — не ответ на шаг «крем».
 *
 * Каталог маркирует и то, и другое словом в названии: 64 карточки из 411 на
 * полке `cream` — солнцезащитные средства («... cream SPF 50»), и рутина
 * закрывала ими шаг увлажнения, оставляя шаг SPF пустым. Поиск человек ведёт
 * осознанно («дай крем с защитой»), а шаг рутины — это обещание порядка, и
 * порядок он обязан держать.
 */
const SUNSCREEN_IN_CREAM_STEPS = new Set<ProductType>(['cream', 'face_oil', 'eye_cream']);

const isSunscreen = (p: MatchProduct): boolean => p.c.includes('spf') || p.spf != null;

/**
 * Ранжирование кандидатов одного шага.
 *
 *  Когда у шага есть обязательные активы, в список попадают ТОЛЬКО продукты,
 *  реально содержащие один из них (общий критерий с наставником) — иначе шаг
 *  остаётся незакрытым, а не заполняется «чем попало». Слот eye_cream принимает
 *  только продукты с подтверждённым назначением «вокруг глаз» (p.eye). */
function rankForType(
  db: MatchDb,
  type: ProductType,
  actives: string[],
  wantedTags: ActiveTag[],
  profile: MatchProfileContext,
  opts: RoutinePickOptions,
  routineGoals: CosmeticGoal[] = [],
  activeMode: ActiveRequirementMode = 'anyOf',
): MatchProduct[] {
  const map = TYPE_TO_MATCH[type];
  if (!map) return [];
  const requireEligibility = actives.length > 0 || wantedTags.length > 0;
  const categoryPool =
    db.byCategory.get(map.cat) ?? db.products.filter((p) => p.c.includes(map.cat));
  if (map.cat !== 'hair') {
    const prefiltered = categoryPool.filter(
      (p) =>
        (type !== 'eye_cream' || p.eye === 1) &&
        !(SUNSCREEN_IN_CREAM_STEPS.has(type) && isSunscreen(p)),
    );
    // Тот же путь, что у строки поиска: цель НЕ является явным фильтром
    // (`explicit: []`), поэтому она ранжирует, а не сужает пул до нуля.
    const facets: MatchQueryFacets = {
      ...parseMatchQuery('', db.products),
      category: map.cat,
      eyeOnly: type === 'eye_cream',
      goals: stepGoals(type, actives, wantedTags, routineGoals),
      ingredients: actives.map((a) => a.toLowerCase()),
      ...(opts.priceClass != null ? { priceClass: opts.priceClass } : {}),
      ...(opts.budget != null ? { statedBudget: opts.budget } : {}),
    };
    // Порог качества здесь включён: шаг рутины — это «подбери», а не «найди
    // конкретную марку», поэтому политика `searchEligible` для него верна.
    const { eligible } = searchEligible(prefiltered, profile, facets);
    const candidates = requireEligibility
      ? eligible.filter((p) => productSatisfiesActives(p, actives, wantedTags, type, activeMode))
      : eligible;
    return rankWithin(candidates, facets).scored.map((s) => s.product);
  }
  const scored: Array<{ p: MatchProduct; s: number }> = [];
  for (const p of categoryPool) {
    if (map.hairSub && p.hc !== undefined && p.hc !== map.hairSub) continue; // respect known step
    // Intended-use: не выдаём обычный крем за крем для глаз (finding: eye_cream).
    if (type === 'eye_cream' && p.eye !== 1) continue;
    if (opts.tier !== undefined && p.t !== opts.tier) continue;
    if (profile.pregnancy && p.p === 1) continue;
    if (allergyExcludes(p, profile.allergies)) continue;
    if ((p.q ?? 0) < QUALITY_GATE) continue;
    if (requireEligibility && !productSatisfiesActives(p, actives, wantedTags, type, activeMode))
      continue;
    const { early, total } = positionScore(actives, p.ci);
    let s = 4 * early + 2 * (total - early) + (p.q ?? 0) / 20 + (p.pop ?? 0) / 40;
    if (p.rt && p.rt.length > 0) s += 1;
    scored.push({ p, s });
  }
  scored.sort((a, b) => b.s - a.s || a.p.i.localeCompare(b.p.i));
  return scored.map((x) => x.p);
}

/**
 * Публичный доступ к ранжированию одного шага.
 *
 * Нужен слоем выше (`routineProducts`), где шаг переранжировается по строке
 * человека и при «пересобрать». Держать второй ранжировщик шага нельзя: один
 * шаг, посчитанный в двух местах по-разному, — это экран, где «предложено А,
 * а при пересборке появилось Б без причины».
 */
export function rankForStep(
  db: MatchDb,
  type: ProductType,
  actives: string[],
  profile: MatchProfileContext,
  opts: RoutinePickOptions,
  routineGoals: CosmeticGoal[] = [],
): MatchProduct[] {
  return rankForType(db, type, actives, activeStringsToTags(actives), profile, opts, routineGoals);
}

/** Recommend catalog products for a single routine step (used by the Cosmetic Bag
 * "Find in Match" slot fill). Принимает теги активов слота (ActiveTag из
 * missingSlot.wantedActives) и применяет тот же критерий соответствия, что и
 * наставник, — рекомендации не расходятся с проверкой движка. Те же правила
 * безопасности и качества, что и для пиков рутины.
 */
export function recommendForSlot(
  db: MatchDb,
  type: ProductType,
  wantedTags: ActiveTag[],
  profile: MatchProfileContext,
  opts: RoutinePickOptions = {},
  limit = 6,
  activeMode: ActiveRequirementMode = 'anyOf',
): MatchProduct[] {
  return rankForType(db, type, [], wantedTags, profile, opts, [], activeMode).slice(0, limit);
}

/**
 * Assemble routine picks for the given goals.
 *
 * Требования по фазам НЕ схлопываются: getGoalSlots уже разделил am:serum и
 * pm:serum, а здесь мы сохраняем это разделение, чтобы утренний витамин C и
 * вечерний ретиноид были РАЗНЫМИ шагами с разными продуктами. Схлопываются
 * только базовые шаги без активов (один и тот же cleanser утром и вечером —
 * один пик на обе фазы). Обязательный шаг с активами, который каталог не может
 * закрыть подходящим средством, честно попадает в `unmet`, а не заполняется
 * «чем попало».
 */
export function buildRoutinePicks(
  db: MatchDb,
  goals: CosmeticGoal[],
  profile: MatchProfileContext,
  opts: RoutinePickOptions = {},
): RoutineBuildResult {
  const alternateLimit = opts.alternateLimit ?? 3;
  const { required, optional } = getGoalSlots(goals);
  // Запретное для человека не просим и здесь: иначе «умывалка от COSRX» у беременной
  // искалась бы только среди средств с салициловой кислотой, и ответом был бы отказ.
  const unwanted = unwantedTags(Boolean(profile.pregnancy), profile.allergies);
  const allowed = (active: string) => {
    const tag = tagForActiveName(active);
    return !tag || !unwanted.has(tag);
  };
  const allSlots: GoalSlot[] = [...required, ...(opts.includeOptional ? optional : [])].map(
    (slot) => ({ ...slot, actives: slot.actives.filter(allowed) }),
  );

  interface Req {
    productType: ProductType;
    phases: Set<'am' | 'pm'>;
    actives: string[];
    activeMode: ActiveRequirementMode;
    required: boolean;
  }
  const reqs: Req[] = [];
  // Базовые шаги (без активов) одного типа схлопываются в один req на обе фазы.
  const baseByType = new Map<ProductType, Req>();

  for (const s of allSlots) {
    if (s.actives.length === 0) {
      const existing = baseByType.get(s.productType);
      if (existing) {
        existing.phases.add(s.timeOfDay);
        existing.required = existing.required || s.required;
      } else {
        const req: Req = {
          productType: s.productType,
          phases: new Set([s.timeOfDay]),
          actives: [],
          activeMode: 'anyOf',
          required: s.required,
        };
        baseByType.set(s.productType, req);
        reqs.push(req);
      }
    } else {
      // Шаг с активами — отдельное требование на свою фазу (не объединяем с другой).
      reqs.push({
        productType: s.productType,
        phases: new Set([s.timeOfDay]),
        actives: [...s.actives],
        activeMode: s.activeMode,
        required: s.required,
      });
    }
  }

  const used = new Set<string>();
  const picks: TypePick[] = [];
  const unmet: ProductType[] = [];

  // Обязательные шаги первыми — им лучшие (и уникальные) продукты.
  const ordered = [...reqs].sort((a, b) => Number(b.required) - Number(a.required));

  for (const req of ordered) {
    const ranked = rankForType(
      db,
      req.productType,
      req.actives,
      activeStringsToTags(req.actives),
      profile,
      opts,
      goals,
      req.activeMode,
    );
    const product = ranked.find((p) => !used.has(p.i)) ?? null;
    if (product) used.add(product.i);
    const alternates = ranked.filter((p) => p.i !== product?.i).slice(0, alternateLimit);
    if (!product && req.required && !unmet.includes(req.productType)) unmet.push(req.productType);
    picks.push({
      productType: req.productType,
      phases: [...req.phases],
      required: req.required,
      actives: req.actives,
      activeMode: req.activeMode,
      product,
      alternates,
    });
  }

  // Порядок отображения: по лестнице ухода, затем утро раньше вечера.
  // (Порядок ВЫБОРА выше — по required; здесь только порядок показа.)
  picks.sort((a, b) => {
    const byLadder = ladderRank(a.productType) - ladderRank(b.productType);
    if (byLadder !== 0) return byLadder;
    return (a.phases[0] === 'pm' ? 1 : 0) - (b.phases[0] === 'pm' ? 1 : 0);
  });

  return { picks, unmet };
}
