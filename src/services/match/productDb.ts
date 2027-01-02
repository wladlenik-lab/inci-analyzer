/**
 * productDb.ts — lazy loader + indexes for the compiled «Мэтч» product DB.
 *
 * Mirrors the COSING lazy-chunk pattern (cosingLoader): the JSON lives in
 * src/data/products-compiled.json and is split into its own chunk by Vite.
 * Index building is a pure exported function so it is unit-testable without
 * the dynamic import.
 */
import type { MatchCategoryId } from './productsCompile';
import { normalizeIngredientList, normalizeProductCategories } from './productsCompile';
import type { MatchProduct } from './types';
import { mergeCuratedProducts } from './curatedCatalog';
import { datasetUrl, fetchJsonWithGzipFallback, isNodeOrVitest } from '../cosingDataFetch';
import { onShelf } from './shelves';
import { unpackCatalog, type PackedCatalog } from './catalogPack';
import { applyOverrides, refreshOverrides, savedOverrides } from './catalogOverrides';

/** Plan Step 0 acceptance: a category launches at >= 80 products. */
export const CATEGORY_LAUNCH_GATE = 80;

/** All match categories in picker order (plan Step 7 adds pads & hair). */
export const ALL_CATEGORIES: MatchCategoryId[] = [
  'serum',
  'cream',
  'spf',
  'mask',
  'toner',
  'cleanser',
  'pads',
  'exfoliant',
  'hair',
];

/** Per-category launch gate (plan Step 7): pads/hair/toner/exfoliant have thinner OBF coverage. */
export const LAUNCH_GATES: Record<MatchCategoryId, number> = {
  serum: CATEGORY_LAUNCH_GATE,
  cream: CATEGORY_LAUNCH_GATE,
  spf: CATEGORY_LAUNCH_GATE,
  mask: CATEGORY_LAUNCH_GATE,
  // 48 toners exist — opening at 40 rather than locking the whole category.
  toner: 40,
  cleanser: CATEGORY_LAUNCH_GATE,
  pads: 10,
  exfoliant: 12,
  hair: 40,
};

/** Below the launch gate but with at least this many products → show as "beta"
 *  instead of a hard "Скоро" lock (plan Part B, Step B7). */
export const BETA_FLOOR = 12;

export interface MatchDb {
  products: MatchProduct[];
  /** Category → products containing it. */
  byCategory: Map<MatchCategoryId, MatchProduct[]>;
  /** Canonical INCI name → products containing it (inverted index). */
  byIngredient: Map<string, MatchProduct[]>;
  /** Trait id → products having it. */
  byTrait: Map<string, MatchProduct[]>;
}

/** Build all lookup indexes. Pure — deterministic for a given product list. */
export function buildIndexes(products: MatchProduct[]): MatchDb {
  const byCategory = new Map<MatchCategoryId, MatchProduct[]>();
  const byIngredient = new Map<string, MatchProduct[]>();
  const byTrait = new Map<string, MatchProduct[]>();

  const push = <K>(map: Map<K, MatchProduct[]>, key: K, p: MatchProduct) => {
    const arr = map.get(key);
    if (arr) arr.push(p);
    else map.set(key, [p]);
  };

  for (const p of products) {
    for (const c of ALL_CATEGORIES) if (onShelf(p, c)) push(byCategory, c, p);
    for (const inci of p.ci) push(byIngredient, inci, p);
    for (const t of p.tr) push(byTrait, t, p);
  }
  return { products, byCategory, byIngredient, byTrait };
}

/** Categories that may be shown in the picker (>= per-category launch gate). */
export function launchableCategories(db: MatchDb): MatchCategoryId[] {
  return ALL_CATEGORIES.filter(
    (c) => (db.byCategory.get(c)?.length ?? 0) >= (LAUNCH_GATES[c] ?? CATEGORY_LAUNCH_GATE),
  );
}

let dbCache: MatchDb | null = null;
let loadingPromise: Promise<MatchDb> | null = null;

/** Lazy-load and index the product DB. Resolves from cache after first call. */
export async function loadProductDb(): Promise<MatchDb> {
  if (dbCache) return dbCache;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    let products: MatchProduct[];
    let curatedList: MatchProduct[];
    if (!import.meta.env?.PROD && isNodeOrVitest()) {
      const [mod, curated] = await Promise.all([
        import('../../data/products-compiled.json'),
        import('../../data/match-curated-compiled.json'),
      ]);
      products = (mod.default ?? mod) as unknown as MatchProduct[];
      curatedList = (curated.default ?? curated) as unknown as MatchProduct[];
    } else {
      [products, curatedList] = await Promise.all([
        fetchJsonWithGzipFallback<PackedCatalog | MatchProduct[]>(
          datasetUrl('products-packed.json.gz'),
        ).then(unpackCatalog),
        fetchJsonWithGzipFallback<MatchProduct[]>(datasetUrl('match-curated-compiled.json.gz')),
      ]);
    }
    // Категории в этом JSON проставлены сборщиком по названию и содержат
    // коллизии «шаг vs текстура» («cream-to-foam cleanser» = и крем, и
    // очищение). Нормализуем на входе — той же функцией, что стоит в конце
    // `categorizeProduct`, поэтому собранный каталог и загруженный не могут
    // разойтись, а генерированный JSON с ручными правками пересобирать не
    // нужно.
    dbCache = buildIndexes(
      applyOverrides(mergeCuratedProducts(products, curatedList), savedOverrides()).map((p) =>
        // Порядок важен: полки, затем список ингредиентов. Оба прогоняются
        // теми же чистыми функциями, что и сборщик, поэтому собранный каталог
        // и загруженный не расходятся (подробности — в productsCompile).
        normalizeIngredientList(normalizeProductCategories(p)),
      ),
    );
    void refreshOverrides();
    return dbCache;
  })();

  try {
    return await loadingPromise;
  } catch (err) {
    loadingPromise = null; // allow retry after a transient failure
    throw err;
  }
}

/** Synchronous accessor for components that already awaited loadProductDb(). */
export function getProductDbSync(): MatchDb | null {
  return dbCache;
}

/** Забыть собранный каталог: после правок администратора он соберётся заново. */
export function resetProductDb(): void {
  dbCache = null;
  loadingPromise = null;
}

export const _resetProductDbForTests = resetProductDb;
