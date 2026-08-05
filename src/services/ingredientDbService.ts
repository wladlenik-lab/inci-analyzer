/**
 * ingredientDbService.ts
 * 
 * This service now uses LOCAL COSING data instead of Supabase RPC.
 * All ingredient resolution happens client-side — no network requests needed!
 * 
 * Supabase is now ONLY used for:
 * - User authentication
 * - User profiles/routines/analyses
 * - Admin monitoring
 */

import {
  resolveIngredients as cosingResolveSync,
  resolveIngredientsByNames as cosingResolveByNames,
  searchIngredientFuzzy as cosingSearchFuzzy,
  findIngredientByName as cosingFindByName,
  advancedSearchIngredients as cosingAdvancedSearch,
  clearCache as clearCosingCache
} from './cosingResolver';
import { IngredientDBEntry, IngredientCategory } from "../data/ingredientsDatabase";
import { normalizeIngredientName } from "../data/ingestRegistry";

// ---- In-memory cache is now handled by cosingResolver ----

/** Clear the in-memory cache (useful for testing). */
export function clearCache() {
  clearCosingCache();
}

// ---------------------------------------------------------------------------
// Exact-match batch resolve (primary path) — NOW LOCAL & SYNC!
// ---------------------------------------------------------------------------

/**
 * SYNC version — instant resolution, no await needed!
 * Use this for maximum performance (10x faster than async wrapper)
 */
export function resolveIngredientsByNamesSync(
  rawNames: string[],
): Map<string, IngredientDBEntry> {
  const normalizedNames = rawNames.map(n => normalizeIngredientName(n)).filter(n => n.length > 0);
  return cosingResolveSync(normalizedNames) as unknown as Map<string, IngredientDBEntry>;
}

/**
 * ASYNC version — backward compatible wrapper
 * @deprecated Use resolveIngredientsByNamesSync for better performance
 */
export async function resolveIngredientsByNames(
  rawNames: string[],
): Promise<Map<string, IngredientDBEntry>> {
  // Delegate to local COSING resolver — no Supabase needed!
  const normalizedNames = rawNames.map(n => normalizeIngredientName(n)).filter(n => n.length > 0);
  return cosingResolveByNames(normalizedNames);
}

// ---------------------------------------------------------------------------
// Advanced Search: filter by safety flags, categories, and concerns
// ---------------------------------------------------------------------------
export interface SearchFilters {
  category?: IngredientCategory;
  pregnancySafe?: boolean;
  fungalAcneSafe?: boolean;
  spiritApproved?: boolean;
  comedogenicMax?: number;
  rating?: "good" | "warning" | "bad" | "unknown" | "neutral";
}

export async function advancedSearchIngredients(
  query: string,
  filters: SearchFilters,
  limit = 20
): Promise<IngredientDBEntry[]> {
  return cosingAdvancedSearch(query, filters, limit);
}

// ---------------------------------------------------------------------------
// Single-ingredient fuzzy fallback (for spirit chat / rare INCI)
// ---------------------------------------------------------------------------
export function searchIngredientFuzzy(
  query: string,
  limit = 5,
): Promise<IngredientDBEntry[]> {
  return cosingSearchFuzzy(query, limit);
}

// ---------------------------------------------------------------------------
// Convenience: resolve a single name with exact → fuzzy fallback
// ---------------------------------------------------------------------------
export function findIngredientByName(
  name: string,
): Promise<IngredientDBEntry | null> {
  const searchName = normalizeIngredientName(name);
  return cosingFindByName(searchName);
}

// ---------------------------------------------------------------------------
// Admin / seed helper: bulk insert (DEPRECATED - no longer using Supabase for ingredients)
// ---------------------------------------------------------------------------
export async function bulkInsertIngredients(
  _entries: IngredientDBEntry[],
): Promise<{ inserted: number; errors: string[] }> {
  if (import.meta.env.DEV) console.warn('bulkInsertIngredients is deprecated — ingredients are now stored locally in COSING JSON');
  return { inserted: 0, errors: ['Ingredients are now stored locally, not in Supabase'] };
}
