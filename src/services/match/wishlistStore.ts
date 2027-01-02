/**
 * wishlistStore.ts — persisted wishlist for «Мэтч» (Stage 5).
 *
 * Canonical entries store a stable product identity + catalog version + a safe
 * snapshot. Buckets are account-scoped: guest and each signed-in account keep
 * separate wishlists on the same device. `items` is a derived compatibility
 * view for existing Match UI consumers.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { currentId } from './productAlias';
import type { MatchProduct } from './types';

const GUEST_OWNER = 'guest';

export interface WishlistEntry {
  productId: string;
  catalogVersion: string;
  snapshot: MatchProduct;
  /** true when the product is no longer present in the loaded catalog. */
  stale?: boolean;
  addedAt: string;
  /** Optional user note (e.g. "For winter", "Replace current serum"). */
  note?: string;
}

export interface WishlistState {
  ownerKey: string;
  buckets: Record<string, WishlistEntry[]>;
  /** Derived compatibility view: snapshots for the current owner. */
  items: MatchProduct[];
  entries: WishlistEntry[];
  addToWishlist: (product: MatchProduct) => void;
  removeFromWishlist: (productId: string) => void;
  setWishlistNote: (productId: string, note: string) => void;
  moveWishlistItem: (productId: string, direction: 'up' | 'down') => void;
  hasInWishlist: (productId: string) => boolean;
  clearWishlist: () => void;
  clearAllWishlists: () => void;
  setOwner: (ownerId?: string | null) => void;
  refreshFromCatalog: (products: MatchProduct[]) => void;
}

/** Stable per-product catalog version: curated formula version or content hash. */
export function catalogVersionOf(product: MatchProduct): string {
  if (product.face?.formulaVersion) return product.face.formulaVersion;
  const basis = [
    product.b,
    product.n,
    product.c.join(','),
    product.ci.join(','),
    product.tr.join(','),
    String(product.t),
  ].join('|');
  let hash = 2166136261;
  for (let i = 0; i < basis.length; i++) {
    hash ^= basis.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `obf-${(hash >>> 0).toString(36)}`;
}

function toEntry(product: MatchProduct): WishlistEntry {
  return {
    productId: product.i,
    catalogVersion: catalogVersionOf(product),
    snapshot: product,
    addedAt: new Date().toISOString(),
  };
}

function derive(buckets: Record<string, WishlistEntry[]>, ownerKey: string) {
  const entries = buckets[ownerKey] ?? [];
  return { entries, items: entries.map((e) => e.snapshot) };
}

export const useWishlistStore = create<WishlistState>()(
  persist(
    (set, get) => ({
      ownerKey: GUEST_OWNER,
      buckets: {},
      items: [],
      entries: [],
      addToWishlist: (product) =>
        set((state) => {
          const bucket = state.buckets[state.ownerKey] ?? [];
          const entry = toEntry(product);
          const next = [entry, ...bucket.filter((e) => e.productId !== product.i)];
          const buckets = { ...state.buckets, [state.ownerKey]: next };
          return { buckets, ...derive(buckets, state.ownerKey) };
        }),
      removeFromWishlist: (productId) =>
        set((state) => {
          const bucket = (state.buckets[state.ownerKey] ?? []).filter(
            (e) => e.productId !== productId,
          );
          const buckets = { ...state.buckets, [state.ownerKey]: bucket };
          return { buckets, ...derive(buckets, state.ownerKey) };
        }),
      setWishlistNote: (productId, note) =>
        set((state) => {
          const trimmed = note.trim();
          const bucket = (state.buckets[state.ownerKey] ?? []).map((e) =>
            e.productId === productId ? { ...e, note: trimmed || undefined } : e,
          );
          const buckets = { ...state.buckets, [state.ownerKey]: bucket };
          return { buckets, ...derive(buckets, state.ownerKey) };
        }),
      moveWishlistItem: (productId, direction) =>
        set((state) => {
          const bucket = [...(state.buckets[state.ownerKey] ?? [])];
          const idx = bucket.findIndex((e) => e.productId === productId);
          if (idx < 0) return state;
          const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
          if (targetIdx < 0 || targetIdx >= bucket.length) return state;
          const [moved] = bucket.splice(idx, 1);
          bucket.splice(targetIdx, 0, moved);
          const buckets = { ...state.buckets, [state.ownerKey]: bucket };
          return { buckets, ...derive(buckets, state.ownerKey) };
        }),
      hasInWishlist: (productId) => get().entries.some((e) => e.productId === productId),
      clearWishlist: () =>
        set((state) => {
          const buckets = { ...state.buckets, [state.ownerKey]: [] };
          return { buckets, ...derive(buckets, state.ownerKey) };
        }),
      clearAllWishlists: () => set(() => ({ buckets: {}, items: [], entries: [] })),
      setOwner: (ownerId) =>
        set((state) => {
          const ownerKey = ownerId?.trim() || GUEST_OWNER;
          return { ownerKey, ...derive(state.buckets, ownerKey) };
        }),
      refreshFromCatalog: (products) =>
        set((state) => {
          const byId = new Map(products.map((p) => [p.i, p]));
          const bucket = state.buckets[state.ownerKey] ?? [];
          let changed = false;
          const next = bucket.map((entry) => {
            const live = byId.get(currentId(entry.productId));
            if (!live) {
              if (entry.stale) return entry;
              changed = true;
              return { ...entry, stale: true };
            }
            const version = catalogVersionOf(live);
            if (version === entry.catalogVersion && !entry.stale) return entry;
            changed = true;
            return {
              ...entry,
              productId: live.i,
              catalogVersion: version,
              snapshot: live,
              stale: false,
            };
          });
          if (!changed) return state;
          const unique = next.filter(
            ({ productId }, i) => next.findIndex((e) => e.productId === productId) === i,
          );
          const buckets = { ...state.buckets, [state.ownerKey]: unique };
          return { buckets, ...derive(buckets, state.ownerKey) };
        }),
    }),
    {
      name: 'match-wishlist',
      version: 2,
      storage: createJSONStorage(() => ({
        getItem: (name) => {
          try {
            return localStorage.getItem(name);
          } catch {
            return null;
          }
        },
        setItem: (name, value) => {
          try {
            localStorage.setItem(name, value);
          } catch {
            /* private mode / quota exceeded — keep in-memory state working */
          }
        },
        removeItem: (name) => {
          try {
            localStorage.removeItem(name);
          } catch {
            /* ignore */
          }
        },
      })),
      partialize: (state) => ({ buckets: state.buckets }),
      migrate: (persistedState, version) => {
        const state = (persistedState ?? {}) as {
          items?: MatchProduct[];
          buckets?: Record<string, WishlistEntry[]>;
        };
        if (version < 2) {
          const legacy = Array.isArray(state.items) ? state.items : [];
          return { buckets: { [GUEST_OWNER]: legacy.map(toEntry) } };
        }
        return { buckets: state.buckets ?? {} };
      },
      merge: (persistedState, currentState) => {
        const p = (persistedState ?? {}) as { buckets?: Record<string, WishlistEntry[]> };
        const buckets = p.buckets ?? {};
        // Owner is never trusted from storage: boot starts in the guest bucket
        // until authenticated hydration explicitly switches it.
        return {
          ...currentState,
          buckets,
          ownerKey: GUEST_OWNER,
          ...derive(buckets, GUEST_OWNER),
        };
      },
    },
  ),
);
