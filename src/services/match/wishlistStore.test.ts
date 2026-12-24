/**
 * wishlistStore.test.ts — Stage 5 identity/version/owner-bucket behaviour.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { useWishlistStore, catalogVersionOf } from './wishlistStore';
import type { MatchProduct } from './types';

const product = (i: string, over: Partial<MatchProduct> = {}): MatchProduct => ({
  i,
  b: 'TestLab',
  n: `Product ${i}`,
  c: ['serum'],
  ci: ['aqua', 'glycerin'],
  tr: ['no-fragrance'],
  t: 1,
  img: '',
  src: 'seed',
  ...over,
});

describe('wishlistStore', () => {
  beforeEach(() => {
    useWishlistStore.getState().clearAllWishlists();
    useWishlistStore.getState().setOwner(null);
    localStorage.clear();
  });

  it('adds products and dedupes by id', () => {
    const { addToWishlist } = useWishlistStore.getState();
    addToWishlist(product('a'));
    addToWishlist(product('a'));
    addToWishlist(product('b'));
    expect(useWishlistStore.getState().items.map((p) => p.i)).toEqual(['b', 'a']);
  });

  it('stores canonical identity + catalog version + snapshot', () => {
    useWishlistStore.getState().addToWishlist(product('a'));
    const entry = useWishlistStore.getState().entries[0];
    expect(entry.productId).toBe('a');
    expect(entry.catalogVersion).toBe(catalogVersionOf(product('a')));
    expect(entry.snapshot.i).toBe('a');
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

  it('keeps guest and account buckets separate', () => {
    useWishlistStore.getState().addToWishlist(product('guest-item'));
    useWishlistStore.getState().setOwner('user-1');
    expect(useWishlistStore.getState().items).toEqual([]);
    useWishlistStore.getState().addToWishlist(product('user-item'));
    expect(useWishlistStore.getState().items.map((p) => p.i)).toEqual(['user-item']);
    useWishlistStore.getState().setOwner('user-2');
    expect(useWishlistStore.getState().items).toEqual([]);
    useWishlistStore.getState().setOwner(null);
    expect(useWishlistStore.getState().items.map((p) => p.i)).toEqual(['guest-item']);
  });

  it('clearWishlist empties only the current owner bucket', () => {
    useWishlistStore.getState().addToWishlist(product('guest-item'));
    useWishlistStore.getState().setOwner('user-1');
    useWishlistStore.getState().addToWishlist(product('user-item'));
    useWishlistStore.getState().clearWishlist();
    expect(useWishlistStore.getState().items).toEqual([]);
    useWishlistStore.getState().setOwner(null);
    expect(useWishlistStore.getState().items.map((p) => p.i)).toEqual(['guest-item']);
  });

  it('clearAllWishlists erases every bucket (shared-device wipe)', () => {
    useWishlistStore.getState().addToWishlist(product('guest-item'));
    useWishlistStore.getState().setOwner('user-1');
    useWishlistStore.getState().addToWishlist(product('user-item'));
    useWishlistStore.getState().clearAllWishlists();
    expect(useWishlistStore.getState().buckets).toEqual({});
    useWishlistStore.getState().setOwner(null);
    expect(useWishlistStore.getState().items).toEqual([]);
  });

  it('persists buckets (not derived items) under match-wishlist v2', () => {
    useWishlistStore.getState().addToWishlist(product('a'));
    const raw = localStorage.getItem('match-wishlist');
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!);
    expect(parsed.version).toBe(2);
    expect(parsed.state.buckets.guest[0].productId).toBe('a');
    expect(parsed.state.items).toBeUndefined();
  });

  it('migrates a v1 full-snapshot wishlist into the guest bucket', async () => {
    localStorage.setItem(
      'match-wishlist',
      JSON.stringify({ state: { items: [product('legacy')] }, version: 1 }),
    );
    await useWishlistStore.persist.rehydrate();
    expect(useWishlistStore.getState().ownerKey).toBe('guest');
    expect(useWishlistStore.getState().items.map((p) => p.i)).toEqual(['legacy']);
    expect(useWishlistStore.getState().entries[0].productId).toBe('legacy');
  });

  it('refreshFromCatalog marks missing products stale and updates changed versions', () => {
    useWishlistStore.getState().addToWishlist(product('a'));
    useWishlistStore.getState().addToWishlist(product('gone'));
    const updated = product('a', { n: 'Renamed A', ci: ['aqua', 'niacinamide'] });
    useWishlistStore.getState().refreshFromCatalog([updated]);
    const entries = useWishlistStore.getState().entries;
    const a = entries.find((e) => e.productId === 'a')!;
    const gone = entries.find((e) => e.productId === 'gone')!;
    expect(a.stale).toBeFalsy();
    expect(a.snapshot.n).toBe('Renamed A');
    expect(a.catalogVersion).toBe(catalogVersionOf(updated));
    expect(gone.stale).toBe(true);
  });

  it('catalogVersionOf changes when the formula content changes', () => {
    const v1 = catalogVersionOf(product('a'));
    const v2 = catalogVersionOf(product('a', { ci: ['aqua', 'glycerin', 'niacinamide'] }));
    expect(v1).not.toBe(v2);
  });

  it('supports Steam-style personal notes and ranked reordering', () => {
    const { addToWishlist, setWishlistNote, moveWishlistItem } = useWishlistStore.getState();
    addToWishlist(product('first'));
    addToWishlist(product('second'));
    addToWishlist(product('third'));
    expect(useWishlistStore.getState().entries.map((e) => e.productId)).toEqual([
      'third',
      'second',
      'first',
    ]);
    moveWishlistItem('first', 'up');
    expect(useWishlistStore.getState().entries.map((e) => e.productId)).toEqual([
      'third',
      'first',
      'second',
    ]);
    setWishlistNote('first', '  For winter routine  ');
    expect(useWishlistStore.getState().entries.find((e) => e.productId === 'first')?.note).toBe(
      'For winter routine',
    );
  });
});
