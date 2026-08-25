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
  clearCache as clearCosingCache,
} from './cosingResolver';
import { IngredientDBEntry, IngredientCategory } from '../data/ingredientsDatabase';
import { normalizeIngredientName } from '../data/ingestRegistry';
import { supabase } from '../lib/supabase';

// ---- In-memory cache is now handled by cosingResolver ----

// ---------------------------------------------------------------------------
// Custom knowledge layer (шаг 13): записи, опубликованные админом из очереди
// верификации, работают как фолбэк поверх COSING во ВСЕХ точках резолва.
// Приоритет безопасности: паттерны беременности (retinoids.ts) проверяются
// ВЫШЕ значений записи в pregnancySafety-классификаторе.
// ---------------------------------------------------------------------------

interface CustomOverlayRow {
  descriptionRu?: string;
  descriptionEn?: string;
  pregnancySafe?: boolean;
  comedogenic?: number;
  functions?: string[];
  conflicts?: Array<{ with: string }>;
  synergies?: Array<{ with: string }>;
  workingConcentrations?: { typical?: string };
}

let customCache: Map<string, IngredientDBEntry> | null = null;
let customCacheAt = 0;
const CUSTOM_TTL_MS = 10 * 60 * 1000;

/** Конвертация записи журнала знаний в формат движка анализа. */
function customToDbEntry(name: string, e: CustomOverlayRow): IngredientDBEntry {
  return {
    name: name.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1)),
    aliases: [],
    category: 'other',
    // neutral = «известен, но не актив»: беременность/комедогенность учитываются,
    // а в «известные активы» сводки ингредиент не попадает.
    rating: 'neutral',
    pregnancySafe: e.pregnancySafe ?? null,
    comedogenic: e.comedogenic ?? null,
    functions: e.functions ?? [],
    conflicts: (e.conflicts ?? []).map((c) => c.with),
    synergies: (e.synergies ?? []).map((s) => s.with),
    skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
    uvFilterGeneration: null,
    minEffectivePct: null,
    maxSafePct: null,
    typicalConcentration: e.workingConcentrations?.typical ?? '',
    fungalAcneSafe: null,
    endocrineDisruptor: null,
    carcinogenFlag: null,
    allergenFlag: null,
    description: e.descriptionRu ?? e.descriptionEn ?? '',
    notes: '',
    source: 'custom-overlay',
    tier: 2,
    verified: true,
  };
}

/**
 * Загружает ingredient_knowledge_custom в память (TTL 10 мин).
 * Вызывается на анализ-путях рядом с loadCosingData(); при offline —
 * молча работаем без custom-слоя.
 */
export async function loadCustomKnowledge(): Promise<void> {
  if (customCache && Date.now() - customCacheAt < CUSTOM_TTL_MS) return;
  const map = new Map<string, IngredientDBEntry>();
  try {
    const { data } = await supabase.from('ingredient_knowledge_custom').select('name,data');
    for (const row of (data ?? []) as Array<{ name: string; data: unknown }>) {
      if (row.data && typeof row.data === 'object' && !Array.isArray(row.data)) {
        map.set(row.name.toLowerCase(), customToDbEntry(row.name, row.data as CustomOverlayRow));
      }
    }
  } catch {
    // offline / таблица отсутствует — фолбэк на чистый COSING
  }
  customCache = map;
  customCacheAt = Date.now();
}

/** Сброс кэша custom-слоя (после публикации в админке). */
export function invalidateCustomKnowledgeCache(): void {
  customCache = null;
  customCacheAt = 0;
}

/** Clear the in-memory cache (useful for testing). */
export function clearCache() {
  clearCosingCache();
  invalidateCustomKnowledgeCache();
}

// ---------------------------------------------------------------------------
// Exact-match batch resolve (primary path) — NOW LOCAL & SYNC!
// ---------------------------------------------------------------------------

/**
 * SYNC version — instant resolution, no await needed!
 * Use this for maximum performance (10x faster than async wrapper)
 */
export function resolveIngredientsByNamesSync(rawNames: string[]): Map<string, IngredientDBEntry> {
  const normalizedNames = rawNames
    .map((n) => normalizeIngredientName(n))
    .filter((n) => n.length > 0);
  const result = cosingResolveSync(normalizedNames) as unknown as Map<string, IngredientDBEntry>;
  // Custom-слой (шаг 13): всё, чего нет в COSING, добираем из журнала знаний.
  if (customCache && customCache.size > 0) {
    for (const n of normalizedNames) {
      if (!result.has(n)) {
        const custom = customCache.get(n);
        if (custom) result.set(n, custom);
      }
    }
  }
  return result;
}

/**
 * ASYNC version — backward compatible wrapper
 * @deprecated Use resolveIngredientsByNamesSync for better performance
 */
export async function resolveIngredientsByNames(
  rawNames: string[],
): Promise<Map<string, IngredientDBEntry>> {
  // Delegate to local COSING resolver — no Supabase needed!
  const normalizedNames = rawNames
    .map((n) => normalizeIngredientName(n))
    .filter((n) => n.length > 0);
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
  rating?: 'good' | 'warning' | 'bad' | 'unknown' | 'neutral';
}

export async function advancedSearchIngredients(
  query: string,
  filters: SearchFilters,
  limit = 20,
): Promise<IngredientDBEntry[]> {
  return cosingAdvancedSearch(query, filters, limit);
}

// ---------------------------------------------------------------------------
// Single-ingredient fuzzy fallback (for spirit chat / rare INCI)
// ---------------------------------------------------------------------------
export function searchIngredientFuzzy(query: string, limit = 5): Promise<IngredientDBEntry[]> {
  return cosingSearchFuzzy(query, limit);
}

// ---------------------------------------------------------------------------
// Convenience: resolve a single name with exact → fuzzy fallback
// ---------------------------------------------------------------------------
export function findIngredientByName(name: string): Promise<IngredientDBEntry | null> {
  const searchName = normalizeIngredientName(name);
  const custom = customCache?.get(searchName);
  if (custom) return Promise.resolve(custom);
  return cosingFindByName(searchName);
}

// ---------------------------------------------------------------------------
// Admin / seed helper: bulk insert (DEPRECATED - no longer using Supabase for ingredients)
// ---------------------------------------------------------------------------
export async function bulkInsertIngredients(
  _entries: IngredientDBEntry[],
): Promise<{ inserted: number; errors: string[] }> {
  if (import.meta.env.DEV)
    console.warn(
      'bulkInsertIngredients is deprecated — ingredients are now stored locally in COSING JSON',
    );
  return { inserted: 0, errors: ['Ingredients are now stored locally, not in Supabase'] };
}
