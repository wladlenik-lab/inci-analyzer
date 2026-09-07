/**
 * ProductDetailSheet — tap on a matched product: INCI chips linking to the
 * existing /ingredient/:name screen, brand/tier info, wishlist toggle.
 */
import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useNavigate } from 'react-router';
import { Heart, X } from 'lucide-react';
import { clsx } from 'clsx';
import type { MatchProduct } from '../../services/match/types';
import { useAppStore } from '../../store';
import { getRuIngredientDisplayName } from '../../services/ruIngredientNames';
import { ProductImage } from './ProductImage';

interface ProductDetailSheetProps {
  product: MatchProduct | null;
  matchedChoices: string[];
  inWishlist: boolean;
  onToggleWishlist: () => void;
  onClose: () => void;
  t: (key: string, params?: Record<string, unknown>) => string;
}

export function ProductDetailSheet({
  product,
  matchedChoices,
  inWishlist,
  onToggleWishlist,
  onClose,
  t,
}: ProductDetailSheetProps) {
  const navigate = useNavigate();
  const { profile } = useAppStore();

  return (
    <AnimatePresence>
      {product && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[110] bg-black/60"
            onClick={onClose}
          />
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[120] flex max-h-[75vh] justify-center">
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="bg-surface pointer-events-auto w-full max-w-107 overflow-y-auto rounded-t-3xl shadow-xl"
              data-testid="match-product-sheet"
            >
              <div className="border-border-light flex items-start gap-3 border-b px-5 py-4">
                <div className="bg-surface-secondary flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl">
                  <ProductImage src={product.img} alt={product.n} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-text-tertiary truncate font-sans text-[11px] font-medium tracking-wide uppercase">
                    {product.b}
                  </p>
                  <h3 className="text-text-primary font-sans text-[15px] leading-snug font-semibold">
                    {product.n}
                  </h3>
                  {product.spf != null && (
                    <span className="mt-1 inline-block rounded-full bg-orange-100 px-2 py-0.5 font-sans text-[11px] font-semibold text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
                      SPF {product.spf}
                    </span>
                  )}
                </div>
                <button onClick={onClose} className="text-text-tertiary -mt-1 -mr-1 p-2">
                  <X size={20} />
                </button>
              </div>

              <div className="px-5 py-4">
                <h4 className="text-text-secondary mb-2 font-sans text-[12px] font-semibold tracking-wide uppercase">
                  {t('match.results.ingredients')}
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {product.ci.map((inci) => {
                    const matched = matchedChoices.includes(inci);
                    return (
                      <button
                        key={inci}
                        onClick={() => navigate(`/ingredient/${encodeURIComponent(inci)}`)}
                        className={clsx(
                          'rounded-full border px-2.5 py-1 font-sans text-[12px] transition-transform active:scale-95',
                          matched
                            ? 'border-primary bg-primary-soft text-primary font-semibold'
                            : 'border-border-light bg-surface-secondary text-text-secondary',
                        )}
                        data-testid={`match-inci-${inci}`}
                        title={inci}
                      >
                        {profile.language === 'ru'
                          ? (getRuIngredientDisplayName(inci) ?? inci)
                          : inci}
                      </button>
                    );
                  })}
                </div>

                <button
                  onClick={onToggleWishlist}
                  className={clsx(
                    'mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-2xl font-sans text-[14px] font-semibold transition-transform active:scale-95',
                    inWishlist
                      ? 'bg-status-error/10 text-status-error'
                      : 'bg-primary text-text-on-primary',
                  )}
                  data-testid="match-sheet-wishlist"
                >
                  <Heart size={16} fill={inWishlist ? 'currentColor' : 'none'} />
                  {inWishlist ? t('match.results.inWishlist') : t('match.results.addWishlist')}
                </button>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
