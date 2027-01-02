/**
 * Приложение не советует то, что само же называет «Не подходит». Ранжировщик смотрит на
 * цель и чистоту состава, а ответ карточки ещё и на кожу человека, поэтому верх каждого
 * списка сверяем с ним.
 */
import type { ProductType, UserProfile } from '../../types';
import { requestGlance } from '../productGlance';
import { classifyItem, PREGNANCY_UNSAFE_TAGS } from '../routine/ingredientTags';
import type { FitStatus } from '../scoring/personalFit';
import type { MatchDb } from './productDb';
import { profileGoalForCategory, toMatchProfileContext } from './profileContext';
import { parseMatchQuery } from './query/parseMatchQuery';
import { searchProducts } from './query/searchProducts';
import { matchProductType, matchShelfForProductType, toBagItem } from './routineBuilder';
import type { ResolvedStep, RoutineSelection } from './routineProducts';
import type { MatchProduct } from './types';

/** Столько мест сверху проверяем: дальше человек видит метку на самой карточке. */
export const CHECKED_TOP = 20;

async function fitOf(product: MatchProduct, profile: UserProfile): Promise<FitStatus | null> {
  const glance = await requestGlance({ catalogId: product.i }, profile);
  // База не загрузилась — это не «ничего не подошло»: экран обязан сказать про сбой.
  if (glance === undefined) throw new Error('fit check failed');
  return glance?.fit ?? null;
}

export const isUnsuitable = async (product: MatchProduct, profile: UserProfile): Promise<boolean> =>
  (await fitOf(product, profile)) === 'avoid';

/**
 * План дня строже карточки: салициловую кислоту беременной он откладывает, хотя карточка
 * говорит «с оговорками». Советовать средство, чтобы тут же его отложить, нельзя.
 */
export const rejectedByPlan = (product: MatchProduct, profile: UserProfile): boolean =>
  Boolean(profile.pregnancy) &&
  classifyItem(toBagItem(product, matchProductType(product), 'both')).some((tag) =>
    PREGNANCY_UNSAFE_TAGS.includes(tag),
  );

/** Ответ «Подходит мне?» для совета. null — советовать нельзя: не посчитали или не подходит. */
export async function adviceFit(
  product: MatchProduct,
  profile: UserProfile,
): Promise<Exclude<FitStatus, 'avoid'> | null> {
  if (rejectedByPlan(product, profile)) return null;
  const fit = await fitOf(product, profile);
  return fit === 'avoid' ? null : fit;
}

/** Из десяти. Ниже состав слабоват, чтобы предлагать его самим. */
export const GOOD_SCORE = 7;

/**
 * Для подборок «вам» мерка строже совета: без оговорок и с хорошим составом. Анкеты
 * нет — сверять не с чем, тогда решает один балл.
 */
export async function isGoodPick(product: MatchProduct, profile: UserProfile): Promise<boolean> {
  if (rejectedByPlan(product, profile)) return false;
  const glance = await requestGlance({ catalogId: product.i }, profile);
  if (glance === undefined) throw new Error('fit check failed');
  if (!glance || (glance.score ?? 0) < GOOD_SCORE) return false;
  return glance.fit === 'good' || (glance.fit === 'unknown' && !needsFitCheck(profile));
}

/** Советовать можно только проверенное: не посчитали — значит, не советуем. */
export const isAdvisable = async (product: MatchProduct, profile: UserProfile): Promise<boolean> =>
  (await adviceFit(product, profile)) !== null;

/** Неподходящие из верха списка уходят вниз этого же верха, остальной порядок прежний. */
export async function suitableFirst<T>(
  list: T[],
  productOf: (entry: T) => MatchProduct,
  profile: UserProfile,
): Promise<T[]> {
  if (!needsFitCheck(profile)) return list;
  const good: T[] = [];
  const bad: T[] = [];
  for (const entry of list.slice(0, CHECKED_TOP))
    ((await isUnsuitable(productOf(entry), profile)) ? bad : good).push(entry);
  return bad.length === 0 ? list : [...good, ...bad, ...list.slice(CHECKED_TOP)];
}

/** Есть ли по чему проверять: анкета, беременность или аллергия. */
export const needsFitCheck = (profile: UserProfile): boolean =>
  Boolean(profile.personalized || profile.pregnancy || profile.allergies?.length);

/** Из предложенного оставляет только то, что человеку можно советовать, в том же порядке. */
export async function advisableOnly<T>(
  list: T[],
  productOf: (entry: T) => MatchProduct,
  profile: UserProfile,
  limit = list.length,
): Promise<T[]> {
  if (!needsFitCheck(profile)) return list.slice(0, limit);
  const good: T[] = [];
  for (const entry of list) {
    if (good.length === limit) break;
    if (await isAdvisable(productOf(entry), profile)) good.push(entry);
  }
  return good;
}

const SPARES = 4;

/** Замена с той же полки, если все кандидаты шага человеку не подошли. */
async function sparesFor(
  type: ProductType,
  db: MatchDb,
  profile: UserProfile,
): Promise<MatchProduct[]> {
  const shelf = matchShelfForProductType(type);
  if (!shelf) return [];
  const { results } = searchProducts(
    (db.byCategory.get(shelf.cat) ?? []).filter((product) => matchProductType(product) === type),
    {
      ...parseMatchQuery('', []),
      category: shelf.cat,
      hairSub: shelf.hairSub,
      goals: profileGoalForCategory(profile, shelf.cat),
    },
    toMatchProfileContext(profile),
    CHECKED_TOP,
  );
  const products = results.map(({ product }) => product);
  return advisableOnly(products, (product) => product, profile, SPARES);
}

/**
 * Единственная дверь, через которую средство попадает в шаг ухода. Первая сборка,
 * «Пересобрать», замена и просьба «от такой-то марки» приходят сюда уже готовыми шагами,
 * поэтому ни одна кнопка не может вернуть беременной сыворотку с ретиноидом.
 * Нет ни одного подходящего — шаг пустой: это честнее, чем предложить неподходящее.
 */
export async function suitableSteps(
  steps: ResolvedStep[],
  selection: RoutineSelection,
  db: MatchDb,
  profile: UserProfile,
): Promise<ResolvedStep[]> {
  if (!needsFitCheck(profile)) return steps;
  const checked = [];
  for (const step of steps) {
    const candidates = step.candidates.slice(0, CHECKED_TOP);
    if (step.product && !candidates.includes(step.product)) candidates.push(step.product);
    checked.push({
      step,
      good: await advisableOnly(candidates, (product) => product, profile),
    });
  }
  // Сначала места занимают средства, которые остались на своих шагах, и первым — выбор
  // самого человека: иначе в уход дважды встала бы одна и та же сыворотка.
  const used = new Set<string>();
  const kept = new Set<string>();
  const isChosen = (step: ResolvedStep) => step.product?.i === selection.replaced[step.key];
  for (const byHand of [true, false])
    for (const { step, good } of checked) {
      const { product, key } = step;
      if (!product || isChosen(step) !== byHand || !good.includes(product)) continue;
      if (!byHand && used.has(product.i)) continue;
      used.add(product.i);
      kept.add(key);
    }
  const ready: ResolvedStep[] = [];
  for (const { step, good } of checked) {
    if (kept.has(step.key)) {
      ready.push({ ...step, candidates: good });
      continue;
    }
    // По просьбе человека ищем только то, что он назвал: чужая марка — не ответ.
    const spare = good.length === 0 && !step.query && Boolean(step.product);
    const candidates = spare ? await sparesFor(step.pick.productType, db, profile) : good;
    const product =
      candidates.find(({ i }) => i === selection.replaced[step.key]) ??
      candidates.find(({ i }) => !used.has(i)) ??
      // Человек сам назвал марку, а у неё одно такое средство: пусть будет и утром, и вечером.
      (step.query ? candidates[0] : undefined) ??
      null;
    if (product) used.add(product.i);
    ready.push({
      ...step,
      // Запасное средство подобрано по коже, а не под активы цели: не приписываем их ему.
      pick: spare ? { ...step.pick, actives: [] } : step.pick,
      product,
      candidates: product ? candidates : [],
      noneFits: !product && step.candidates.length > 0,
    });
  }
  return ready;
}
