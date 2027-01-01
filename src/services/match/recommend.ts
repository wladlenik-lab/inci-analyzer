/**
 * «Для вас»: подборка, которая меняется.
 *
 * Базу даёт тот же поиск, что и выдача: цель из профиля, качество состава. Поверх
 * ложатся вкус (что открывали и откладывали), свежесть (показанное отдыхает),
 * пробелы в уходе и время года. Безопасность проверяется последней и не
 * обсуждается: через `adviceFit`, на нём же стоит `isAdvisable`.
 */
import type { CosmeticBagItem, UserProfile } from '../../types';
import type { Traces } from '../interest/interestStore';
import { affinity, chance, freshness, learnTaste, pickVaried } from '../interest/taste';
import { adviceFit } from './fitFirst';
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
/** Октябрь–март: солнце слабое, месяцы считаются с нуля. */
const DARK_MONTHS = new Set([9, 10, 11, 0, 1, 2]);

export type PickReason =
  | { kind: 'gap'; category: MatchCategoryId }
  | { kind: 'taste'; active: string }
  | { kind: 'brand'; brand: string }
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
  bag: readonly CosmeticBagItem[];
  /** Меняется с каждой новой подборкой. */
  seed: string;
  now: Date;
  limit: number;
  /** Уже на экране или в прошлой подборке. */
  exclude?: ReadonlySet<string>;
}

const brandOf = (product: MatchProduct): string => product.b.toLowerCase();

/** По каким признакам запоминаем вкус. */
export const productFeatures = (product: MatchProduct): string[] => [
  `b:${brandOf(product)}`,
  ...product.c.map((category) => `c:${category}`),
  ...(product.hero ?? []).slice(0, 4).map((inci) => `a:${inci}`),
];

const indexes = new WeakMap<MatchDb, Map<string, MatchProduct>>();
export function productIndex(db: MatchDb): Map<string, MatchProduct> {
  let index = indexes.get(db);
  if (!index) {
    index = new Map(db.products.map((product) => [product.i, product]));
    indexes.set(db, index);
  }
  return index;
}

/**
 * Личная поправка для выдачи поиска: сильнее всего меняет порядок среди равных.
 * Снимок делается один раз на заход, иначе список перестраивался бы под пальцем.
 */
export function personalOrder(
  db: MatchDb,
  traces: Traces,
  now: Date,
): { weight: (product: MatchProduct) => number; seed: string } {
  const seconds = Math.floor(now.getTime() / 1000);
  const index = productIndex(db);
  const taste = learnTaste(
    traces,
    (id) => {
      const product = index.get(id);
      return product && productFeatures(product);
    },
    seconds,
  );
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
  bag,
  seed,
  now,
  limit,
  exclude,
}: RecommendInput): Promise<ProductPick[]> {
  const seconds = Math.floor(now.getTime() / 1000);
  const index = productIndex(db);
  const taste = learnTaste(
    traces,
    (id) => {
      const product = index.get(id);
      return product && productFeatures(product);
    },
    seconds,
  );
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
  const unique = [...new Map(scored.toReversed().map((c) => [c.product.i, c])).values()].sort(
    (a, b) => b.score - a.score || a.product.i.localeCompare(b.product.i),
  );
  // С запасом: часть отсеет проверка безопасности.
  const shortlist = pickVaried(
    unique,
    limit * 4,
    ({ product, category }) => [brandOf(product), category],
    [2, Math.max(2, Math.ceil((limit * 4) / 5))],
  );

  const good: typeof shortlist = [];
  const withCaveats: typeof shortlist = [];
  for (const candidate of shortlist) {
    if (good.length >= limit * 2) break;
    const fit = await adviceFit(candidate.product, profile);
    if (fit) (fit === 'caution' ? withCaveats : good).push(candidate);
  }
  // «С оговорками» показываем, только если без оговорок не набралось.
  const safe = [...good, ...withCaveats];
  return pickVaried(safe, limit, ({ product, category }) => [brandOf(product), category], [
    1,
    Math.max(1, Math.ceil(limit / 4)),
  ]).map(({ product, category, goal }) => ({
    product,
    category,
    reason: reasonFor(product, category, goal),
  }));

  function reasonFor(
    product: MatchProduct,
    category: MatchCategoryId,
    goal?: MatchGoalId,
  ): PickReason {
    if (gaps.has(category)) return { kind: 'gap', category };
    const liked = (product.hero ?? [])
      .map((inci) => ({ inci, value: taste.get(`a:${inci}`) ?? 0 }))
      .sort((a, b) => b.value - a.value)[0];
    if (liked && liked.value > 0.35) return { kind: 'taste', active: liked.inci };
    if ((taste.get(`b:${brandOf(product)}`) ?? 0) > 0.35)
      return { kind: 'brand', brand: product.b };
    if (goal) return { kind: 'goal', goal };
    if (sunny && category === 'spf') return { kind: 'sun' };
    return { kind: 'formula' };
  }
}
