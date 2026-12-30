/**
 * brandCatalog.ts — Spotify-style brand index & category grouping over MatchProduct[].
 *
 * Unifies manufacturer/alias splits (e.g. `L'Oréal` + `L'Oréal Paris`, `Absorblab Co. ltd.`
 * for `Celimax`), computes honest formula metrics per brand (avg INCI quality,
 * fragrance-free share, top actives), groups products by care category, and provides
 * typo/translit/phonetic brand search for live autocomplete.
 */
import type { MatchProduct } from './types';
import { isFragranceFreeProduct, isNonCareProduct } from './productsCompile';
import { brandOriginOf } from './query/brandOrigin';
import { BRAND_QUERY_ALIASES } from './query/lexicon';
import { ruToLatin } from './query/transliterate';
import { normalizeSearchText, phoneticFold, swapKeyboardLayout } from './catalogAutocomplete';
import type { BrandCountryCode } from '../../data/brand-origins';

export type BrandCategoryKey =
  | 'cleanser'
  | 'exfoliant'
  | 'toner'
  | 'pads'
  | 'serum'
  | 'cream'
  | 'spf'
  | 'mask'
  | 'hair'
  | 'other';

export const BRAND_CATEGORY_ORDER: readonly BrandCategoryKey[] = [
  'cleanser',
  'exfoliant',
  'toner',
  'pads',
  'serum',
  'cream',
  'spf',
  'mask',
  'hair',
  'other',
] as const;

// Priority when resolving a product's primary category (SPF always wins over cream)
const PRIMARY_CATEGORY_PRIORITY: readonly BrandCategoryKey[] = [
  'spf',
  'pads',
  'exfoliant',
  'cleanser',
  'toner',
  'serum',
  'cream',
  'mask',
  'hair',
] as const;

export interface BrandCategoryGroup {
  category: BrandCategoryKey;
  products: MatchProduct[];
}

export interface BrandCatalogEntry {
  slug: string;
  name: string;
  countryCode: BrandCountryCode | null;
  productCount: number;
  avgInciScore: number;
  fragranceFreePct: number;
  topActives: string[];
  categories: BrandCategoryGroup[];
  products: MatchProduct[];
}

export interface BrandSuggestion {
  brand: BrandCatalogEntry;
  score: number;
  matchedBy: 'exact' | 'prefix' | 'alias' | 'fuzzy';
}

// Known consumer brand merges so split labels open one unified brand page.
const BRAND_CANONICAL_MERGES: Record<string, string> = {
  loreal: "L'Oréal Paris",
  'l oreal': "L'Oréal Paris",
  'l oreal paris': "L'Oréal Paris",
  'loreal paris': "L'Oréal Paris",
  'l oréal': "L'Oréal Paris",
  'l oréal paris': "L'Oréal Paris",
  "l'oréal": "L'Oréal Paris",
  "l'oréal paris": "L'Oréal Paris",
  'la roche posay': 'La Roche-Posay',
  'beauty of joseon': 'Beauty of Joseon',
  cerave: 'CeraVe',
  cosrx: 'COSRX',
  avene: 'Avène',
  lancome: 'Lancôme',
  kerastase: 'Kérastase',
  'the ordinary': 'The Ordinary',
  celimax: 'Celimax',
  anua: 'Anua',
  'round lab': 'Round Lab',
  skin1004: 'SKIN1004',
  'paulas choice': "Paula's Choice",
  'paula s choice': "Paula's Choice",
  'dr althea': 'Dr.Althea',
  olaplex: 'Olaplex',
  k18: 'K18',
  geltek: 'Geltek',
  гельтек: 'Geltek',
};

// Known OEM / manufacturer labels whose product name starts with the consumer brand.
const MANUFACTURER_BRAND_PREFIXES = ['celimax', 'anua', 'round lab', 'skin1004', 'torriden'];

/** Convert any brand display name into a clean, deterministic URL slug. */
export function brandToSlug(name: string): string {
  return normalizeSearchText(name)
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Resolve canonical consumer-facing brand name for a catalog product. */
export function canonicalBrandOf(product: MatchProduct): string {
  const rawBrand = String(product.b || '').trim();
  const rawName = String(product.n || '').trim();
  const nameNorm = normalizeSearchText(rawName);

  // If the product name begins with a well-known consumer brand that differs
  // from an OEM/manufacturer value in `product.b` (e.g. Absorblab Co. ltd. → Celimax).
  const brandNorm = normalizeSearchText(rawBrand);
  for (const prefix of MANUFACTURER_BRAND_PREFIXES) {
    if ((nameNorm === prefix || nameNorm.startsWith(`${prefix} `)) && !brandNorm.includes(prefix)) {
      return BRAND_CANONICAL_MERGES[prefix] ?? prefix;
    }
  }

  const merged = BRAND_CANONICAL_MERGES[brandNorm];
  if (merged) return merged;
  return rawBrand;
}

/** Deterministic slug for a product's canonical brand. */
export function brandSlugForProduct(product: MatchProduct): string {
  return brandToSlug(canonicalBrandOf(product));
}

/** Pick primary display category for grouping on a brand page. */
export function primaryBrandCategory(product: MatchProduct): BrandCategoryKey {
  const cats = (product.c ?? []).map((c) => String(c).toLowerCase());
  for (const key of PRIMARY_CATEGORY_PRIORITY) {
    if (cats.includes(key)) return key;
  }
  return 'other';
}

const catalogCache = new WeakMap<MatchProduct[], BrandCatalogEntry[]>();

const REAL_ACTIVE_RE =
  /\b(niacinamide|ceramide|hyaluron|panthenol|salicylic|retinol|retinal|adapalene|glycolic|lactic|mandelic|azelaic|ascorb|tocopherol|centella|madecassoside|asiaticoside|zinc|squalane|peptide|allantoin|urea|benzoyl peroxide|tranexamic|adenosine|bisabolol|caffeine|bakuchiol|arbutin|ectoin|propolis|snail|tea tree|cholesterol|phytosphingosine)\b/i;

export function isNotableActive(ing: string): boolean {
  return REAL_ACTIVE_RE.test(ing);
}

const BARCODE_ONLY_RE = /^\d{8,}$/;
/** Build (and cache per product-array reference) the full brand catalog. */
export function buildBrandCatalog(products: MatchProduct[]): BrandCatalogEntry[] {
  const cached = catalogCache.get(products);
  if (cached) return cached;

  const grouped = new Map<string, { displayVotes: Map<string, number>; items: MatchProduct[] }>();

  for (const product of products) {
    if (isNonCareProduct(product)) continue;
    if (BARCODE_ONLY_RE.test(String(product.n || '').trim())) continue;
    const brandName = canonicalBrandOf(product);
    if (!brandName) continue;
    const slug = brandToSlug(brandName);
    if (!slug) continue;

    let bucket = grouped.get(slug);
    if (!bucket) {
      bucket = { displayVotes: new Map(), items: [] };
      grouped.set(slug, bucket);
    }
    bucket.items.push(product);
    bucket.displayVotes.set(brandName, (bucket.displayVotes.get(brandName) ?? 0) + 1);
  }

  const entries: BrandCatalogEntry[] = [];
  for (const [slug, { displayVotes, items }] of grouped.entries()) {
    // Choose most frequent display casing for the brand
    let displayName = '';
    let maxVotes = -1;
    for (const [name, votes] of displayVotes.entries()) {
      if (votes > maxVotes) {
        maxVotes = votes;
        displayName = name;
      }
    }

    const sortedItems = [...items].sort(
      (a, b) => (b.q ?? 0) - (a.q ?? 0) || a.n.localeCompare(b.n),
    );

    const scoredItems = sortedItems.filter((p) => typeof p.q === 'number' && p.q > 0);
    const totalQ = scoredItems.reduce((sum, p) => sum + (p.q ?? 0), 0);
    const avgInciScore = scoredItems.length > 0 ? Math.round(totalQ / scoredItems.length) : 0;

    const ffCount = sortedItems.filter((p) => isFragranceFreeProduct(p)).length;
    const fragranceFreePct =
      sortedItems.length > 0 ? Math.round((ffCount / sortedItems.length) * 100) : 0;

    const activeFreq = new Map<string, number>();
    for (const p of sortedItems) {
      for (const ing of p.ci ?? []) {
        const clean = String(ing).trim();
        if (!clean || !isNotableActive(clean)) continue;
        const key = clean.toLowerCase();
        activeFreq.set(key, (activeFreq.get(key) ?? 0) + 1);
      }
    }
    const topActives = [...activeFreq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([a]) => a);

    const byCat = new Map<BrandCategoryKey, MatchProduct[]>();
    for (const p of sortedItems) {
      const cat = primaryBrandCategory(p);
      const list = byCat.get(cat) ?? [];
      list.push(p);
      byCat.set(cat, list);
    }
    const categories: BrandCategoryGroup[] = BRAND_CATEGORY_ORDER.filter((cat) =>
      byCat.has(cat),
    ).map((cat) => ({
      category: cat,
      products: byCat.get(cat)!,
    }));

    const origin = brandOriginOf(displayName);
    entries.push({
      slug,
      name: displayName,
      countryCode: origin?.country ?? null,
      productCount: sortedItems.length,
      avgInciScore,
      fragranceFreePct,
      topActives,
      categories,
      products: sortedItems,
    });
  }

  entries.sort((a, b) => b.productCount - a.productCount || a.name.localeCompare(b.name));
  catalogCache.set(products, entries);
  return entries;
}

/** Find a brand page entry by its URL slug (also tolerates raw brand names). */
export function findBrandBySlug(
  products: MatchProduct[],
  slugOrName: string,
): BrandCatalogEntry | null {
  const catalog = buildBrandCatalog(products);
  const target = brandToSlug(decodeURIComponent(slugOrName));
  if (!target) return null;
  const direct = catalog.find((b) => b.slug === target);
  if (direct) return direct;
  // Check canonical merge map (e.g. `/brand/loreal` → `loreal-paris`)
  const merged = BRAND_CANONICAL_MERGES[normalizeSearchText(target.replace(/-/g, ' '))];
  if (merged) {
    const mergedSlug = brandToSlug(merged);
    return catalog.find((b) => b.slug === mergedSlug) ?? null;
  }
  return null;
}

function damerau(a: string, b: string): number {
  const al = a.length;
  const bl = b.length;
  if (al === 0) return bl;
  if (bl === 0) return al;
  const d: number[][] = Array.from({ length: al + 1 }, () => new Array<number>(bl + 1).fill(0));
  for (let i = 0; i <= al; i++) d[i][0] = i;
  for (let j = 0; j <= bl; j++) d[0][j] = j;
  for (let i = 1; i <= al; i++) {
    for (let j = 1; j <= bl; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, d[i - 2][j - 2] + 1);
      }
      d[i][j] = v;
    }
  }
  return d[al][bl];
}

// Pre-normalized alias map (`цераве` → `cerave`, `лярош` → `la roche posay`)
const NORMALIZED_ALIASES: Array<{ alias: string; targetNorm: string }> = Object.entries(
  BRAND_QUERY_ALIASES,
).map(([alias, target]) => ({
  alias: normalizeSearchText(alias),
  targetNorm: normalizeSearchText(BRAND_CANONICAL_MERGES[normalizeSearchText(target)] ?? target),
}));

export interface BrandLineGroup {
  id: string;
  title: string;
  products: MatchProduct[];
  coverImg: string;
  avgScore: number;
}

const KNOWN_LINE_RULES: Array<{ brand: string; id: string; title: string; re: RegExp }> = [
  // SKIN1004
  { brand: 'skin1004', id: 'hyalu-cica', title: 'Hyalu-Cica', re: /hyalu[\s-]?cica/i },
  { brand: 'skin1004', id: 'tone-brightening', title: 'Tone Brightening', re: /tone brightening/i },
  { brand: 'skin1004', id: 'poremizing', title: 'Poremizing', re: /poremizing/i },
  { brand: 'skin1004', id: 'tea-trica', title: 'Tea-Trica', re: /tea[\s-]?trica/i },
  { brand: 'skin1004', id: 'centella-classic', title: 'Madagascar Centella', re: /centella/i },
  // Torriden
  { brand: 'torriden', id: 'dive-in', title: 'DIVE-IN (Hyaluronic)', re: /dive[\s-]?in/i },
  { brand: 'torriden', id: 'balanceful', title: 'BALANCEFUL (Cica)', re: /balanceful/i },
  { brand: 'torriden', id: 'solid-in', title: 'SOLID-IN (Ceramide)', re: /solid[\s-]?in/i },
  { brand: 'torriden', id: 'cellmazing', title: 'CELLMAZING', re: /cellmazing/i },
  // Anua
  { brand: 'anua', id: 'heartleaf', title: 'Heartleaf 77', re: /heartleaf/i },
  { brand: 'anua', id: 'rice-70', title: 'Rice 70 Glow', re: /rice\s*70/i },
  { brand: 'anua', id: 'peach-70', title: 'Peach 70', re: /peach\s*70/i },
  { brand: 'anua', id: 'actives', title: 'Niacinamide & Azelaic', re: /niacinamide|azelaic|txa/i },
  // Round Lab
  { brand: 'round-lab', id: 'dokdo', title: '1025 Dokdo', re: /dokdo|1025/i },
  { brand: 'round-lab', id: 'birch', title: 'Birch Juice', re: /birch/i },
  { brand: 'round-lab', id: 'pine', title: 'Pine Calming Cica', re: /pine/i },
  { brand: 'round-lab', id: 'camellia', title: 'Camellia Collagen', re: /camellia/i },
  // Celimax
  { brand: 'celimax', id: 'dual-barrier', title: 'Dual Barrier', re: /dual barrier/i },
  { brand: 'celimax', id: 'noni', title: 'The Real Noni', re: /noni/i },
  { brand: 'celimax', id: 'vita-a', title: 'The Vita-A Retinal', re: /vita[\s-]?a|retinal/i },
  { brand: 'celimax', id: 'ji-woo-gae', title: 'Ji Woo Gae', re: /ji woo gae|madecica/i },
  // Beauty of Joseon
  { brand: 'beauty-of-joseon', id: 'relief-sun', title: 'Relief Sun & SPF', re: /sun|spf/i },
  { brand: 'beauty-of-joseon', id: 'serums', title: 'Hanbang Serums', re: /serum/i },
  { brand: 'beauty-of-joseon', id: 'dynasty', title: 'Dynasty & Ginseng', re: /dynasty|ginseng/i },
  // COSRX
  { brand: 'cosrx', id: 'snail', title: 'Advanced Snail', re: /snail/i },
  {
    brand: 'cosrx',
    id: 'rx-actives',
    title: 'The RX Actives',
    re: /peptide|niacinamide|retinol|hyaluronic|bha|aha/i,
  },
  {
    brand: 'cosrx',
    id: 'balancium',
    title: 'Balancium & Low pH',
    re: /balancium|low ph|good morning|aloe/i,
  },
  // CeraVe
  { brand: 'cerave', id: 'sa', title: 'SA Smoothing', re: /\bsa\b|rough|bumpy/i },
  { brand: 'cerave', id: 'hydrating', title: 'Hydrating', re: /hydrat|moisturiz|moisturis/i },
  { brand: 'cerave', id: 'acne', title: 'Acne & Foaming', re: /acne|foaming/i },
  { brand: 'cerave', id: 'skin-renewing', title: 'Skin Renewing', re: /renewing|retinol/i },
  // Dr.Althea
  { brand: 'dr-althea', id: '345-147', title: '345 & 147 Barrier', re: /345|147|pdrn/i },
  { brand: 'dr-althea', id: 'care', title: 'Cleansing & Actives', re: /balm|vitamin|mist/i },
];

/** Group a brand's catalog into Spotify-style product lines ("Albums"). */
export function extractBrandLines(brand: BrandCatalogEntry): BrandLineGroup[] {
  const rules = KNOWN_LINE_RULES.filter((r) => r.brand === brand.slug);
  if (rules.length === 0 || brand.products.length < 4) return [];

  const buckets = new Map<string, { title: string; products: MatchProduct[] }>();
  for (const product of brand.products) {
    const matched = rules.find((r) => r.re.test(product.n));
    if (!matched) continue;
    let b = buckets.get(matched.id);
    if (!b) {
      b = { title: matched.title, products: [] };
      buckets.set(matched.id, b);
    }
    b.products.push(product);
  }

  const out: BrandLineGroup[] = [];
  for (const [id, { title, products }] of buckets.entries()) {
    if (products.length === 0) continue;
    const coverImg = products.find((p) => Boolean(p.img))?.img ?? '';
    const scored = products.filter((p) => typeof p.q === 'number' && p.q > 0);
    const avgScore =
      scored.length > 0
        ? Math.round(scored.reduce((s, p) => s + (p.q ?? 0), 0) / scored.length)
        : 0;
    out.push({ id, title, products, coverImg, avgScore });
  }
  out.sort((a, b) => b.products.length - a.products.length || b.avgScore - a.avgScore);
  return out.length >= 2 ? out : [];
}

/** Spotify-style "Fans Also Like" similar brands by country, active overlap, and depth. */
export function findSimilarBrands(
  allBrands: BrandCatalogEntry[],
  target: BrandCatalogEntry,
  limit = 5,
): BrandCatalogEntry[] {
  const targetActives = new Set(target.topActives.map((a) => a.toLowerCase()));
  const targetCats = new Set(target.categories.map((c) => c.category));

  const scored: Array<{ brand: BrandCatalogEntry; score: number }> = [];
  for (const cand of allBrands) {
    if (cand.slug === target.slug || cand.productCount < 2) continue;
    let score = 0;
    if (target.countryCode && cand.countryCode === target.countryCode) score += 35;
    for (const act of cand.topActives) {
      if (targetActives.has(act.toLowerCase())) score += 18;
    }
    for (const grp of cand.categories) {
      if (targetCats.has(grp.category)) score += 6;
    }
    score += Math.min(20, cand.productCount * 2);
    if (score >= 25) scored.push({ brand: cand, score });
  }

  scored.sort((a, b) => b.score - a.score || b.brand.productCount - a.brand.productCount);
  return scored.slice(0, limit).map((s) => s.brand);
}

/**
 * Spotify-style brand suggestions (exact > prefix > RU alias > phonetic/typo).
 * Used alongside product suggestions in live search dropdowns.
 */
export function suggestBrands(
  products: MatchProduct[],
  rawQuery: string,
  limit = 4,
): BrandSuggestion[] {
  const norm = normalizeSearchText(rawQuery);
  if (norm.length < 2) return [];

  const swapped = normalizeSearchText(swapKeyboardLayout(rawQuery));
  const latin = normalizeSearchText(ruToLatin(norm));
  const queryVariants = Array.from(new Set([norm, swapped, latin].filter((v) => v.length >= 2)));
  const queryPhonetic = phoneticFold(norm);
  const queryCompact = norm.replace(/\s+/g, '');

  // Collect alias targets that match or start with query
  const aliasTargets = new Set<string>();
  for (const { alias, targetNorm } of NORMALIZED_ALIASES) {
    if (alias === norm || (norm.length >= 3 && alias.startsWith(norm))) {
      aliasTargets.add(targetNorm);
    }
  }

  const catalog = buildBrandCatalog(products);
  const scored: BrandSuggestion[] = [];

  for (const brand of catalog) {
    const bNorm = normalizeSearchText(brand.name);
    const bCompact = bNorm.replace(/\s+/g, '');
    const bTokens = bNorm.split(' ').filter(Boolean);
    const bPhonetic = phoneticFold(brand.name).replace(/\s+/g, '');
    const popBoost = Math.min(40, Math.round(Math.log2(brand.productCount + 1) * 10));

    let bestScore = 0;
    let matchedBy: BrandSuggestion['matchedBy'] = 'fuzzy';

    if (queryVariants.some((q) => q === bNorm || q.replace(/\s+/g, '') === bCompact)) {
      bestScore = 1000 + popBoost;
      matchedBy = 'exact';
    } else if (aliasTargets.has(bNorm)) {
      bestScore = 920 + popBoost;
      matchedBy = 'alias';
    } else if (
      queryVariants.some(
        (q) =>
          bNorm.startsWith(q) ||
          bCompact.startsWith(q.replace(/\s+/g, '')) ||
          bTokens.some((tok) => tok.startsWith(q)),
      )
    ) {
      bestScore = 820 + popBoost;
      matchedBy = 'prefix';
    } else if (queryPhonetic.length >= 4 && bPhonetic) {
      const qPhCompact = queryPhonetic.replace(/\s+/g, '');
      if (bPhonetic === qPhCompact || bPhonetic.startsWith(qPhCompact)) {
        bestScore = 680 + popBoost;
        matchedBy = 'fuzzy';
      } else {
        const dist = damerau(qPhCompact, bPhonetic);
        const maxDist = qPhCompact.length >= 7 ? 2 : 1;
        if (dist <= maxDist) {
          bestScore = 540 - dist * 60 + popBoost;
          matchedBy = 'fuzzy';
        }
      }
    }

    if (bestScore === 0 && queryCompact.length >= 4 && bCompact.length >= 4) {
      const dist = damerau(queryCompact, bCompact);
      const maxDist = queryCompact.length >= 7 ? 2 : 1;
      if (dist <= maxDist) {
        bestScore = 520 - dist * 60 + popBoost;
        matchedBy = 'fuzzy';
      }
    }

    if (bestScore > 0) {
      scored.push({ brand, score: bestScore, matchedBy });
    }
  }

  scored.sort((a, b) => b.score - a.score || b.brand.productCount - a.brand.productCount);
  return scored.slice(0, limit);
}
