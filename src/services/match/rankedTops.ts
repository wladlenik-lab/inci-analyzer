/**
 * Порядок топа — по тому же баллу, что в карточке средства. Быстрый отбор и очередь среди
 * равных даёт `buildFormulaTops`, здесь убираем неподходящее и сравниваем с прошлой неделей.
 */
import type { UserProfile } from '../../types';
import { requestGlance } from '../productGlance';
import { rejectedByPlan } from './fitFirst';
import { buildFormulaTops, type FormulaTopsQuery, type TopFormulaEntry } from './formulaTops';
import { toMatchProfileContext } from './profileContext';
import type { MatchProduct } from './types';

export interface RankedEntry extends TopFormulaEntry {
  /** На сколько мест поднялось за неделю; `new` — неделю назад в топе не было. */
  move: number | 'new';
}

export interface RankedTop {
  entries: RankedEntry[];
  /** Сколько сильных составов убрали: этому человеку они не подходят. */
  hidden: number;
}

const WEEK = 7 * 86_400_000;

/** Запас кандидатов: часть отсеется как неподходящая. Ленте хватает меньшего. */
const poolFor = (limit: number): number => Math.min(45, limit * 2 + 4);

export async function rankedTop(
  products: MatchProduct[],
  query: FormulaTopsQuery,
  profile: UserProfile,
  isWanted: () => boolean = () => true,
): Promise<RankedTop | null> {
  const limit = query.limit ?? 25;
  const now = query.now ?? new Date();
  const context = toMatchProfileContext(profile);
  const size = poolFor(limit);
  const pool = buildFormulaTops(products, { ...query, now, limit: size }, context);
  const scored: Array<{ entry: TopFormulaEntry; score: number }> = [];
  let hidden = 0;
  for (const entry of pool) {
    const glance = await requestGlance({ catalogId: entry.product.i }, profile, isWanted);
    if (!isWanted()) return null;
    // Без балла в топе делать нечего: состав распознан слишком плохо.
    if (!glance || glance.score === null) continue;
    if (glance.fit === 'avoid' || rejectedByPlan(entry.product, profile)) hidden++;
    else scored.push({ entry, score: glance.score });
  }
  // Каталожный балл округлён, точный даёт разбор: 9/10 не должно стоять выше 10/10.
  scored.sort((a, b) => b.score - a.score || a.entry.rank - b.entry.rank);
  const before = placesWeekAgo();
  return {
    entries: scored.slice(0, limit).map(({ entry }, index) => {
      const was = before.get(entry.product.i);
      return { ...entry, rank: index + 1, move: was === undefined ? 'new' : was - index };
    }),
    hidden,
  };

  /** Тот же расчёт на прошлую неделю среди тех, кто человеку подходит. */
  function placesWeekAgo(): Map<string, number> {
    const then = new Date(now.getTime() - WEEK);
    const scores = new Map(scored.map(({ entry, score }) => [entry.product.i, score]));
    const old = buildFormulaTops(
      products.filter(({ firstSeen }) => !firstSeen || Date.parse(firstSeen) <= then.getTime()),
      { ...query, now: then, limit: size * 2 },
      context,
    ).filter(({ product }) => scores.has(product.i));
    old.sort((a, b) => scores.get(b.product.i)! - scores.get(a.product.i)! || a.rank - b.rank);
    return new Map(old.map(({ product }, index) => [product.i, index]));
  }
}
