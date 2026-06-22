/**
 * productActions.ts
 *
 * Single source of truth for "what does this product do" — the functional
 * action axes shown as the goal badge and the product-profile strength bars.
 *
 * Previously this logic was duplicated in reportBuilder.ts and
 * ProductAnalyzerRouter.ts with diverging axis keys (router used `barrier` /
 * `sun_protection` while the DB functions are `barrier_repair` /
 * `uv_protection`), which silently dropped those axes on the specialized path.
 * Centralising it here removes that drift and makes the dominant-action choice
 * deterministic (continuous weight + explicit tie-break) instead of depending
 * on the order of `db.functions`.
 */

import { Ingredient, ProductAction, ProductActionAxis } from "../types";
import { IngredientDBEntry } from "../data/ingredientsDatabase";

/** Unified ingredient-name cleaner (used for DB-map lookups). */
export function cleanIngredientName(name: string): string {
  return name
    .replace(/\([^)]*\)/g, "")
    .replace(/\d+[.,]?\d*\s*%/g, "")
    .replace(/\*/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Maps a raw DB function name to its canonical action axis.
 * Skincare functions normalise onto the `ProductActionAxis` enum;
 * hair functions keep their own identifier (rendered with a fallback icon).
 */
const FUNCTION_TO_AXIS: Record<string, string> = {
  // Skin
  hydration: "hydration",
  barrier_repair: "barrier",
  antioxidant: "antioxidant",
  soothing: "soothing",
  anti_inflammatory: "soothing",
  brightening: "brightening",
  exfoliation: "exfoliation",
  anti_aging: "anti_aging",
  sebum_control: "sebum_control",
  pore_care: "sebum_control",
  uv_protection: "sun_protection",
  anti_acne: "anti_acne",
  antimicrobial: "anti_acne",
  // Hair
  cleansing: "cleansing",
  conditioning: "conditioning",
  smoothing: "smoothing",
  strengthening: "strengthening",
  dandruff_control: "dandruff_control",
  scalp_soothing: "scalp_soothing",
  film_forming: "film_forming",
  volume: "volume",
};

/** Russian label per canonical axis. */
const AXIS_LABEL_RU: Record<string, string> = {
  hydration: "Увлажнение",
  barrier: "Восстановление барьера",
  antioxidant: "Антиоксидантная защита",
  soothing: "Успокоение",
  brightening: "Осветление",
  exfoliation: "Отшелушивание",
  anti_aging: "Анти-эйдж",
  sebum_control: "Контроль жирности",
  sun_protection: "Солнцезащита",
  anti_acne: "Против акне",
  cleansing: "Очищение (волосы)",
  conditioning: "Кондиционирование",
  smoothing: "Разглаживание",
  strengthening: "Укрепление",
  dandruff_control: "Против перхоти",
  scalp_soothing: "Успокоение кожи головы",
  film_forming: "Защитная пленка",
  volume: "Объем",
};

/**
 * Deterministic tie-break priority for equal-weight axes.
 * Earlier = wins. Defining/treatment axes rank above generic hydration so a
 * vitamin-C serum surfaces "Осветление" rather than an arbitrary tied axis.
 */
const AXIS_PRIORITY: string[] = [
  "sun_protection",
  "anti_acne",
  "exfoliation",
  "brightening",
  "anti_aging",
  "sebum_control",
  "barrier",
  "antioxidant",
  "soothing",
  "hydration",
  // hair
  "dandruff_control",
  "strengthening",
  "smoothing",
  "conditioning",
  "scalp_soothing",
  "volume",
  "film_forming",
  "cleansing",
];

function priorityIndex(axis: string): number {
  const idx = AXIS_PRIORITY.indexOf(axis);
  return idx === -1 ? AXIS_PRIORITY.length : idx;
}

function positionWeight(position: number): number {
  if (position < 3) return 3;
  if (position < 6) return 2;
  if (position < 10) return 1;
  return 0.3;
}

function strengthBucket(weight: number): ProductAction["strength"] {
  if (weight >= 4) return 3;  // Was 5 - lowered for better sensitivity
  if (weight >= 2) return 2;  // Was 2.5 - lowered for better sensitivity
  if (weight >= 0.8) return 1;
  return 0;
}

/** Sorts actions by continuous weight desc, with a deterministic tie-break. */
export function sortActions(actions: ProductAction[]): ProductAction[] {
  return [...actions].sort((a, b) => {
    const wa = a.weight ?? a.strength;
    const wb = b.weight ?? b.strength;
    if (wb !== wa) return wb - wa;
    const pa = priorityIndex(a.axis);
    const pb = priorityIndex(b.axis);
    if (pa !== pb) return pa - pb;
    return a.axis.localeCompare(b.axis);
  });
}

/** Returns the dominant (most prominent) action, or null. */
export function getDominantAction(actions: ProductAction[]): ProductAction | null {
  const meaningful = actions.filter((a) => a.strength > 0);
  const pool = meaningful.length > 0 ? meaningful : actions;
  if (pool.length === 0) return null;
  return sortActions(pool)[0];
}

/**
 * Computes the weighted functional action axes for a product.
 * Accumulates by canonical axis (so related functions like `pore_care` and
 * `sebum_control` merge), then returns actions sorted deterministically.
 */
export function computeProductActions(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  cleanFn: (name: string) => string = cleanIngredientName,
): ProductAction[] {
  const axisMap: Record<string, { contributors: Set<string>; weight: number }> = {};

  for (const ing of ingredients) {
    const db = dbMap.get(cleanFn(ing.name));
    if (!db) continue;
    const fns = [...(db.functions || []), ...(db.hairFunctions || [])];
    const w = positionWeight(ing.position);
    for (const fn of fns) {
      const axis = FUNCTION_TO_AXIS[fn];
      if (!axis) continue;
      if (!axisMap[axis]) axisMap[axis] = { contributors: new Set(), weight: 0 };
      axisMap[axis].weight += w;
      axisMap[axis].contributors.add(db.name);
    }
  }

  const actions: ProductAction[] = Object.entries(axisMap).map(([axis, data]) => ({
    axis: axis as ProductActionAxis,
    labelRu: AXIS_LABEL_RU[axis] || axis,
    strength: strengthBucket(data.weight),
    weight: Math.round(data.weight * 10) / 10,
    contributors: Array.from(data.contributors),
  }));

  return sortActions(actions);
}
