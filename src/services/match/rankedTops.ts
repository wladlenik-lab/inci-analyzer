/**
 * Порядок топа — по тому же баллу, что в карточке средства. Быстрый отбор даёт
 * `buildFormulaTops` (чистота состава из каталога), точный балл считает разбор: иначе на
 * первом месте стояло бы 9/10, а на втором 10/10.
 */
import type { UserProfile } from '../../types';
import { requestGlance } from '../productGlance';
import { rejectedByPlan } from './fitFirst';
import { buildFormulaTops, type FormulaTopsQuery, type TopFormulaEntry } from './formulaTops';
import { toMatchProfileContext } from './profileContext';
import type { MatchProduct } from './types';

export interface RankedTop {
  entries: TopFormulaEntry[];
  /** Сколько сильных составов убрали: этому человеку они не подходят. */
  hidden: number;
}

/** Запас кандидатов: часть отсеется как неподходящая. Ленте хватает меньшего. */
const poolFor = (limit: number): number => Math.min(45, limit * 2 + 4);

export async function rankedTop(
  products: MatchProduct[],
  query: FormulaTopsQuery,
  profile: UserProfile,
  isWanted: () => boolean = () => true,
): Promise<RankedTop | null> {
  const limit = query.limit ?? 25;
  const pool = buildFormulaTops(
    products,
    { ...query, limit: poolFor(limit) },
    toMatchProfileContext(profile),
  );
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
  const photo = ({ product }: TopFormulaEntry) => (product.img ? 1 : 0);
  scored.sort(
    (a, b) => b.score - a.score || photo(b.entry) - photo(a.entry) || a.entry.rank - b.entry.rank,
  );
  return {
    entries: scored.slice(0, limit).map(({ entry }, index) => ({ ...entry, rank: index + 1 })),
    hidden,
  };
}
