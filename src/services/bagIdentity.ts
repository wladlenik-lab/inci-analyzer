/**
 * bagIdentity.ts — safe duplicate detection for explicit "add to bag" flows.
 *
 * Catalog items dedupe by catalogProductId. Manual/history analyses dedupe by
 * normalized composition + product type. Intentional store-level duplication
 * (duplicateCosmeticBagItem) is NOT affected by this helper.
 */
import type { CosmeticBagItem } from '../types';

export function normalizeBagComposition(raw?: string): string {
  return (raw ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export interface BagCandidate {
  catalogProductId?: string;
  rawComposition?: string;
  productType?: string;
}

export function findBagDuplicate(
  items: CosmeticBagItem[],
  candidate: BagCandidate,
): CosmeticBagItem | undefined {
  if (candidate.catalogProductId) {
    return items.find((item) => item.catalogProductId === candidate.catalogProductId);
  }
  const composition = normalizeBagComposition(candidate.rawComposition);
  if (!composition) return undefined;
  return items.find(
    (item) =>
      normalizeBagComposition(item.rawComposition) === composition &&
      (!candidate.productType || item.productType === candidate.productType),
  );
}

/** All items across the active bag and every routine card. */
export function allBagItems(state: {
  cosmeticBag: CosmeticBagItem[];
  scenarios?: { items?: CosmeticBagItem[] }[];
}): CosmeticBagItem[] {
  const cards = state.scenarios ?? [];
  return [...state.cosmeticBag, ...cards.flatMap((card) => card.items ?? [])];
}
