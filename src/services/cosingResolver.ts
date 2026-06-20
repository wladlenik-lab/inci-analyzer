/**
 * cosingResolver.ts
 *
 * Local COSING ingredient database resolver.
 * Provides fast, client-side ingredient lookup and search without network requests.
 */

import { IngredientDBEntry, SearchFilters } from "../data/ingredientsDatabase";

// In-memory cache of ingredient database
let ingredientsCache: Map<string, IngredientDBEntry> = new Map();
let ingredientsByNameIndex: Map<string, IngredientDBEntry> = new Map();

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
  }
}

/**
 * Resolve ingredients by exact name match (synchronous).
 * Returns a Map of normalized names to IngredientDBEntry objects.
 */
export function resolveIngredients(
  rawNames: string[]
): Map<string, IngredientDBEntry> {
  const results = new Map<string, IngredientDBEntry>();

  for (const name of rawNames) {
    const normalized = name.trim().toLowerCase();
    let entry = ingredientsByNameIndex.get(normalized);

    // Fallback: try deaccented version (e.g. "glycérine" → "glycerine")
    if (!entry) {
      entry = ingredientsByNameIndex.get(deaccent(normalized));
    }

    if (entry) {
      results.set(normalized, entry);
    }
  }

  return results;
}

/**
 * Resolve ingredients by name (asynchronous wrapper for backward compatibility).
 */
export async function resolveIngredientsByNames(
  rawNames: string[]
): Promise<Map<string, IngredientDBEntry>> {
  return resolveIngredients(rawNames);
}

/**
 * Fuzzy search for ingredients by query string.
 */
export async function searchIngredientFuzzy(
  query: string,
  limit = 5
): Promise<IngredientDBEntry[]> {
  const normalized = query.toLowerCase();
  const results: IngredientDBEntry[] = [];

  // Collect all matching entries (no early break — we need to rank them)
  for (const entry of ingredientsCache.values()) {
    if (
      entry.name.toLowerCase().includes(normalized) ||
      entry.aliases.some(alias => alias.toLowerCase().includes(normalized)) ||
      entry.description.toLowerCase().includes(normalized)
    ) {
      results.push(entry);
    }
  }

  // Rank results: prefer exact matches and simple (short, single-ingredient) names
  results.sort((a, b) => {
    const aName = a.name.toLowerCase();
    const bName = b.name.toLowerCase();

    // 1. Exact name match is the best
    if (aName === normalized && bName !== normalized) return -1;
    if (bName === normalized && aName !== normalized) return 1;

    // 2. Fewer slashes = simpler ingredient (compound INCI names have many /)
    const aSlashes = (a.name.match(/\//g) || []).length;
    const bSlashes = (b.name.match(/\//g) || []).length;
    if (aSlashes !== bSlashes) return aSlashes - bSlashes;

    // 3. Shorter name = usually more relevant
    if (a.name.length !== b.name.length) return a.name.length - b.name.length;

    // 4. Name starts with query is better
    if (aName.startsWith(normalized) && !bName.startsWith(normalized)) return -1;
    if (bName.startsWith(normalized) && !aName.startsWith(normalized)) return 1;

    return 0;
  });

  return results.slice(0, limit);
}

/**
 * Find a single ingredient by name with fallback to fuzzy search.
 */
export async function findIngredientByName(
  name: string
): Promise<IngredientDBEntry | null> {
  const normalized = name.toLowerCase();

  // Exact match first
  let exact = ingredientsByNameIndex.get(normalized);
  // Fallback: deaccented match
  if (!exact) exact = ingredientsByNameIndex.get(deaccent(normalized));
  if (exact) return exact;

  // Fallback to fuzzy search
  const fuzzy = await searchIngredientFuzzy(name, 1);
  return fuzzy.length > 0 ? fuzzy[0] : null;
}

/**
 * Advanced search with filters (category, safety flags, etc.).
 */
export async function advancedSearchIngredients(
  query: string,
  filters: SearchFilters,
  limit = 20
): Promise<IngredientDBEntry[]> {
  const normalized = query.toLowerCase();
  const results: IngredientDBEntry[] = [];

  for (const entry of ingredientsCache.values()) {
    // Text match
    if (
      !entry.name.toLowerCase().includes(normalized) &&
      !entry.description.toLowerCase().includes(normalized)
    ) {
      continue;
    }

    // Apply filters
    if (filters.category && entry.category !== filters.category) continue;
    if (filters.pregnancySafe !== undefined && entry.pregnancySafe !== filters.pregnancySafe) continue;
    if (filters.fungalAcneSafe !== undefined && entry.fungalAcneSafe !== filters.fungalAcneSafe) continue;
    if (filters.comedogenicMax !== undefined && entry.comedogenic !== null && entry.comedogenic > filters.comedogenicMax) continue;
    if (filters.rating && entry.rating !== filters.rating) continue;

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
