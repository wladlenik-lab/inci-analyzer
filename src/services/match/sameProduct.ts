/**
 * Узнаёт в разборе средство из каталога, чтобы показать его фото. Чужое фото хуже
 * рисунка, поэтому совпасть должно название целиком или почти весь состав.
 */
import type { MatchDb } from './productDb';
import type { MatchProduct } from './types';

const SAME_SHARE = 0.85;
/** По трём компонентам средство не узнать: вода, глицерин и ниацинамид есть у всех. */
const MIN_LIST = 6;
/** По началу списка отбираем кандидатов: оно у средства самое устойчивое. */
const HEAD = 3;

const namesOf = (composition: string): string[] =>
  composition
    .toLowerCase()
    .split(/[,;\n]/)
    .map((name) => name.trim().replace(/\.$/, ''))
    .filter(Boolean);

const titleOf = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

interface Lookup {
  byTitle: Map<string, MatchProduct>;
  byHead: Map<string, MatchProduct[]>;
}
const lookups = new WeakMap<MatchDb, Lookup>();

const inciOf = (product: MatchProduct): string[] => product.face?.rawInci ?? product.ci;

function lookupOf(db: MatchDb): Lookup {
  const known = lookups.get(db);
  if (known) return known;
  const lookup: Lookup = { byTitle: new Map(), byHead: new Map() };
  for (const product of db.products) {
    const title = titleOf(`${product.b}${product.n}`);
    // Из одинаковых названий берём то, у которого есть фото.
    if (!lookup.byTitle.get(title)?.img) lookup.byTitle.set(title, product);
    const head = inciOf(product).slice(0, HEAD).join().toLowerCase();
    lookup.byHead.set(head, [...(lookup.byHead.get(head) ?? []), product]);
  }
  lookups.set(db, lookup);
  return lookup;
}

export function findSameProduct(
  db: MatchDb,
  { name, rawComposition }: { name?: string; rawComposition?: string },
): MatchProduct | null {
  const { byTitle, byHead } = lookupOf(db);
  const named = name && byTitle.get(titleOf(name));
  if (named) return named;

  const list = [...new Set(namesOf(rawComposition ?? ''))];
  if (list.length < MIN_LIST) return null;
  const mine = new Set(list);
  let best: MatchProduct | null = null;
  let bestShare = SAME_SHARE;
  for (const product of byHead.get(list.slice(0, HEAD).join()) ?? []) {
    const theirs = new Set(inciOf(product).map((inci) => inci.toLowerCase()));
    const common = [...theirs].filter((inci) => mine.has(inci)).length;
    const share = common / (mine.size + theirs.size - common);
    if (share > bestShare || (share === bestShare && !best)) [best, bestShare] = [product, share];
  }
  return best;
}
