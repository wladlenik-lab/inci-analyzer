/**
 * «Для вас»: подборка, которая меняется.
 *
 * Базу даёт тот же поиск, что и выдача: цель из профиля, качество состава. Поверх
 * ложатся вкус (что открывали, откладывали, искали, разбирали и читали), свежесть
 * (показанное отдыхает), пробелы в уходе и время года. Последней идёт проверка
 * `isGoodPick`: в подборку попадает только то, что подходит без оговорок.
 */
import type { CosmeticBagItem, UserProfile } from '../../types';
import type { Traces } from '../interest/interestStore';
import {
  affinity,
  chance,
  freshness,
  learn,
  pickVaried,
  traceSignals,
  type Signal,
  type Source,
} from '../interest/taste';
import { isGoodPick } from './fitFirst';
import type { MatchGoalId } from './faceTypes';
import type { MatchDb } from './productDb';
import type { MatchCategoryId } from './productsCompile';
import { searchProducts } from './query/searchProducts';
import { profileGoalForCategory, toMatchProfileContext } from './profileContext';
import type { MatchProduct } from './types';

const FACE: MatchCategoryId[] = [
  'serum',
  'cream',
  'spf',
  'cleanser',
  'toner',
  'mask',
  'exfoliant',
  'pads',
];
/** Сколько лучших с каждой полки участвует. Шире — разнообразнее, но слабее. */
const PER_SHELF = 90;
/** Без этих шагов уход неполный: о них и напоминаем. */
const ESSENTIAL: MatchCategoryId[] = ['cleanser', 'cream', 'spf'];
/** С какой симпатии о ней можно сказать вслух. */
const TOLD_TASTE = 0.25;
/** Октябрь–март: солнце слабое, месяцы считаются с нуля. */
const DARK_MONTHS = new Set([9, 10, 11, 0, 1, 2]);

export type PickReason =
  | { kind: 'gap'; category: MatchCategoryId }
  | { kind: 'taste'; active: string; source: Source }
  | { kind: 'brand'; brand: string; source: Source }
  | { kind: 'goal'; goal: MatchGoalId }
  | { kind: 'sun' }
  | { kind: 'formula' };

export interface ProductPick {
  product: MatchProduct;
  category: MatchCategoryId;
  reason: PickReason;
}

export interface RecommendInput {
  db: MatchDb;
  profile: UserProfile;
  traces: Traces;
  /** Поиски, разборы, чтение и избранное (services/interest/topics). */
  signals?: readonly Signal[];
  bag: readonly CosmeticBagItem[];
  /** Меняется с каждой новой подборкой. */
  seed: string;
  now: Date;
  limit: number;
  /** Сколько положить в запас: им заменяется скрытое. */
  spare?: number;
  /** Уже на экране или в прошлой подборке. */
  exclude?: ReadonlySet<string>;
}

export const brandOf = (product: MatchProduct): string => product.b.toLowerCase();

/** По каким признакам запоминаем вкус. */
export const productFeatures = (product: MatchProduct): string[] => [
  `b:${brandOf(product)}`,
  ...product.c.map((category) => `c:${category}`),
  ...(product.hero ?? []).slice(0, 4).map((inci) => `a:${inci}`),
];

/** Состав строчными буквами: сверенная этикетка, если есть, иначе распознанное. */
export const productIngredientNames = (product: MatchProduct): string[] =>
  product.face ? product.face.rawInci.map((name) => name.toLowerCase()) : product.ci;

const activeNames = new WeakMap<MatchDb, Set<string>>();
/** Компоненты, по которым каталог узнаёт средство: вода и глицерин о вкусе не говорят. */
export function catalogActives(db: MatchDb): Set<string> {
  let names = activeNames.get(db);
  if (!names) {
    names = new Set(db.products.flatMap((product) => product.hero ?? []));
    activeNames.set(db, names);
  }
  return names;
}

const indexes = new WeakMap<MatchDb, Map<string, MatchProduct>>();
export function productIndex(db: MatchDb): Map<string, MatchProduct> {
  let index = indexes.get(db);
  if (!index) {
    index = new Map(db.products.map((product) => [product.i, product]));
    indexes.set(db, index);
  }
  return index;
}

/** Вкус по всему, что известно о человеке: средства плюс поиски, разборы и чтение. */
export const learnProducts = (
  index: Map<string, MatchProduct>,
  traces: Traces,
  signals: readonly Signal[],
  seconds: number,
) =>
  learn(
    [
      ...traceSignals(traces, (id) => {
        const product = index.get(id);
        return product && productFeatures(product);
      }),
      ...signals,
    ],
    seconds,
  );

/**
 * Личная поправка для выдачи поиска: сильнее всего меняет порядок среди равных.
 * Снимок делается один раз на заход, иначе список перестраивался бы под пальцем.
 */
export function personalOrder(
  db: MatchDb,
  traces: Traces,
  now: Date,
  signals: readonly Signal[] = [],
): { weight: (product: MatchProduct) => number; seed: string } {
  const seconds = Math.floor(now.getTime() / 1000);
  const index = productIndex(db);
  const { taste } = learnProducts(index, traces, signals, seconds);
  return {
    weight: (product) =>
      traces[product.i]?.hidden
        ? -2
        : 0.6 * affinity(productFeatures(product), taste) +
          0.4 * (freshness(traces[product.i], seconds) - 1),
    seed: now.toDateString(),
  };
}

interface Candidate {
  product: MatchProduct;
  category: MatchCategoryId;
  goal?: MatchGoalId;
  /** 1 — первый на своей полке. */
  base: number;
}

const wantsHair = (profile: UserProfile, bag: readonly CosmeticBagItem[]): boolean =>
  Boolean(profile.hairConcerns?.length || profile.hairType) ||
  bag.some((item) => /hair|shampoo|conditioner|scalp|leave_in/.test(item.productType));

/** Полки меняются только вместе с профилем, поэтому считаем их один раз. */
const shelves = new WeakMap<MatchDb, { key: string; candidates: Candidate[] }>();

function candidatesFor(db: MatchDb, profile: UserProfile, hair: boolean): Candidate[] {
  const key = JSON.stringify([
    profile.skinType,
    profile.sensitivity,
    profile.concerns,
    profile.hairConcerns,
    profile.scalpType,
    profile.allergies,
    profile.pregnancy,
    hair,
  ]);
  const known = shelves.get(db);
  if (known?.key === key) return known.candidates;

  const context = toMatchProfileContext(profile);
  const categories: MatchCategoryId[] = hair ? [...FACE, 'hair'] : FACE;
  const candidates = categories.flatMap((category) => {
    const goals = profileGoalForCategory(profile, category);
    const { results } = searchProducts(
      db.byCategory.get(category) ?? [],
      {
        raw: '',
        lang: 'ru',
        category,
        makeupRemover: false,
        eyeOnly: false,
        goals,
        traits: [],
        ingredients: [],
        textTerms: [],
        pregnancySafe: false,
        explicit: ['category'],
      },
      context,
      PER_SHELF,
    );
    return results.map((result, index) => ({
      product: result.product,
      category,
      goal: goals.find((goal) => (result.matchedConcerns as string[]).includes(goal)),
      base: 1 - index / PER_SHELF,
    }));
  });
  shelves.set(db, { key, candidates });
  return candidates;
}

const STEP_OF: Partial<Record<CosmeticBagItem['productType'], MatchCategoryId>> = {
  cleanser: 'cleanser',
  cream: 'cream',
  spf: 'spf',
};

export async function recommend({
  db,
  profile,
  traces,
  signals = [],
  bag,
  seed,
  now,
  limit,
  spare = 0,
  exclude,
}: RecommendInput): Promise<ProductPick[]> {
  const wanted = limit + spare;
  const seconds = Math.floor(now.getTime() / 1000);
  const index = productIndex(db);
  const { taste, sources } = learnProducts(index, traces, signals, seconds);
  const inUse = bag.filter((item) => !item.archived && !item.isPlaceholder);
  const owned = new Set(inUse.flatMap((item) => item.catalogProductId ?? []));
  const have = new Set(inUse.flatMap((item) => STEP_OF[item.productType] ?? []));
  // Пустая косметичка — не «пробел во всём»: человек просто ещё ничего не добавил.
  const gaps = new Set(inUse.length > 0 ? ESSENTIAL.filter((step) => !have.has(step)) : []);
  const sunny = !DARK_MONTHS.has(now.getMonth());

  const scored = candidatesFor(db, profile, wantsHair(profile, inUse))
    .filter(
      ({ product }) =>
        !owned.has(product.i) && !exclude?.has(product.i) && !traces[product.i]?.hidden,
    )
    .map((candidate) => {
      const { product, category, base } = candidate;
      const liking = affinity(productFeatures(product), taste);
      const score =
        0.34 * base +
        0.3 * liking +
        0.34 * freshness(traces[product.i], seconds) +
        0.3 * chance(seed, product.i) +
        // Фото помогает узнать средство на полке магазина.
        (product.img ? 0.16 : 0) +
        (gaps.has(category) ? 0.16 : 0) +
        (sunny && category === 'spf' ? 0.06 : 0);
      return { ...candidate, score };
    })
    .sort((a, b) => b.score - a.score || a.product.i.localeCompare(b.product.i));

  // Одно средство лежит на двух полках (тоник-эксфолиант): оставляем лучшее место.
  const taken = new Set<string>();
  const unique = scored.filter(({ product }) => !taken.has(product.i) && taken.add(product.i));
  // С запасом: большую часть отсеет проверка, подходит ли средство именно этому человеку.
  const shortlist = pickVaried(
    unique,
    wanted * 8,
    ({ product, category }) => [brandOf(product), category],
    [3, Math.ceil((wanted * 8) / 5)],
  );
  const good: typeof shortlist = [];
  for (const candidate of shortlist) {
    if (good.length >= wanted * 1.5) break;
    if (await isGoodPick(candidate.product, profile)) good.push(candidate);
  }
  // Один любимый компонент — повод для трети подборки, а не для всей.
  const picked = pickVaried(
    good,
    wanted,
    ({ product, category }) => [
      brandOf(product),
      category,
      reasonsFor(product, category).find(({ kind }) => kind === 'taste') ? 'taste' : product.i,
    ],
    [1, Math.max(1, Math.ceil(wanted / 4)), Math.ceil(wanted / 2)],
  );
  const told = new Map<string, number>();
  return picked.map(({ product, category, goal }) => {
    const reasons = reasonsFor(product, category, goal);
    // Десять раз «вы искали пантенол» ничего не объясняют: берём причину пореже.
    const reason =
      reasons.find((option) => (told.get(JSON.stringify(option)) ?? 0) < 2) ?? reasons[0];
    const key = JSON.stringify(reason);
    told.set(key, (told.get(key) ?? 0) + 1);
    return { product, category, reason };
  });

  /** Все правдивые причины, от самой важной. Последняя есть всегда. */
  function reasonsFor(
    product: MatchProduct,
    category: MatchCategoryId,
    goal?: MatchGoalId,
  ): PickReason[] {
    const reasons: PickReason[] = [];
    if (gaps.has(category)) reasons.push({ kind: 'gap', category });
    const liked = (product.hero ?? [])
      .map((active) => ({ active, value: taste.get(`a:${active}`) ?? 0 }))
      .filter(({ value }) => value > TOLD_TASTE)
      .sort((a, b) => b.value - a.value);
    for (const { active } of liked)
      reasons.push({ kind: 'taste', active, source: sources.get(`a:${active}`) ?? 'seen' });
    const brand = `b:${brandOf(product)}`;
    if ((taste.get(brand) ?? 0) > TOLD_TASTE)
      reasons.push({ kind: 'brand', brand: product.b, source: sources.get(brand) ?? 'seen' });
    if (goal) reasons.push({ kind: 'goal', goal });
    if (sunny && category === 'spf') reasons.push({ kind: 'sun' });
    reasons.push({ kind: 'formula' });
    return reasons;
  }
}
