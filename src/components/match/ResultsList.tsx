/**
 * ResultsList — «Мэтч» stage 3: ranked product cards with the honest
 * "X/Y of your choices" metric, relax banner, wishlist toggle, ODbL attribution.
 */
import React, { useState } from 'react';
import { motion } from 'motion/react';
import { clsx } from 'clsx';
import { Heart, RotateCcw, Store } from 'lucide-react';
import type { GoalResult } from '../../services/match/goalEngine';
import { ProductDetailSheet } from './ProductDetailSheet';
import { ProductImage } from './ProductImage';

const TIER_KEYS = ['budget', 'mid', 'premium', 'luxury'] as const;

interface ResultsListProps {
  results: GoalResult[];
  wishlistIds: Set<string>;
  onToggleWishlist: (result: GoalResult) => void;
  onNewSearch: () => void;
  onOpenWishlist: () => void;
  wishlistCount: number;
  t: (key: string, params?: Record<string, unknown>) => string;
}

export function ResultsList({
  results,
  wishlistIds,
  onToggleWishlist,
  onNewSearch,
  onOpenWishlist,
  wishlistCount,
  t,
}: ResultsListProps) {
  const [openResult, setOpenResult] = useState<GoalResult | null>(null);
  return (
    <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
      {results.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <p className="text-text-primary font-serif text-[20px] font-bold">
            {t('match.results.emptyTitle')}
          </p>
          <p className="text-text-secondary max-w-64 font-sans text-[14px]">
            {t('match.results.emptyText')}
          </p>
        </div>
      ) : (
        results.map((r, i) => {
          const p = r.product;
          const inWishlist = wishlistIds.has(p.i);
          const retailers = (p.rt ?? []).slice(0, 2);
          return (
            <motion.article
              key={p.i}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.05, 0.4) }}
              onClick={() => setOpenResult(r)}
              className="bg-surface border-border-light flex cursor-pointer gap-3 rounded-2xl border p-3 shadow-sm"
              data-testid={`match-result-${p.i}`}
            >
              <div className="bg-surface-secondary flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl">
                <ProductImage src={p.img} alt={p.n} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-text-tertiary truncate font-sans text-[11px] font-medium tracking-wide uppercase">
                      {p.b}
                    </p>
                    <h3 className="text-text-primary truncate font-sans text-[14px] font-semibold">
                      {p.n}
                    </h3>
                  </div>
                  <button
                    aria-label={inWishlist ? t('match.results.inWishlist') : t('match.results.addWishlist')}
                    data-testid={`match-wishlist-${p.i}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleWishlist(r);
                    }}
                    className={clsx(
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all active:scale-90',
                      inWishlist ? 'bg-status-error/10 text-status-error' : 'bg-surface-secondary text-text-tertiary',
                    )}
                  >
                    <Heart size={18} fill={inWishlist ? 'currentColor' : 'none'} />
                  </button>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span
                    className={clsx(
                      'rounded-full px-2 py-0.5 font-sans text-[11px] font-semibold',
                      r.percent >= 60
                        ? 'bg-status-good-light text-status-good'
                        : 'bg-primary-soft text-primary',
                    )}
                    data-testid={`match-metric-${p.i}`}
                  >
                    {t('match.goalStage.matchPercent', { percent: r.percent })}
                  </span>
                  <span className="bg-surface-secondary text-text-secondary rounded-full px-2 py-0.5 font-sans text-[11px]">
                    {t(`match.picker.tiers.${TIER_KEYS[p.t]}`)}
                  </span>
                  {p.spf != null && (
                    <span className="rounded-full bg-orange-100 px-2 py-0.5 font-sans text-[11px] font-semibold text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
                      SPF {p.spf}
                    </span>
                  )}
                </div>
                {retailers.length > 0 && (
                  <div className="text-text-tertiary mt-1 flex items-center gap-1 font-sans text-[11px]">
                    <Store size={12} />
                    {t('match.retailers.prefix')}{' '}
                    {retailers.map((id) => t(`match.retailers.${id}`)).join(' · ')}
                  </div>
                )}
              </div>
            </motion.article>
          );
        })
      )}

      <div className="mt-auto flex flex-col items-center gap-3 pt-2">
        <div className="flex w-full gap-3">
          <button
            onClick={onNewSearch}
            data-testid="match-new-search"
            className="bg-surface border-border-light text-text-primary flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border font-sans text-[14px] font-semibold transition-transform active:scale-95"
          >
            <RotateCcw size={16} />
            {t('match.results.newSearch')}
          </button>
          <button
            onClick={onOpenWishlist}
            data-testid="match-open-wishlist"
            className="bg-primary text-text-on-primary flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl font-sans text-[14px] font-semibold transition-transform active:scale-95"
          >
            <Heart size={16} />
            {t('match.results.openWishlist', { count: wishlistCount })}
          </button>
        </div>
        <p className="text-text-tertiary max-w-72 text-center font-sans text-[11px] leading-snug">
          {t('match.results.attribution')}
        </p>
      </div>

      <ProductDetailSheet
        product={openResult?.product ?? null}
        matchedChoices={openResult?.matched ?? []}
        inWishlist={openResult ? wishlistIds.has(openResult.product.i) : false}
        onToggleWishlist={() => openResult && onToggleWishlist(openResult)}
        onClose={() => setOpenResult(null)}
        t={t}
      />
    </div>
  );
}
