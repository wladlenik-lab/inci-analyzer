/**
 * Приложение не советует то, что само же называет «Не подходит». Ранжировщик смотрит на
 * цель и чистоту состава, а ответ карточки ещё и на кожу человека, поэтому верх каждого
 * списка сверяем с ним.
 */
import type { UserProfile } from '../../types';
import { requestGlance } from '../productGlance';
import { classifyItem, PREGNANCY_UNSAFE_TAGS } from '../routine/ingredientTags';
import type { FitStatus } from '../scoring/personalFit';
import { matchProductType, toBagItem } from './routineBuilder';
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
