/**
 * cosingResolver.ts
 *
 * Local COSING ingredient database resolver.
 * Provides fast, client-side ingredient lookup and search without network requests.
 */

import { IngredientDBEntry, SearchFilters } from '../data/ingredientsDatabase';
import { normalizeIngredientName } from '../data/ingestRegistry';
import { translateExactRuIngredient, translateRuIngredientQuery } from './ruIngredientNames';
import { resolveSafetyTier } from './safetyTier';
import { isProhibitedName } from '../data/prohibitedSubstances';
import { registerInciNameLookup } from '../utils/inciParser';

// In-memory cache of ingredient database
let ingredientsCache: Map<string, IngredientDBEntry> = new Map();
let ingredientsByNameIndex: Map<string, IngredientDBEntry> = new Map();

// Парсеру нужен ответ «такое имя есть в реестре?» для переносов строки.
// Перевод только точный: поиск по основам узнаёт глицерин и в «вода глицерин», и
// в сноске «глицерин из органического сырья», а это не имена ингредиентов.
registerInciNameLookup((name) => {
  const latin = translateExactRuIngredient(name) ?? name;
  return ingredientsByNameIndex.has(SPELLING_ALIASES[latin] ?? latin);
});

/** Strip diacritical marks for accent-insensitive matching (é→e, ö→o) */
function deaccent(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Initialize or reload the ingredients cache from a data source.
 * This would typically be called once on app startup.
 */
export function initializeIngredientsCache(data: IngredientDBEntry[]): void {
  ingredientsCache.clear();
  ingredientsByNameIndex.clear();

  for (const entry of data) {
    const lower = entry.name.toLowerCase();
    ingredientsCache.set(lower, entry);
    ingredientsByNameIndex.set(lower, entry);
    // Also index deaccented version for accent-insensitive lookup
    const deacc = deaccent(lower);
    if (deacc !== lower && !ingredientsByNameIndex.has(deacc)) {
      ingredientsByNameIndex.set(deacc, entry);
    }

    // Index aliases
    if (entry.aliases) {
      for (const alias of entry.aliases) {
        const aliasLower = alias.toLowerCase();
        ingredientsByNameIndex.set(aliasLower, entry);
        const aliasDeacc = deaccent(aliasLower);
        if (aliasDeacc !== aliasLower && !ingredientsByNameIndex.has(aliasDeacc)) {
          ingredientsByNameIndex.set(aliasDeacc, entry);
        }
      }
    }

    // 9.6: Index CAS and EC numbers for direct regulatory identifier resolution
    for (const cas of entry.casNumbers ?? []) {
      const key = cas.trim().toLowerCase();
      if (key && !ingredientsByNameIndex.has(key)) {
        ingredientsByNameIndex.set(key, entry);
      }
    }
    for (const ec of entry.ecNumbers ?? []) {
      const key = ec.trim().toLowerCase();
      if (key && !ingredientsByNameIndex.has(key)) {
        ingredientsByNameIndex.set(key, entry);
      }
    }
  }
}

/**
 * Adopt prebuilt lookup Maps (built in the COSING Web Worker) so the main
 * thread never pays for decode/index construction.
 */
export function adoptIngredientsCache(
  cache: Map<string, IngredientDBEntry>,
  index: Map<string, IngredientDBEntry>,
): void {
  ingredientsCache = cache;
  ingredientsByNameIndex = index;
}

/**
 * ENG-03: частые написания-варианты, которых нет в COSING-алиасах.
 * «Glycerine» (британское написание) встречается на этикетках не реже
 * «Glycerin», но резолвер его не узнавал.
 */
const SPELLING_ALIASES: Record<string, string> = {
  glycerine: 'glycerin',
  glycerol: 'glycerin',
  'vitamin c': 'ascorbic acid',
  'l-ascorbic acid': 'ascorbic acid',
  'vitamin e': 'tocopherol',
  'vitamin b3': 'niacinamide',
  'vitamin b5': 'panthenol',
  'alpha arbutin': 'alpha-arbutin',
};

/** Справочник загружен: иначе «такого имени нет» ничего не значит. */
export const isIngredientIndexReady = (): boolean => ingredientsByNameIndex.size > 0;

/**
 * Имя записи, если строка целиком — известное имя ингредиента. Без догадок по
 * основам и похожести: по ответу решают, узнан ли аллерген.
 */
export function canonicalIngredientName(name: string): string | null {
  const lower = name.trim().toLowerCase();
  const latin = translateExactRuIngredient(lower) ?? lower;
  const entry =
    ingredientsByNameIndex.get(latin) ??
    ingredientsByNameIndex.get(normalizeIngredientName(latin)) ??
    ingredientsByNameIndex.get(SPELLING_ALIASES[latin] ?? '');
  return entry ? entry.name.toLowerCase() : null;
}

function stripGradeSuffix(name: string): string {
  return name.replace(/\s+(?:se|nf|usp|bp)$/i, '').trim();
}

/**
 * Resolve ingredients by exact name match (synchronous).
 * Returns a Map of normalized names to IngredientDBEntry objects.
 */
export function resolveIngredients(rawNames: string[]): Map<string, IngredientDBEntry> {
  const results = new Map<string, IngredientDBEntry>();

  for (const name of rawNames) {
    const normalized = name.trim().toLowerCase();
    let entry = ingredientsByNameIndex.get(normalized);

    // 9.6: Direct CAS / EC identifier lookup (supports "CAS 98-92-0" / "EC 202-713-4")
    if (!entry) {
      const strippedRegId = normalized.replace(/^(?:cas|ec)(?:\s*no\.?|\s*#|[:\s])+/, '').trim();
      if (strippedRegId !== normalized && /^\d{2,7}-\d{2}-\d$/.test(strippedRegId)) {
        entry = ingredientsByNameIndex.get(strippedRegId);
      }
    }

    // Fallback: try deaccented version (e.g. "glycérine" → "glycerine")
    if (!entry) {
      entry = ingredientsByNameIndex.get(deaccent(normalized));
    }

    // ENG-03: кириллица переводится в INCI ДО поиска. Русский состав с
    // маркетплейса («Вода, глицерин, ниацинамид…») раньше давал 0/N
    // распознанных, а экран хвалил «хорошую формулу».
    if (!entry) {
      const translated = translateRuIngredientQuery(normalized);
      if (translated) {
        const translatedLower = translated.toLowerCase();
        const translatedNorm = normalizeIngredientName(translatedLower);
        const translatedAlias =
          SPELLING_ALIASES[translatedLower] ?? SPELLING_ALIASES[translatedNorm];
        const translatedBase = stripGradeSuffix(translatedNorm);
        entry =
          ingredientsByNameIndex.get(translatedLower) ??
          ingredientsByNameIndex.get(translatedNorm) ??
          (translatedAlias ? ingredientsByNameIndex.get(translatedAlias) : undefined) ??
          (translatedBase !== translatedNorm
            ? ingredientsByNameIndex.get(translatedBase)
            : undefined);
      }
    }

    // ENG-03: британские/бытовые написания-варианты (glycerine → glycerin).
    if (!entry) {
      const alias = SPELLING_ALIASES[normalized] ?? SPELLING_ALIASES[deaccent(normalized)];
      if (alias) {
        entry = ingredientsByNameIndex.get(alias);
      }
    }

    // Base-name fallback for grade suffixes ("glyceryl stearate se" -> "glyceryl stearate")
    if (!entry) {
      const base = stripGradeSuffix(normalized);
      if (base !== normalized) {
        entry = ingredientsByNameIndex.get(base);
      }
    }

    // Annex II includes prohibited entries that are absent from the searchable
    // CosIng Inventory. Keep exact prohibited INCI/CAS tokens visible to the
    // analyzer instead of silently treating them as ordinary unknowns.
    if (!entry && isProhibitedName(name)) {
      entry = {
        name: name.trim(),
        aliases: [],
        category: 'other',
        rating: 'bad',
        pregnancySafe: null,
        comedogenic: null,
        functions: [],
        conflicts: [],
        synergies: [],
        uvFilterGeneration: null,
        minEffectivePct: null,
        maxSafePct: null,
        typicalConcentration: '',
        fungalAcneSafe: null,
        endocrineDisruptor: null,
        carcinogenFlag: null,
        allergenFlag: null,
        prohibitedFlag: true,
        casNumbers: /^\d{2,7}-\d{2}-\d$/.test(name.trim()) ? [name.trim()] : [],
        description:
          'Prohibited in EU cosmetic products under Regulation (EC) No 1223/2009, Annex II.',
        notes:
          'Exact Annex II name or CAS match; not present in the retained CosIng Inventory snapshot.',
        source: 'official-eu-annex-ii',
        tier: 3,
        verified: false,
        evidenceTier: 'registry_only',
      };
    }
    if (!entry) continue;

    results.set(normalized, entry);
    // Карта обязана находиться и по имени самой записи. Дальше по коду
    // `ing.name` = `entry.name` (COSING хранит в `name` и химические синонимы:
    // «Phenoxyethanol» → «2-Phenoxyethanol», «Salicylic Acid» → «Benzoic acid,
    // 2-hydroxy-»), а universalScore, productActions, дозы и функции ищут здесь
    // по `normalizeIngredientName(ing.name)`. Без этого ключа ингредиент,
    // который база знает, считался неизвестным: штраф в балле и нулевой вклад
    // в активы. Замер по QA+golden: 101 такое вхождение.
    // Отображаемое имя это не меняет — оно остаётся задачей рендера
    // (IngredientsList + pickIngredientDisplay).
    const canonical = normalizeIngredientName(entry.name);
    if (canonical !== normalized) results.set(canonical, entry);
  }

  return results;
}

/**
 * Resolve ingredients by name (asynchronous wrapper for backward compatibility).
 */
export async function resolveIngredientsByNames(
  rawNames: string[],
): Promise<Map<string, IngredientDBEntry>> {
  return resolveIngredients(rawNames);
}

/**
 * Fuzzy search for ingredients by query string.
 */
export async function searchIngredientFuzzy(
  query: string,
  limit = 5,
): Promise<IngredientDBEntry[]> {
  const normalized = query.toLowerCase();
  // COSING stores INCI (English) names — translate Cyrillic queries
  // ("ретинол" → "retinol") so Russian search works too.
  const translated = translateRuIngredientQuery(normalized);
  const terms = translated && translated !== normalized ? [translated, normalized] : [normalized];
  const results: IngredientDBEntry[] = [];

  // Collect all matching entries (no early break — we need to rank them).
  // Uses the precomputed lowercase fields (cosingDecode) so this hot path
  // never allocates strings per entry per query.
  for (const entry of ingredientsCache.values()) {
    const nameLower = entry.nameLower ?? entry.name.toLowerCase();
    const descLower = entry.descLower ?? '';
    const aliasesLower = entry.aliasesLower ?? [];
    const hit = terms.some(
      (term) =>
        nameLower.includes(term) ||
        descLower.includes(term) ||
        aliasesLower.some((alias) => alias.includes(term)),
    );
    if (hit) {
      results.push(entry);
    }
  }

  // Rank results: prefer exact matches and simple (short, single-ingredient) names
  results.sort((a, b) => {
    const aName = a.nameLower ?? a.name.toLowerCase();
    const bName = b.nameLower ?? b.name.toLowerCase();

    // 1. Exact name match is the best
    if (terms.some((t) => aName === t) && !terms.some((t) => bName === t)) return -1;
    if (terms.some((t) => bName === t) && !terms.some((t) => aName === t)) return 1;

    // 2. Fewer slashes = simpler ingredient (compound INCI names have many /)
    const aSlashes = (a.name.match(/\//g) || []).length;
    const bSlashes = (b.name.match(/\//g) || []).length;
    if (aSlashes !== bSlashes) return aSlashes - bSlashes;

    // 3. Shorter name = usually more relevant
    if (a.name.length !== b.name.length) return a.name.length - b.name.length;

    // 4. Name starts with query is better
    if (terms.some((t) => aName.startsWith(t)) && !terms.some((t) => bName.startsWith(t)))
      return -1;
    if (terms.some((t) => bName.startsWith(t)) && !terms.some((t) => aName.startsWith(t))) return 1;

    return 0;
  });

  return results.slice(0, limit);
}

/** Расстояние Левенштейна (для подсказки «возможно это X» при опечатках). */
function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/**
 * Ступень 7: предложить похожие ингредиенты по опечатке (Левенштейн).
 * Используется ТОЛЬКО для подсказок «возможно это X» в поиске/карточке —
 * НЕ в анализе состава (resolveIngredients), чтобы опечатка не попала в
 * safety-логику. Порог: 1 правка для коротких имён, 2 для длинных (≥9).
 */
export function suggestIngredient(
  query: string,
  limit = 5,
): Array<{ entry: IngredientDBEntry; distance: number }> {
  const q = deaccent(query.trim().toLowerCase());
  if (q.length < 4) return [];
  const maxDist = q.length >= 9 ? 2 : 1;
  const out: Array<{ entry: IngredientDBEntry; distance: number }> = [];
  for (const entry of ingredientsCache.values()) {
    const nm = deaccent(entry.nameLower ?? entry.name.toLowerCase());
    if (Math.abs(nm.length - q.length) > maxDist) continue;
    const d = levenshtein(q, nm);
    if (d > 0 && d <= maxDist) out.push({ entry, distance: d });
  }
  out.sort((a, b) => a.distance - b.distance || a.entry.name.length - b.entry.name.length);
  return out.slice(0, limit);
}

/**
 * Find a single ingredient by name with fallback to fuzzy search.
 */
export async function findIngredientByName(name: string): Promise<IngredientDBEntry | null> {
  const normalized = name.toLowerCase();

  // Exact match first
  let exact = ingredientsByNameIndex.get(normalized);
  // Fallback: deaccented match
  if (!exact) exact = ingredientsByNameIndex.get(deaccent(normalized));
  if (exact) return exact;

  // Fallback to fuzzy (substring) search
  const fuzzy = await searchIngredientFuzzy(name, 1);
  if (fuzzy.length > 0) return fuzzy[0];

  // Ступень 7: Левенштейн-фолбэк для опечаток (только карточка/поиск, не анализ).
  const suggestion = suggestIngredient(name, 1);
  return suggestion.length > 0 ? suggestion[0].entry : null;
}

/**
 * Advanced search with filters (category, safety flags, etc.).
 */
export async function advancedSearchIngredients(
  query: string,
  filters: SearchFilters,
  limit = 20,
): Promise<IngredientDBEntry[]> {
  const normalized = query.toLowerCase();
  const translated = translateRuIngredientQuery(normalized);
  const terms = translated && translated !== normalized ? [translated, normalized] : [normalized];
  const results: IngredientDBEntry[] = [];

  for (const entry of ingredientsCache.values()) {
    // Text match (precomputed lowercase; no per-query allocation)
    const nameLower = entry.nameLower ?? entry.name.toLowerCase();
    const descLower = entry.descLower ?? '';
    if (!terms.some((term) => nameLower.includes(term) || descLower.includes(term))) {
      continue;
    }

    // Apply filters
    if (filters.category && entry.category !== filters.category) continue;
    if (filters.pregnancySafe !== undefined && entry.pregnancySafe !== filters.pregnancySafe)
      continue;
    if (filters.fungalAcneSafe !== undefined && entry.fungalAcneSafe !== filters.fungalAcneSafe)
      continue;
    if (
      filters.comedogenicMax !== undefined &&
      // Волна 3: записи с неизвестной комедогенностью (null) НЕ должны молча проходить
      // фильтр «некомедогенно» — иначе пользователь получает 90% непроверенных как «безопасные».
      (entry.comedogenic === null || entry.comedogenic > filters.comedogenicMax)
    )
      continue;
    // A1: чипы фильтра «Безопасен/Осторожно/Опасен» — про безопасность, а не про
    // регуляторный rating COSING (Active→good). Сравниваем с честным safety-tier —
    // тем же, что драйвит бейдж результата, иначе фильтр и бейдж разъезжаются.
    if (filters.rating) {
      const wantedTier =
        filters.rating === 'good'
          ? 'safe'
          : filters.rating === 'warning'
            ? 'caution'
            : filters.rating === 'bad'
              ? 'danger'
              : 'unknown';
      if (resolveSafetyTier(entry) !== wantedTier) continue;
    }

    results.push(entry);
    if (results.length >= limit) break;
  }

  return results;
}

/**
 * Clear the in-memory cache.
 */
export function clearCache(): void {
  ingredientsCache.clear();
  ingredientsByNameIndex.clear();
}

/**
 * Get the full ingredients cache (for Pro features only).
 */
export function getIngredientsCache(): Map<string, IngredientDBEntry> {
  return ingredientsCache;
}
