/**
 * Knowledge Overlay Loader for Spirit AI Expert System.
 *
 * Loads the static ingredient knowledge overlay (top ~300 ingredients)
 * and merges it with COSING data to produce enriched ingredient records.
 * Overlay data takes priority over COSING for overlapping fields.
 */

import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { findIngredientByName, searchIngredientFuzzy } from '../cosingResolver';

// ─── Overlay data types ────────────────────────────────────────────────────────

export interface KnowledgeConflict {
  with: string;
  reason: string;
  severity: 'low' | 'medium' | 'high';
}

export interface KnowledgeSynergy {
  with: string;
  reason: string;
}

export interface KnowledgeConcentration {
  min: number | null;
  max: number | null;
  typical: string;
}

export interface KnowledgeOverlayEntry {
  descriptionRu?: string;
  descriptionEn?: string;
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
    const mod = await import('../../data/ingredient-knowledge.json');
    const data = (mod.default ?? mod) as Record<string, KnowledgeOverlayEntry>;
    overlayCache = new Map();
    for (const [key, value] of Object.entries(data)) {
      overlayCache.set(key.toLowerCase(), value);
    }
    return overlayCache;
  } catch {
    // Overlay not yet available — return empty map
    overlayCache = new Map();
    return overlayCache;
  }
}

/**
 * Get an enriched ingredient record by name.
 * Merges COSING data with the static overlay (overlay takes priority).
 */
export async function getEnrichedIngredient(name: string): Promise<EnrichedIngredient | null> {
  const [cosing, overlayMap] = await Promise.all([
    findIngredientByName(name),
    loadOverlay(),
  ]);

  // Also try overlay by normalized name
  const normalized = name.toLowerCase().trim();
  const overlay = overlayMap.get(normalized) ?? null;

  // If neither COSING nor overlay has this ingredient, return null
  if (!cosing && !overlay) {
    // Last resort: fuzzy search COSING
    const fuzzy = await searchIngredientFuzzy(name, 1);
    if (fuzzy.length === 0 && !overlay) return null;
    return buildEnriched(fuzzy[0] ?? null, overlay, name);
  }

  return buildEnriched(cosing, overlay, name);
}

/**
 * Get multiple enriched ingredients (parallel).
 */
export async function getEnrichedIngredients(
  names: string[],
): Promise<EnrichedIngredient[]> {
  const results = await Promise.all(names.map(n => getEnrichedIngredient(n)));
  return results.filter((r): r is EnrichedIngredient => r !== null);
}

/**
 * Check if the knowledge overlay is loaded.
 */
export function isOverlayLoaded(): boolean {
  return overlayCache !== null && overlayCache.size > 0;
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
): EnrichedIngredient {
  // Base values from COSING
  const baseName = cosing?.name ?? name;
  const category = cosing?.category ?? 'unknown';
  const rating = cosing?.rating ?? 'unknown';
  const functions = cosing?.functions ?? [];

  // Merged fields (overlay overrides COSING)
  const pregnancySafe = overlay?.pregnancySafe ?? cosing?.pregnancySafe ?? null;
  const comedogenic = overlay?.comedogenic ?? cosing?.comedogenic ?? null;
  const conflicts = overlay?.conflicts ?? [];
  const synergies = overlay?.synergies ?? [];
  const workingConcentrations = overlay?.workingConcentrations ?? null;
  const bestFor = overlay?.bestFor ?? [];
  const avoidIf = overlay?.avoidIf ?? [];
  const usageTiming = overlay?.usageTiming ?? null;

  // Build human-readable description
  const description = buildDescription(cosing, overlay);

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
    isEnriched: overlay !== null,
  };
}

function buildDescription(
  cosing: IngredientDBEntry | null,
  overlay: KnowledgeOverlayEntry | null,
): string {
  // Prefer overlay descriptions
  if (overlay?.descriptionRu) return overlay.descriptionRu;
  if (overlay?.descriptionEn) return overlay.descriptionEn;

  // Fallback: generate from COSING category + functions
  if (cosing) {
    const catLabel = CATEGORY_LABELS[cosing.category] ?? cosing.category;
    const funcLabels = cosing.functions.slice(0, 4).map(f => FUNCTION_LABELS[f] ?? f).join(', ');
    if (funcLabels) {
      return `${cosing.name} — ${catLabel}. Основные функции: ${funcLabels}.`;
    }
    return `${cosing.name} — ${catLabel}.`;
  }

  return '';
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
  'uv_filter': 'УФ-фильтр',
  thickener: 'загуститель',
  antioxidant: 'антиоксидант',
  'pH_adjuster': 'регулятор pH',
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
  'anti_inflammatory': 'противовоспалительное',
  cleansing: 'очищение',
  conditioning: 'кондиционирование',
  film_forming: 'плёнкообразование',
  'UV_protection': 'УФ-защита',
  preservative: 'консервация',
  emulsifying: 'эмульгирование',
  fragrance: 'ароматизация',
  thickening: 'загущение',
  'pH_adjusting': 'регулирование pH',
  chelating: 'хелатирование',
  antimicrobial: 'антимикробное действие',
};
