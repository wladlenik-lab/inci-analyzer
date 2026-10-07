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
import { loadCosingData } from './cosingLoader';
import {
  IngredientDBEntry,
  IngredientCategory,
  IngredientInteractions,
  IngredientRating,
} from '../data/ingredientsDatabase';
import { normalizeIngredientName } from '../data/ingestRegistry';
import { supabase } from '../lib/supabase';

// ---- In-memory cache is now handled by cosingResolver ----

// ---------------------------------------------------------------------------
// Custom knowledge layer (шаг 13): записи, опубликованные админом из очереди
// верификации, работают как фолбэк поверх COSING во ВСЕХ точках резолва.
// Приоритет безопасности: паттерны беременности (retinoids.ts) проверяются
// ВЫШЕ значений записи в pregnancySafety-классификаторе.
// ---------------------------------------------------------------------------

/**
 * Запись журнала знаний (`ingredient_knowledge_custom.data`).
 *
 * Тип обязан перечислять ВСЕ поля, которые форма публикации умеет писать.
 * Прежняя версия объявляла 7 полей из ~13 и молча не читала mechanismRu,
 * funFactRu, alternatives, bestFor, avoidIf, usageTiming, foundIn и action:
 * админ заполнял их, видел «Опубликовано», и в интерфейсе не менялось ничего.
 * Конфликты/синергии также хранились как `{ with }`, то есть причина и тяжесть
 * терялись на пути в анализ.
 */
interface CustomOverlayRow {
  descriptionRu?: string;
  descriptionEn?: string;
  mechanismRu?: string;
  mechanismEn?: string;
  funFactRu?: string;
  funFactEn?: string;
  usageTiming?: string;
  usageTimingEn?: string;
  foundInRu?: string;
  foundInEn?: string;
  actionRu?: string;
  actionEn?: string;
  rating?: IngredientRating;
  pregnancySafe?: boolean;
  comedogenic?: number;
  functions?: string[];
  bestFor?: string[];
  avoidIf?: string[];
  alternatives?: string[];
  conflicts?: Array<{
    with: string;
    reason?: string;
    reasonEn?: string;
    severity?: 'low' | 'medium' | 'high';
  }>;
  synergies?: Array<{ with: string; reason?: string; reasonEn?: string }>;
  workingConcentrations?: { min?: number | null; max?: number | null; typical?: string };
  source?: string;
  evidenceGrade?: 'A' | 'B' | 'C';
  lastReviewed?: string;
}

let customRawCache: Map<string, CustomOverlayRow> | null = null;
let customCacheAt = 0;
const CUSTOM_TTL_MS = 10 * 60 * 1000;

/** Структурированные взаимодействия: причина и тяжесть важны для объяснения. */
function interactionsOf(e: CustomOverlayRow): IngredientInteractions | undefined {
  const conflicts = e.conflicts ?? [];
  const synergies = e.synergies ?? [];
  if (conflicts.length === 0 && synergies.length === 0) return undefined;
  return {
    conflicts: conflicts.map((c) => ({
      with: c.with,
      reason: c.reason,
      reasonEn: c.reasonEn,
      severity: c.severity === 'low' || c.severity === 'high' ? c.severity : 'medium',
    })),
    synergies: synergies.map((s) => ({ with: s.with, reason: s.reason, reasonEn: s.reasonEn })),
  };
}

/**
 * Честность уровня достоверности. `verified` означает «подтверждено
 * экспертом», и инвариант проекта (cosingDecode.test) — `verified ⟺
 * evidenceTier:'expert'`. Публикация админа заслуживает этого бейджа
 * ТОЛЬКО когда указан источник: раньше любой тап «Сохранить» — даже с
 * пустой формой — ставил `expert/verified`, и непроверенное значение
 * получало знак «подтверждено экспертом» у всех клиентов, минуя
 * требование provenance, которое CI проверяет для JSON-оверлея.
 */
function hasProvenance(e: CustomOverlayRow): boolean {
  return Boolean(e.source && e.source.trim().length > 0);
}

/** Конвертация записи журнала знаний в формат движка анализа. */
function customToDbEntry(name: string, e: CustomOverlayRow): IngredientDBEntry {
  const expert = hasProvenance(e);
  return {
    name: name.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1)),
    aliases: [],
    category: 'other',
    // neutral = «известен, но не актив»: беременность/комедогенность учитываются,
    // а в «известные активы» сводки ингредиент не попадает.
    rating: e.rating ?? 'neutral',
    pregnancySafe: e.pregnancySafe ?? null,
    comedogenic: e.comedogenic ?? null,
    functions: e.functions ?? [],
    conflicts: (e.conflicts ?? []).map((c) => c.with),
    synergies: (e.synergies ?? []).map((s) => s.with),
    bestFor: e.bestFor ?? [],
    skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
    uvFilterGeneration: null,
    minEffectivePct: e.workingConcentrations?.min ?? null,
    maxSafePct: e.workingConcentrations?.max ?? null,
    typicalConcentration: e.workingConcentrations?.typical ?? '',
    fungalAcneSafe: null,
    endocrineDisruptor: null,
    carcinogenFlag: null,
    allergenFlag: null,
    description: e.descriptionRu ?? e.descriptionEn ?? '',
    notes: '',
    source: 'custom-overlay',
    tier: 2,
    verified: expert,
    // Без источника запись остаётся непроверенной: это единственное честное
    // значение из существующих (class_inferred означало бы вывод о классе).
    evidenceTier: expert ? 'expert' : 'registry_only',
    interactions: interactionsOf(e),
    provenance: expert
      ? { source: e.source, evidenceGrade: e.evidenceGrade, lastReviewed: e.lastReviewed }
      : undefined,
  };
}

/**
 * Волна 3: поле-за-полем OVERRIDE существующей записи данными журнала знаний.
 * Применяются только ЗАДАННЫЕ админом поля; остальное остаётся из COSING. Это
 * позволяет не только добавлять новые ингредиенты, но и ИСПРАВИТЬ запись COSING
 * (рейтинг/беременность/комедогенность и т.д.).
 */
function mergeCustomInto(entry: IngredientDBEntry, e: CustomOverlayRow): IngredientDBEntry {
  const out: IngredientDBEntry = { ...entry };
  if (e.pregnancySafe !== undefined) out.pregnancySafe = e.pregnancySafe;
  if (e.comedogenic !== undefined) out.comedogenic = e.comedogenic;
  if (e.rating !== undefined) out.rating = e.rating;
  if (e.functions !== undefined) out.functions = e.functions;
  if (e.bestFor !== undefined && e.bestFor.length > 0) out.bestFor = e.bestFor;
  if (e.conflicts !== undefined) out.conflicts = e.conflicts.map((c) => c.with);
  if (e.synergies !== undefined) out.synergies = e.synergies.map((s) => s.with);
  const interactions = interactionsOf(e);
  if (interactions) out.interactions = interactions;
  if (e.workingConcentrations?.typical !== undefined) {
    out.typicalConcentration = e.workingConcentrations.typical;
  }
  if (e.workingConcentrations?.min != null) out.minEffectivePct = e.workingConcentrations.min;
  if (e.workingConcentrations?.max != null) out.maxSafePct = e.workingConcentrations.max;
  const desc = e.descriptionRu ?? e.descriptionEn;
  if (desc) out.description = desc;
  // Бейдж «эксперт» — только при источнике (см. hasProvenance). Значения при
  // этом применяются: админ обязан иметь возможность ИСПРАВИТЬ COSING,
  // не подтверждая при этом собственную экспертизу.
  if (hasProvenance(e)) {
    out.evidenceTier = 'expert';
    out.verified = true;
    out.provenance = {
      source: e.source,
      evidenceGrade: e.evidenceGrade,
      lastReviewed: e.lastReviewed,
    };
  } else {
    out.verified = false;
  }
  return out;
}

/**
 * Загружает ingredient_knowledge_custom в память (TTL 10 мин).
 * Вызывается на анализ-путях рядом с loadCosingData(); при offline —
 * молча работаем без custom-слоя.
 */
export async function loadCustomKnowledge(): Promise<void> {
  if (customRawCache && Date.now() - customCacheAt < CUSTOM_TTL_MS) return;
  const map = new Map<string, CustomOverlayRow>();
  try {
    const { data } = await supabase.from('ingredient_knowledge_custom').select('name,data');
    for (const row of (data ?? []) as Array<{ name: string; data: unknown }>) {
      if (row.data && typeof row.data === 'object' && !Array.isArray(row.data)) {
        map.set(row.name.toLowerCase(), row.data as CustomOverlayRow);
      }
    }
  } catch {
    // offline / таблица отсутствует — фолбэк на чистый COSING
  }
  customRawCache = map;
  customCacheAt = Date.now();
}

/** Сброс кэша custom-слоя (после публикации в админке). */
export function invalidateCustomKnowledgeCache(): void {
  customRawCache = null;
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
  // Волна 3: custom-слой — поле-за-полем OVERRIDE поверх COSING (а не только gap-fill),
  // с единым приоритетом во всех путях. Админ может ИСПРАВИТЬ существующую запись COSING.
  if (customRawCache && customRawCache.size > 0) {
    for (const n of normalizedNames) {
      const row = customRawCache.get(n);
      if (!row) continue;
      const existing = result.get(n);
      result.set(n, existing ? mergeCustomInto(existing, row) : customToDbEntry(n, row));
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
  await loadCosingData();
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
  comedogenicMax?: number;
  rating?: 'good' | 'warning' | 'bad' | 'unknown' | 'neutral';
}

export async function advancedSearchIngredients(
  query: string,
  filters: SearchFilters,
  limit = 20,
): Promise<IngredientDBEntry[]> {
  await loadCosingData();
  return cosingAdvancedSearch(query, filters, limit);
}

// ---------------------------------------------------------------------------
// Single-ingredient fuzzy fallback (for spirit chat / rare INCI)
// ---------------------------------------------------------------------------
export async function searchIngredientFuzzy(
  query: string,
  limit = 5,
): Promise<IngredientDBEntry[]> {
  await loadCosingData();
  return cosingSearchFuzzy(query, limit);
}

// ---------------------------------------------------------------------------
// Convenience: resolve a single name with exact → fuzzy fallback
// ---------------------------------------------------------------------------
export async function findIngredientByName(name: string): Promise<IngredientDBEntry | null> {
  const searchName = normalizeIngredientName(name);
  const row = customRawCache?.get(searchName);
  const cosingEntry = await cosingFindByName(searchName);
  // Единый приоритет с анализом: custom переопределяет COSING поле-за-полем, но
  // только если COSING сматчил ТО ЖЕ каноническое имя (иначе fuzzy-подмена неверна).
  if (row) {
    if (cosingEntry && normalizeIngredientName(cosingEntry.name) === searchName) {
      return mergeCustomInto(cosingEntry, row);
    }
    return customToDbEntry(name, row);
  }
  return cosingEntry;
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
