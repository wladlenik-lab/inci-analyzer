/**
 * Топы по составу: быстрый отбор по каталогу. Сначала балл формулы, среди равных порядок
 * считает `chartScore` на сегодняшний день. Аллергии и беременность из профиля учтены всегда.
 */
import { onShelf } from './shelves';
import type { GoalResult } from './goalEngine';
import type { MatchProduct, MatchProfileContext } from './types';
import { isNonCareProduct, type MatchCategoryId } from './productsCompile';
import { favoritesIn, type FavoriteActive } from '../ingredients/favoriteActives';
import { chartScore } from './chartScore';
import { allergyBlocked } from './faceRanking';
import { brandOriginOf, originMatchesRegion } from './query/brandOrigin';
import { cheapestOffer, demandOf } from './query/searchProducts';

export type TopCategoryFilter =
  | 'all'
  | 'serum'
  | 'cream'
  | 'spf'
  | 'cleanser'
  | 'toner'
  | 'exfoliant'
  | 'hair';

export type TopPropertyFilter =
  | 'fragrance_free'
  | 'sensitive'
  | 'pregnancy_safe'
  | 'budget'
  | 'korean';

export type TopActiveFilter =
  | 'any'
  | 'niacinamide'
  | 'retinol'
  | 'acids'
  | 'ceramides'
  | 'vitamin_c'
  | 'modern_uv';

export interface FormulaTopsQuery {
  category: TopCategoryFilter;
  properties: TopPropertyFilter[];
  active: TopActiveFilter;
  limit?: number;
  /** Только с этими активами: избранные, выбранные в шторке. */
  mine?: readonly FavoriteActive[];
  /** Подборка: своё правило отбора. */
  only?: (product: MatchProduct) => boolean;
  /** На какой день считать порядок. */
  now?: Date;
}

/** Что выбрано в шторке рейтинга. */
export interface TopsChoice {
  category: TopCategoryFilter;
  properties: TopPropertyFilter[];
  active: TopActiveFilter;
  /** Ключи избранных активов. */
  mine: string[];
}

export const NO_CHOICE: TopsChoice = { category: 'all', properties: [], active: 'any', mine: [] };

export interface TopFormulaEntry {
  rank: number;
  product: MatchProduct;
  formulaScore: number;
  hygieneQ: number;
  calmTraits: string[];
  matchedActive: string | null;
  result: GoalResult;
}

export const TOP_CATEGORIES: readonly TopCategoryFilter[] = [
  'all',
  'serum',
  'cream',
  'spf',
  'cleanser',
  'toner',
  'exfoliant',
  'hair',
];

export const TOP_PROPERTIES: readonly TopPropertyFilter[] = [
  'fragrance_free',
  'sensitive',
  'pregnancy_safe',
  'budget',
  'korean',
];

export const TOP_ACTIVES: readonly TopActiveFilter[] = [
  'any',
  'niacinamide',
  'retinol',
  'acids',
  'ceramides',
  'vitamin_c',
  'modern_uv',
];

/** Minimum hygiene score required to enter an INCI Top leaderboard. */
export const MIN_TOP_QUALITY = 72;
const MAX_PER_BRAND = 2;

const ACTIVE_MARKERS: Record<Exclude<TopActiveFilter, 'any'>, readonly string[]> = {
  niacinamide: ['niacinamide'],
  retinol: ['retinol', 'retinal', 'retinaldehyde', 'hydroxypinacolone retinoate', 'bakuchiol'],
  acids: [
    'salicylic acid',
    'glycolic acid',
    'lactic acid',
    'mandelic acid',
    'azelaic acid',
    'gluconolactone',
    'lactobionic acid',
  ],
  ceramides: [
    'ceramide np',
    'ceramide ap',
    'ceramide eop',
    'ceramide ng',
    'ceramide ns',
    'ceramide eos',
    'ceramide 3',
  ],
  vitamin_c: [
    'ascorbic acid',
    '3-o-ethyl ascorbic acid',
    'ascorbyl glucoside',
    'sodium ascorbyl phosphate',
    'magnesium ascorbyl phosphate',
    'ascorbyl tetraisopalmitate',
    'tetrahexyldecyl ascorbate',
  ],
  modern_uv: [
    'bis-ethylhexyloxyphenol methoxyphenyl triazine',
    'diethylamino hydroxybenzoyl hexyl benzoate',
    'ethylhexyl triazone',
    'methylene bis-benzotriazolyl tetramethylbutylphenol',
    'diethylhexyl butamido triazone',
    'tris-biphenyl triazine',
  ],
};

const CALM_TRAITS = ['no-fragrance', 'no-alcohol', 'no-essential-oils'] as const;

function findActiveMatch(
  product: MatchProduct,
  active: TopActiveFilter,
): { name: string; position: number } | null {
  if (active === 'any') return null;
  const needles = ACTIVE_MARKERS[active];
  for (let i = 0; i < product.ci.length; i++) {
    const token = product.ci[i].toLowerCase();
    if (needles.includes(token)) {
      return { name: product.ci[i], position: i };
    }
  }
  return null;
}

function matchesProperty(product: MatchProduct, prop: TopPropertyFilter): boolean {
  switch (prop) {
    case 'fragrance_free':
      return product.tr.includes('no-fragrance') && product.tr.includes('no-essential-oils');
    case 'sensitive':
      return (
        product.tr.includes('no-fragrance') &&
        product.tr.includes('no-alcohol') &&
        product.tr.includes('no-essential-oils')
      );
    case 'pregnancy_safe':
      return product.p !== 1 && product.face?.pregnancy !== 'avoid';
    case 'budget':
      return product.t <= 1;
    case 'korean':
      return originMatchesRegion(brandOriginOf(product.b), 'korean');
  }
}

/**
 * Compute ranked INCI Formula Tops for the requested category, property chips,
 * and optional active spotlight.
 */
export function buildFormulaTops(
  products: MatchProduct[],
  query: FormulaTopsQuery,
  profile: MatchProfileContext,
): TopFormulaEntry[] {
  const limit = query.limit ?? 25;
  const now = query.now ?? new Date();
  const scored: Array<{
    product: MatchProduct;
    formulaScore: number;
    hygieneQ: number;
    calmTraits: string[];
    matchedActive: string | null;
  }> = [];

  for (const product of products) {
    if (isNonCareProduct(product)) continue;
    if (allergyBlocked(product, profile.allergies)) continue;
    if (profile.pregnancy && (product.p === 1 || product.face?.pregnancy === 'avoid')) continue;

    if (query.category !== 'all' && !onShelf(product, query.category as MatchCategoryId)) {
      continue;
    }

    const hygieneQ = product.q ?? 0;
    if (hygieneQ < MIN_TOP_QUALITY) continue;
    if (query.only && !query.only(product)) continue;
    if (query.mine?.length && favoritesIn(product, query.mine).length === 0) continue;

    if (query.properties.some((prop) => !matchesProperty(product, prop))) continue;

    const activeHit = findActiveMatch(product, query.active);
    if (query.active !== 'any' && !activeHit) continue;

    const calmTraits = CALM_TRAITS.filter((tr) => product.tr.includes(tr));
    scored.push({
      product,
      formulaScore: chartScore(product, now, demandOf(product)),
      hygieneQ,
      calmTraits,
      matchedActive: activeHit?.name ?? null,
    });
  }

  // Балл на карточке стоит из десяти: у 96 и 98 он одинаковый, и разница человеку не видна.
  const shown = (q: number) => Math.round(q / 10);
  scored.sort(
    (a, b) =>
      shown(b.hygieneQ) - shown(a.hygieneQ) ||
      b.formulaScore - a.formulaScore ||
      a.product.i.localeCompare(b.product.i),
  );

  // Cap brand repetition so a single brand cannot flood the entire Top list.
  const brandCounts = new Map<string, number>();
  const picked: TopFormulaEntry[] = [];

  for (const item of scored) {
    const brandKey = item.product.b.trim().toLowerCase();
    const seen = brandCounts.get(brandKey) ?? 0;
    if (seen >= MAX_PER_BRAND) continue;
    brandCounts.set(brandKey, seen + 1);

    const percent = Math.max(
      70,
      Math.min(99, Math.round((item.hygieneQ / 100) * 92 + item.calmTraits.length)),
    );

    const matched: string[] = [
      ...(item.matchedActive ? [item.matchedActive] : []),
      ...item.calmTraits,
    ];

    const result: GoalResult = {
      product: item.product,
      face: item.product.face
        ? {
            support: item.product.face.support[0] ?? {
              goal: 'basic',
              level: 'supporting',
              basis: 'formula',
              sources: [],
              reason: { en: '', ru: '' },
            },
            offer: cheapestOffer(item.product),
            status: 'eligible',
            components: {
              fit: Math.round(item.formulaScore * 100),
              tolerance: 0,
              value: 0,
              popularity: 0,
              retailer: 0,
            },
          }
        : undefined,
      score: item.formulaScore,
      percent,
      matchedMarkers: matched.length,
      totalSignals: Math.max(1, matched.length),
      matched,
      matchedTraits: item.calmTraits,
      matchedConcerns: [],
    };

    picked.push({
      rank: picked.length + 1,
      product: item.product,
      formulaScore: item.formulaScore,
      hygieneQ: item.hygieneQ,
      calmTraits: item.calmTraits,
      matchedActive: item.matchedActive,
      result,
    });
    if (picked.length >= limit) break;
  }

  return picked;
}
