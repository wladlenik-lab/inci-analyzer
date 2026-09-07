/**
 * wishlistStore.test.ts — persisted wishlist behaviour (plan Step 1).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { useWishlistStore } from './wishlistStore';
import type { MatchProduct } from './types';

const product = (i: string): MatchProduct => ({
  i,
  b: 'TestLab',
  n: `Product ${i}`,
  c: ['serum'],
  ci: ['aqua', 'glycerin'],
  tr: ['no-fragrance'],
  t: 1,
  img: '',
  src: 'seed',
});

describe('wishlistStore', () => {
  beforeEach(() => {
    useWishlistStore.getState().clearWishlist();
    localStorage.clear();
  });

  it('adds products and dedupes by id', () => {
    const { addToWishlist } = useWishlistStore.getState();
    addToWishlist(product('a'));
    addToWishlist(product('a'));
    addToWishlist(product('b'));
    const items = useWishlistStore.getState().items;
    expect(items.map((p) => p.i)).toEqual(['b', 'a']); // newest first, no dupes
  });

  it('removes by product id', () => {
    const { addToWishlist, removeFromWishlist } = useWishlistStore.getState();
    addToWishlist(product('a'));
    addToWishlist(product('b'));
    removeFromWishlist('a');
    expect(useWishlistStore.getState().items.map((p) => p.i)).toEqual(['b']);
  });

  it('hasInWishlist reflects current state', () => {
    const { addToWishlist, hasInWishlist } = useWishlistStore.getState();
    expect(hasInWishlist('a')).toBe(false);
    addToWishlist(product('a'));
    expect(useWishlistStore.getState().hasInWishlist('a')).toBe(true);
  });

  it('clearWishlist empties the list', () => {
    useWishlistStore.getState().addToWishlist(product('a'));
    useWishlistStore.getState().clearWishlist();
    expect(useWishlistStore.getState().items).toEqual([]);
  });

  it('persists to localStorage under match-wishlist', () => {
    useWishlistStore.getState().addToWishlist(product('a'));
    const raw = localStorage.getItem('match-wishlist');
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!);
    expect(parsed.state.items[0].i).toBe('a');
  });
});
