/**
 * bagMerge.ts — stable-identity merge helpers for Cosmetic Bag hydration.
 *
 * Stage 5: bag items are merged by their immutable `id`, never by display name.
 * Two different products can share a name (e.g. a generic "SPF 50"), and a
 * renamed product must not duplicate or overwrite an unrelated cloud item.
 */
import type { CosmeticBagItem, RoutineScenario } from '../types';

/** Stable identity of a bag item. Names are labels, not keys. */
export function bagItemKey(item: CosmeticBagItem): string {
  return item.id;
}

/**
 * Merge cloud + local bags. Local wins for the same id (guest/local edits),
 * cloud-only items are preserved. Order: cloud first, then local-only.
 */
export function mergeCosmeticBags(
  cloud: CosmeticBagItem[],
  local: CosmeticBagItem[],
): CosmeticBagItem[] {
  const merged = new Map<string, CosmeticBagItem>();
  for (const item of cloud) merged.set(bagItemKey(item), item);
  for (const item of local) merged.set(bagItemKey(item), item);
  return Array.from(merged.values());
}

/** Local bag items that are not present in ANY routine card (by id). */
export function orphanBagItems(
  localBag: CosmeticBagItem[],
  cards: RoutineScenario[],
): CosmeticBagItem[] {
  const cardItemIds = new Set<string>(cards.flatMap((card) => (card.items ?? []).map(bagItemKey)));
  return localBag.filter((item) => !cardItemIds.has(bagItemKey(item)));
}
