/**
 * Подборки в «Топах»: «Для мороза», «Из Кореи», «Марка недели». Витрина меняется сама:
 * личные стоят первыми, сезонные приходят по месяцам, остальные чередуются по дням.
 */
import type { UserProfile } from '../../types';
import { favoritesIn, type FavoriteActive } from '../ingredients/favoriteActives';
import { chance } from '../interest/taste';
import { INCI } from './chartScore';
import type { MatchGoalId } from './faceTypes';
import { profileGoalForCategory } from './profileContext';
import type { MatchCategoryId } from './productsCompile';
import { brandOriginOf, originMatchesRegion } from './query/brandOrigin';
import { supportsGoal } from './query/searchProducts';
import type { MatchProduct } from './types';

export type CollectionId =
  | 'mine'
  | 'goal'
  | 'frost'
  | 'acids'
  | 'sun'
  | 'light'
  | 'vitaminC'
  | 'calm'
  | 'korea'
  | 'budget'
  | 'short'
  | 'peptides'
  | 'scalp'
  | 'mask'
  | 'eyes'
  | 'brand'
  | 'fresh';

export interface Collection {
  id: CollectionId;
  /** Для заголовка: марка недели или цель из анкеты. */
  brand?: string;
  goal?: MatchGoalId;
  fits: (product: MatchProduct) => boolean;
  /** Для ленты: средство стоит только в одной из показанных подборок. */
  rail: (product: MatchProduct) => boolean;
}

const SHOWN = 6;
/** Подборку из трёх средств листать незачем. */
const ENOUGH = 6;
const STRONG = 80;
const FRESH_DAYS = 45;

const starts = (product: MatchProduct, re: RegExp, within: number): boolean =>
  product.ci.slice(0, within).some((name) => re.test(name));
const on = (product: MatchProduct, ...shelves: MatchCategoryId[]): boolean =>
  shelves.some((shelf) => product.c.includes(shelf));
const calm = (product: MatchProduct): boolean =>
  ['no-fragrance', 'no-alcohol', 'no-essential-oils'].every((trait) => product.tr.includes(trait));

/** Месяцы с нуля: в какие подборка к месту. Нет в списке — круглый год. */
const SEASON: Partial<Record<CollectionId, readonly number[]>> = {
  frost: [10, 11, 0, 1, 2],
  acids: [8, 9, 10, 11, 0, 1, 2],
  sun: [3, 4, 5, 6, 7, 8],
  light: [4, 5, 6, 7],
  vitaminC: [1, 2, 3, 4],
};

function brandOfWeek(products: readonly MatchProduct[], now: Date): string | undefined {
  const strong = new Map<string, number>();
  for (const product of products)
    if ((product.q ?? 0) >= 85 && product.img)
      strong.set(product.b, (strong.get(product.b) ?? 0) + 1);
  const week = String(Math.floor(now.getTime() / (7 * 86_400_000)));
  return [...strong]
    .filter(([, count]) => count >= ENOUGH)
    .map(([brand]) => brand)
    .sort((a, b) => chance(week, b) - chance(week, a) || a.localeCompare(b))[0];
}

export function collectionsFor({
  products,
  profile,
  favorites,
  now,
}: {
  products: readonly MatchProduct[];
  profile: UserProfile;
  favorites: readonly FavoriteActive[];
  now: Date;
}): Collection[] {
  const goal = profileGoalForCategory(profile, 'serum')[0];
  const brand = brandOfWeek(products, now);
  const freshAfter = new Date(now.getTime() - FRESH_DAYS * 86_400_000).toISOString().slice(0, 10);
  const all: Omit<Collection, 'rail'>[] = [
    { id: 'mine', fits: (p) => favoritesIn({ ci: p.ci.slice(0, 15) }, favorites).length > 0 },
    { id: 'goal', goal, fits: (p) => on(p, 'serum', 'cream', 'toner') && supportsGoal(p, goal) },
    {
      id: 'frost',
      fits: (p) => on(p, 'cream', 'serum') && !on(p, 'spf') && starts(p, INCI.lipids, 15),
    },
    {
      id: 'acids',
      fits: (p) =>
        on(p, 'serum', 'toner', 'cream', 'exfoliant', 'pads') &&
        !on(p, 'hair', 'spf') &&
        (starts(p, INCI.acids, 8) || starts(p, INCI.retinoids, 25)),
    },
    { id: 'sun', fits: (p) => on(p, 'spf') && p.ci.some((name) => INCI.modernUv.test(name)) },
    {
      id: 'light',
      fits: (p) => on(p, 'toner', 'serum') && starts(p, INCI.hydration, 10),
    },
    { id: 'vitaminC', fits: (p) => on(p, 'serum', 'cream') && starts(p, INCI.vitaminC, 10) },
    {
      id: 'calm',
      fits: (p) => on(p, 'serum', 'cream', 'toner') && calm(p) && starts(p, INCI.soothing, 12),
    },
    { id: 'korea', fits: (p) => originMatchesRegion(brandOriginOf(p.b), 'korean') },
    { id: 'budget', fits: (p) => p.t === 0 && (p.q ?? 0) >= 85 },
    { id: 'short', fits: (p) => p.ci.length >= 4 && p.ci.length <= 15 && !on(p, 'hair') },
    {
      id: 'peptides',
      fits: (p) => on(p, 'serum', 'cream') && starts(p, INCI.peptides, 30),
    },
    { id: 'scalp', fits: (p) => on(p, 'hair') && (p.hc === 'scalp' || p.hc === 'hair_serum') },
    { id: 'mask', fits: (p) => on(p, 'mask', 'pads') },
    { id: 'eyes', fits: (p) => p.eye === 1 },
    { id: 'brand', brand, fits: (p) => p.b === brand },
    { id: 'fresh', fits: (p) => (p.firstSeen ?? '') >= freshAfter },
  ];

  const month = now.getMonth();
  const day = now.toDateString();
  const strong = products.filter((p) => (p.q ?? 0) >= STRONG);
  const sizes = new Map(all.map(({ id, fits }) => [id, strong.filter(fits).length]));
  const worth = ({ id }: Pick<Collection, 'id'>): boolean => {
    if (id === 'mine' && favorites.length === 0) return false;
    if (id === 'goal' && !goal) return false;
    if (id === 'brand' && !brand) return false;
    if (SEASON[id] && !SEASON[id].includes(month)) return false;
    const found = sizes.get(id)!;
    // «Новое», в которое попала половина каталога, никого не удивит.
    return found >= ENOUGH && (id !== 'fresh' || found < strong.length / 4);
  };
  const order = ({ id }: Pick<Collection, 'id'>): number =>
    (id === 'mine' ? 30 : 0) +
    (id === 'goal' ? 20 : 0) +
    (SEASON[id] ? 1.2 : 0) +
    (id === 'brand' ? 0.6 : 0) +
    chance(day, id);
  const shown = all
    .filter(worth)
    .sort((a, b) => order(b) - order(a))
    .slice(0, SHOWN);
  // Сильный крем подходит сразу в четыре подборки и открывал бы их все. На неделю он
  // достаётся одной, и чем меньше подборка, тем вернее ей.
  const week = Math.floor(now.getTime() / (7 * 86_400_000));
  const homes = new Map<string, CollectionId | undefined>();
  const homeOf = (product: MatchProduct): CollectionId | undefined => {
    if (!homes.has(product.i)) {
      let best: CollectionId | undefined;
      let top = -1;
      for (const { id, fits } of shown) {
        if (!fits(product)) continue;
        const key = chance(`${week}|${id}`, product.i) ** (sizes.get(id)! / 100);
        if (key > top) [best, top] = [id, key];
      }
      homes.set(product.i, best);
    }
    return homes.get(product.i);
  };
  return shown.map((set) => ({ ...set, rail: (product) => homeOf(product) === set.id }));
}
