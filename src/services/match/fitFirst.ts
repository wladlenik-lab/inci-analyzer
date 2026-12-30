/**
 * Приложение не советует то, что само же называет «Не подходит». Ранжировщик смотрит на
 * цель и чистоту состава, а ответ карточки ещё и на кожу человека, поэтому верх каждого
 * списка сверяем с ним.
 */
import type { ProductType, UserProfile } from '../../types';
import { requestGlance } from '../productGlance';
import type { FitStatus } from '../scoring/personalFit';
import type { MatchDb } from './productDb';
import { profileGoalForCategory, toMatchProfileContext } from './profileContext';
import { parseMatchQuery } from './query/parseMatchQuery';
import { searchProducts } from './query/searchProducts';
import {
  matchProductType,
  matchShelfForProductType,
  type RoutineBuildResult,
} from './routineBuilder';
import type { MatchProduct } from './types';

/** Столько мест сверху проверяем: дальше человек видит метку на самой карточке. */
export const CHECKED_TOP = 20;

async function fitOf(product: MatchProduct, profile: UserProfile): Promise<FitStatus | null> {
  return (await requestGlance({ catalogId: product.i }, profile))?.fit ?? null;
}

export const isUnsuitable = async (product: MatchProduct, profile: UserProfile): Promise<boolean> =>
  (await fitOf(product, profile)) === 'avoid';

/** Советовать можно только проверенное: не посчитали — значит, не советуем. */
export async function isAdvisable(product: MatchProduct, profile: UserProfile): Promise<boolean> {
  const fit = await fitOf(product, profile);
  return fit !== null && fit !== 'avoid';
}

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

const SPARE = 3;

/** Замена с той же полки, если все кандидаты шага человеку не подошли. */
async function spareFor(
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
  const found: MatchProduct[] = [];
  for (const { product } of results) {
    if (await isAdvisable(product, profile)) found.push(product);
    if (found.length === SPARE) break;
  }
  return found;
}

/**
 * В шагах ухода остаются только подходящие средства. Нет ни одного — шаг пустой:
 * беременной лучше не увидеть сыворотки вовсе, чем увидеть сыворотку с ретиноидом.
 */
export async function suitableRoutine(
  build: RoutineBuildResult,
  db: MatchDb,
  profile: UserProfile,
): Promise<RoutineBuildResult> {
  if (!needsFitCheck(profile)) return build;
  const picks = [];
  const unmet = new Set(build.unmet);
  for (const pick of build.picks) {
    const good: MatchProduct[] = [];
    for (const candidate of [pick.product, ...pick.alternates])
      if (candidate && (await isAdvisable(candidate, profile))) good.push(candidate);
    const spare = good.length > 0 ? null : await spareFor(pick.productType, db, profile);
    const [product = null, ...alternates] = spare ?? good;
    if (!product && pick.required) unmet.add(pick.productType);
    // Запасное средство подобрано по коже, а не под активы цели: не приписываем их ему.
    picks.push({ ...pick, product, alternates, actives: spare ? [] : pick.actives });
  }
  return { ...build, picks, unmet: [...unmet] };
}
