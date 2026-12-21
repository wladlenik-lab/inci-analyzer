/**
 * Knowledge Overlay Loader.
 *
 * Loads the static ingredient knowledge overlay (top ~300 ingredients) and
 * merges it with COSING data to produce enriched ingredient records. Overlay
 * data takes priority over COSING for overlapping fields. Moved out of the
 * deleted Spirit service (plan «Мэтч» Step 4): the admin publish flow still
 * invalidates the custom overlay cache here.
 */

import { IngredientDBEntry } from '../data/ingredientsDatabase';
import { normalizeIngredientName } from '../data/ingestRegistry';
import { canonicalKnowledgeKey } from '../data/knowledgeOverlayAliases';
import { findIngredientByName, searchIngredientFuzzy } from './cosingResolver';
import { fetchIngredientKnowledge } from './cosingDataFetch';
import { getFamilyKnowledgeOverlayEntry } from './ingredientFamilyDossiers';
import { supabase } from '../lib/supabase';
import { Lang } from './ingredientLabels';
import {
  getCustomKnowledgeCache,
  invalidateCustomKnowledgeCache as invalidateSharedCustomKnowledgeCache,
} from './customKnowledgeCache';

// ─── Overlay data types ────────────────────────────────────────────────────────

export interface KnowledgeConflict {
  with: string;
  reason: string;
  /** English reason (falls back to `reason` when absent). */
  reasonEn?: string;
  severity: 'low' | 'medium' | 'high';
}

export interface KnowledgeSynergy {
  with: string;
  reason: string;
  reasonEn?: string;
}

export interface KnowledgeConcentration {
  min: number | null;
  max: number | null;
  typical: string;
}

export interface KnowledgeOverlayEntry {
  descriptionRu?: string;
  descriptionEn?: string;
  mechanismRu?: string;
  mechanismEn?: string;
  /** Функции для ингредиентов, которых нет в COSING (переопределяют cosing.functions). */
  functions?: string[];
  workingConcentrations?: KnowledgeConcentration;
  comedogenic?: number;
  pregnancySafe?: boolean;
  conflicts?: KnowledgeConflict[];
  synergies?: KnowledgeSynergy[];
  bestFor?: string[];
  avoidIf?: string[];
  funFactRu?: string;
  funFactEn?: string;
  alternatives?: string[];
  usageTiming?: string;
  /** English variant of usageTiming (RU stays in `usageTiming`; B4 fills the data). */
  usageTimingEn?: string;
  /** В каких типах средств встречается ингредиент (шаг 10-1, фидбек аудита). */
  foundInRu?: string;
  foundInEn?: string;
  /** Практическая рекомендация «что делать» (шаг 10-1). */
  actionRu?: string;
  actionEn?: string;
  // Волна 1 (схема v2): provenance курируемой записи.
  source?: string;
  evidenceGrade?: 'A' | 'B' | 'C';
  lastReviewed?: string;
  classInferred?: boolean;
}

export interface EnrichedIngredient {
  cosing: IngredientDBEntry | null;
  overlay: KnowledgeOverlayEntry | null;
  name: string;
  // Merged/computed fields
  description: string;
  category: string;
  rating: string;
  functions: string[];
  pregnancySafe: boolean | null;
  comedogenic: number | null;
  conflicts: KnowledgeConflict[];
  synergies: KnowledgeSynergy[];
  workingConcentrations: KnowledgeConcentration | null;
  bestFor: string[];
  avoidIf: string[];
  usageTiming: string | null;
  usageTimingEn: string | null;
  isEnriched: boolean; // whether overlay data is present
}

// ─── Overlay cache ─────────────────────────────────────────────────────────────

let overlayCache: Map<string, KnowledgeOverlayEntry> | null = null;

/**
 * Load the static knowledge overlay (lazy, cached).
 */
async function loadOverlay(): Promise<Map<string, KnowledgeOverlayEntry>> {
  if (overlayCache) return overlayCache;

  try {
    const data = await fetchIngredientKnowledge();
    overlayCache = new Map();
    for (const [key, value] of Object.entries(data)) {
      overlayCache.set(key.toLowerCase(), value as unknown as KnowledgeOverlayEntry);
    }
    return overlayCache;
  } catch {
    // Overlay not yet available — return empty map
    overlayCache = new Map();
    return overlayCache;
  }
}

// ─── Custom knowledge overlay (runtime, из БД; шаг 13) ─────────────────────────

let customCache: Map<string, KnowledgeOverlayEntry> | null = null;
let customCacheAt = 0;
const CUSTOM_TTL_MS = 10 * 60 * 1000;

/** Сброс кэша custom-слоя (вызывается админкой после публикации). */
export function invalidateCustomOverlayCache(): void {
  customCache = null;
  customCacheAt = 0;
  invalidateSharedCustomKnowledgeCache();
}

/**
 * Читает ingredient_knowledge_custom (публичное чтение). Защитно: битые
 * записи игнорируются; при offline/ошибке — пустая карта (фолбэк на JSON-сид).
 */
async function loadCustomOverlay(): Promise<Map<string, KnowledgeOverlayEntry>> {
  if (customCache && Date.now() - customCacheAt < CUSTOM_TTL_MS) return customCache;
  const map = await getCustomKnowledgeCache(async () => {
    const { data } = await supabase.from('ingredient_knowledge_custom').select('name,data');
    return (data ?? []) as Array<{ name: string; data: unknown }>;
  });
  customCache = map as Map<string, KnowledgeOverlayEntry>;
  customCacheAt = Date.now();
  return customCache;
}

/**
 * Get an enriched ingredient record by name.
 * Merges COSING data with the static overlay (overlay takes priority).
 * Приоритет слоёв (шаг 13): custom (БД) > JSON-оверлей > семейные досье.
 * Safety-паттерны беременности (retinoids.ts) применяются выше всех слоёв
 * в pregnancySafety-классификаторе и не переопределяются записями БД.
 */
export async function getEnrichedIngredient(
  name: string,
  lang: Lang = 'ru',
): Promise<EnrichedIngredient | null> {
  const [cosing, overlayMap, customMap] = await Promise.all([
    findIngredientByName(name),
    loadOverlay(),
    loadCustomOverlay(),
  ]);

  // Also try overlay by normalized name
  const normalized = name.toLowerCase().trim();
  /**
   * Алиас (например «2-Phenoxyethanol») резолвится в запись с каноническим
   * именем «Phenoxyethanol». Оверлей ключуется каноническим именем, поэтому
   * без второго ключа карточка такого ингредиента оставалась пустой: ни
   * описания, ни источника — при том что в базе всё есть.
   */
  const canonical = cosing ? normalizeIngredientName(cosing.name) : canonicalKnowledgeKey(name);
  const keys = [...new Set([normalized, canonical, canonicalKnowledgeKey(normalized)])];
  // Слои склеиваются ПО ПОЛЯМ, а не заменяют друг друга целиком. Прежний
  // `customMap.get(...) ?? overlayMap.get(...) ?? family` означал: админ
  // опубликовал одно поле (например pregnancySafe) — и карточка ингредиента
  // потеряла механизм, тайминг, «где встречается», рекомендацию и источники из
  // JSON-оверлея. Приоритет каждого поля прежний: custom > json > семья.
  const overlay = mergeOverlayLayers(
    normalizeFamilyOverlay(getFamilyKnowledgeOverlayEntry(name, cosing ?? undefined)),
    ...keys.map((key) => overlayMap.get(key)),
    ...keys.map((key) => customMap.get(key)),
  );

  // If neither COSING nor overlay has this ingredient, return null
  if (!cosing && !overlay) {
    // Last resort: fuzzy search COSING
    const fuzzy = await searchIngredientFuzzy(name, 1);
    if (fuzzy.length === 0 && !overlay) return null;
    return buildEnriched(fuzzy[0] ?? null, overlay, name, lang);
  }

  return buildEnriched(cosing, overlay, name, lang);
}

/** Title-case an INCI-ish term: "salicylic acid" → "Salicylic Acid". */
function titleCase(term: string): string {
  return term.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1));
}

/**
 * Склейка слоёв оверлея по полям: последние слои важнее, но не затирают
 * незаполненное. Пустые строки и пустые массивы значениями не считаются —
 * иначе одна опубликованная «галочка» обнулила бы весь курированный текст.
 */
export function mergeOverlayLayers(
  ...layers: Array<KnowledgeOverlayEntry | null | undefined>
): KnowledgeOverlayEntry | null {
  const out: Record<string, unknown> = {};
  let any = false;
  for (const layer of layers) {
    if (!layer) continue;
    for (const [key, value] of Object.entries(layer)) {
      if (value === undefined || value === null) continue;
      if (typeof value === 'string' && !value.trim()) continue;
      if (Array.isArray(value) && value.length === 0) continue;
      out[key] = value;
      any = true;
    }
  }
  return any ? (out as KnowledgeOverlayEntry) : null;
}

function normalizeFamilyOverlay(
  overlay: ReturnType<typeof getFamilyKnowledgeOverlayEntry> | null | undefined,
): KnowledgeOverlayEntry | null {
  if (!overlay) return null;

  return {
    ...overlay,
    conflicts: overlay.conflicts?.map((item) => ({
      ...item,
      severity:
        item.severity === 'low' || item.severity === 'medium' || item.severity === 'high'
          ? item.severity
          : 'medium',
    })),
  };
}

/**
 * Get multiple enriched ingredients (parallel).
 */
export async function getEnrichedIngredients(
  names: string[],
  lang: Lang = 'ru',
): Promise<EnrichedIngredient[]> {
  const results = await Promise.all(names.map((n) => getEnrichedIngredient(n, lang)));
  return results.filter((r): r is EnrichedIngredient => r !== null);
}

/**
 * Check if the knowledge overlay is loaded.
 */
export function isOverlayLoaded(): boolean {
  return overlayCache !== null && overlayCache.size > 0;
}

/**
 * List all curated overlay entries (rebuild: compositional recommender ranks
 * over this set). Custom DB layer is merged on top of the JSON seed.
 */
export async function listOverlayEntries(): Promise<
  Array<{ name: string; entry: KnowledgeOverlayEntry }>
> {
  const [base, custom] = await Promise.all([loadOverlay(), loadCustomOverlay()]);
  // Те же поля-за-полями, что и на экране ингредиента: иначе «композиционный
  // подбор» и карточка показывали бы разный набор знаний об одном имени.
  const merged = new Map<string, KnowledgeOverlayEntry>();
  for (const [k, v] of base) merged.set(k, v);
  for (const [k, v] of custom) {
    merged.set(k, mergeOverlayLayers(merged.get(k), v) ?? v);
  }
  return [...merged.entries()].map(([name, entry]) => ({ name, entry }));
}

/**
 * Get the number of entries in the overlay.
 */
export async function getOverlaySize(): Promise<number> {
  const map = await loadOverlay();
  return map.size;
}

// ─── Internal ──────────────────────────────────────────────────────────────────

function buildEnriched(
  cosing: IngredientDBEntry | null,
  overlay: KnowledgeOverlayEntry | null,
  name: string,
  lang: Lang = 'ru',
): EnrichedIngredient {
  // Base values from COSING. When the overlay knows this ingredient but the
  // COSING name is an unrelated chemical synonym (e.g. query "salicylic acid"
  // resolving to "Benzoic acid, 2-hydroxy-"), prefer the clean requested name.
  let baseName = cosing?.name ?? name;
  if (overlay && cosing) {
    const query = name.toLowerCase().trim();
    const cosingLower = cosing.name.toLowerCase();
    if (cosingLower !== query && !cosingLower.includes(query)) {
      baseName = titleCase(query);
    }
  }
  // COSING stores some INCI names in ALL CAPS ("RETINOL") — normalize for display
  if (baseName.length > 3 && baseName === baseName.toUpperCase() && /[a-zа-яеё]/i.test(baseName)) {
    baseName = titleCase(baseName.toLowerCase());
  }
  const category = cosing?.category ?? 'unknown';
  const rating = cosing?.rating ?? 'unknown';
  // Overlay-функции важнее COSING: для новых ингредиентов COSING пуст.
  const functions = overlay?.functions?.length ? overlay.functions : (cosing?.functions ?? []);

  // Merged fields (overlay overrides COSING)
  const pregnancySafe = overlay?.pregnancySafe ?? cosing?.pregnancySafe ?? null;
  const comedogenic = overlay?.comedogenic ?? cosing?.comedogenic ?? null;
  const conflicts = overlay?.conflicts ?? [];
  const synergies = overlay?.synergies ?? [];
  const workingConcentrations = overlay?.workingConcentrations ?? null;
  const bestFor = overlay?.bestFor ?? [];
  const avoidIf = overlay?.avoidIf ?? [];
  // usageTiming resolves per language: EN prefers usageTimingEn, falls back to RU.
  const usageTiming =
    (lang === 'en' ? (overlay?.usageTimingEn ?? overlay?.usageTiming) : overlay?.usageTiming) ??
    null;
  const usageTimingEn = overlay?.usageTimingEn ?? null;

  // Build human-readable description
  const description = buildDescription(cosing, overlay, lang);

  return {
    cosing,
    overlay,
    name: baseName,
    description,
    category,
    rating,
    functions,
    pregnancySafe,
    comedogenic,
    conflicts,
    synergies,
    workingConcentrations,
    bestFor,
    avoidIf,
    usageTiming,
    usageTimingEn,
    isEnriched: overlay !== null,
  };
}

function buildDescription(
  cosing: IngredientDBEntry | null,
  overlay: KnowledgeOverlayEntry | null,
  lang: Lang = 'ru',
): string {
  // Prefer overlay descriptions in the requested language
  if (lang === 'en') {
    if (overlay?.descriptionEn) return overlay.descriptionEn;
    if (overlay?.descriptionRu) return overlay.descriptionRu;
  } else {
    if (overlay?.descriptionRu) return overlay.descriptionRu;
    if (overlay?.descriptionEn) return overlay.descriptionEn;
  }

  // Fallback: generate from COSING category + functions
  if (cosing) {
    const catLabel = CATEGORY_LABELS[cosing.category] ?? cosing.category;
    const funcLabels = cosing.functions
      .slice(0, 4)
      .map((f) => FUNCTION_LABELS[f] ?? f)
      .join(', ');
    if (lang === 'en') {
      return funcLabels
        ? `${cosing.name} — ${cosing.category.replace(/_/g, ' ')}. Main functions: ${funcLabels}.`
        : `${cosing.name} — ${cosing.category.replace(/_/g, ' ')}.`;
    }
    if (funcLabels) {
      return `${cosing.name} — ${catLabel}. Основные функции: ${funcLabels}.`;
    }
    return `${cosing.name} — ${catLabel}.`;
  }

  return '';
}

/** Pick the localized reason of a conflict/synergy entry. */
export function localizedReason(item: { reason: string; reasonEn?: string }, lang: Lang): string {
  return lang === 'en' ? (item.reasonEn ?? item.reason) : item.reason;
}

// ─── Human-readable labels ─────────────────────────────────────────────────────

const CATEGORY_LABELS: Record<string, string> = {
  active: 'активный компонент',
  humectant: 'увлажнитель',
  emollient: 'эмолент',
  occlusive: 'окклюзив',
  surfactant: 'ПАВ',
  emulsifier: 'эмульгатор',
  preservative: 'консервант',
  fragrance: 'отдушка',
  solvent: 'растворитель',
  uv_filter: 'УФ-фильтр',
  thickener: 'загуститель',
  antioxidant: 'антиоксидант',
  pH_adjuster: 'регулятор pH',
  colorant: 'краситель',
  chelating: 'хелатирующий агент',
  antimicrobial: 'антимикробный агент',
  botanical: 'растительный экстракт',
  silicone: 'силикон',
  unknown: 'ингредиент',
};

const FUNCTION_LABELS: Record<string, string> = {
  hydration: 'увлажнение',
  moisturizing: 'увлажнение',
  barrier_repair: 'восстановление барьера',
  anti_aging: 'антивозрастное действие',
  exfoliation: 'отшелушивание',
  brightening: 'осветление',
  sebum_control: 'контроль себума',
  cell_renewal: 'обновление клеток',
  antioxidant: 'антиоксидантная защита',
  soothing: 'успокоение',
  anti_inflammatory: 'противовоспалительное',
  cleansing: 'очищение',
  conditioning: 'кондиционирование',
  film_forming: 'плёнкообразование',
  UV_protection: 'УФ-защита',
  preservative: 'консервация',
  emulsifying: 'эмульгирование',
  fragrance: 'ароматизация',
  thickening: 'загущение',
  pH_adjusting: 'регулирование pH',
  chelating: 'хелатирование',
  antimicrobial: 'антимикробное действие',
};
