/**
 * wishlistStore.ts — persisted wishlist for «Мэтч» (plan Step 1).
 *
 * Stores full product snapshots so the list survives product-DB rebuilds.
 * Pattern follows appStore: zustand + persist (createJSONStorage/localStorage).
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { MatchProduct } from './types';

export interface WishlistState {
  items: MatchProduct[];
  /** Adds the product unless its id is already present. */
  addToWishlist: (product: MatchProduct) => void;
  removeFromWishlist: (productId: string) => void;
  hasInWishlist: (productId: string) => boolean;
  clearWishlist: () => void;
}

export const useWishlistStore = create<WishlistState>()(
  persist(
    (set, get) => ({
      items: [],
      addToWishlist: (product) =>
        set((state) => {
          if (state.items.some((p) => p.i === product.i)) return state;
          return { items: [product, ...state.items] };
        }),
      removeFromWishlist: (productId) =>
        set((state) => ({ items: state.items.filter((p) => p.i !== productId) })),
      hasInWishlist: (productId) => get().items.some((p) => p.i === productId),
      clearWishlist: () => set({ items: [] }),
    }),
    {
      name: 'match-wishlist',
      version: 1,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
