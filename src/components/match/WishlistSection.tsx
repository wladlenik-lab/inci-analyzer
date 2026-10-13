/**
 * WishlistSection — profile entry point for the «Мэтч» wishlist:
 * count summary + latest items + navigation to /match.
 */
import React from 'react';
import { useNavigate } from 'react-router';
import { Heart } from 'lucide-react';
import { useWishlistStore } from '../../services/match/wishlistStore';

interface WishlistSectionProps {
  t: (key: string, params?: Record<string, unknown>) => string;
}

export function WishlistSection({ t }: WishlistSectionProps) {
  const items = useWishlistStore((s) => s.items);
  const removeFromWishlist = useWishlistStore((s) => s.removeFromWishlist);
  const navigate = useNavigate();

  return (
    <div className="bg-surface border-border-light mx-4 mt-3 rounded-2xl border p-4">
      <button
        onClick={() => navigate('/match')}
        className="flex min-h-[44px] w-full items-center gap-3 text-left"
        data-testid="profile-wishlist-entry"
      >
        <span className="bg-primary-soft text-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-full">
          <Heart size={19} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="text-text-primary block font-sans text-[15px] font-semibold">
            {t('match.wishlist.title')}
            {items.length > 0 && ` (${items.length})`}
          </span>
          <span className="text-text-tertiary block truncate font-sans text-[12px]">
            {items.length === 0
              ? t('match.wishlist.empty')
              : items
                  .slice(0, 2)
                  .map((p) => p.n)
                  .join(' · ')}
          </span>
        </span>
      </button>

      {items.length > 0 && (
        <div className="border-border-light mt-3 flex flex-col gap-1.5 border-t pt-3">
          {items.slice(0, 5).map((p) => (
            <div key={p.i} className="flex items-center justify-between gap-2">
              <span className="text-text-primary truncate font-sans text-[13px]">
                {p.b} — {p.n}
              </span>
              <button
                onClick={() => removeFromWishlist(p.i)}
                className="text-status-error shrink-0 font-sans text-[11px] font-medium"
              >
                {t('match.wishlist.remove')}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
