import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { clsx } from 'clsx';
import {
  AlertCircle,
  Check,
  Copy,
  GitCompareArrows,
  Heart,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import type { GoalResult } from '../../services/match/goalEngine';
import type { MatchProduct } from '../../services/match/types';
import { ProductDetailSheet } from './ProductDetailSheet';
import { ProductImage } from './ProductImage';
import { buildMatchCardInsight, buildRankAdvantage } from './matchInsight';

interface ResultsListProps {
  results: GoalResult[];
  hideFooter?: boolean;
  wishlistIds: Set<string>;
  comparedIds: Set<string>;
  bagIds: Set<string>;
  onToggleWishlist: (result: GoalResult) => void;
  onToggleCompare: (result: GoalResult) => void;
  onAddToBag: (result: GoalResult) => void;
  onCopyProduct: (product: MatchProduct) => void;
  onViewProduct: (product: MatchProduct) => void;
  onNewSearch: () => void;
  onOpenWishlist: () => void;
  wishlistCount: number;
  language: 'ru' | 'en';
  t: (key: string, params?: Record<string, unknown>) => string;
}

const RESULTS_BATCH_SIZE = 24;

export function ResultsList({
  results,
  hideFooter = false,
  wishlistIds,
  comparedIds,
  bagIds,
  onToggleWishlist,
  onToggleCompare,
  onAddToBag,
  onCopyProduct,
  onViewProduct,
  onNewSearch,
  onOpenWishlist,
  wishlistCount,
  language,
  t,
}: ResultsListProps) {
  const [openResult, setOpenResult] = useState<GoalResult | null>(null);
  const [shownCount, setShownCount] = useState(RESULTS_BATCH_SIZE);

  useEffect(() => {
    setShownCount(RESULTS_BATCH_SIZE);
  }, [results]);

  const visibleResults = useMemo(() => results.slice(0, shownCount), [results, shownCount]);

  const openDetails = (result: GoalResult) => {
    setOpenResult(result);
    onViewProduct(result.product);
  };

  return (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 py-3">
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
        <>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-start">
            {visibleResults.map((result, index) => {
              const product = result.product;
              const inWishlist = wishlistIds.has(product.i);
              const compared = comparedIds.has(product.i);
              const insight = buildMatchCardInsight(result, language, t);
              const isTopPick = index === 0 && results.length > 1;
              const rankAdvantage = isTopPick ? buildRankAdvantage(result, results[1], t) : null;
              // Процент честный: показываем только когда движок действительно
              // мерил сигналы (иначе «0%» выглядел бы приговором без измерений).
              const showPercent = result.totalSignals > 0 && result.percent > 0;
              const price =
                insight.price === null
                  ? null
                  : new Intl.NumberFormat(language === 'ru' ? 'ru-RU' : 'en-GB', {
                      style: 'currency',
                      currency: 'RUB',
                      maximumFractionDigits: 0,
                    }).format(insight.price);

              return (
                <motion.article
                  key={product.i}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(index * 0.03, 0.24) }}
                  onClick={() => openDetails(result)}
                  className={clsx(
                    'bg-surface border-border-light cursor-pointer rounded-2xl border p-2.5 shadow-sm [contain-intrinsic-size:auto_120px] [content-visibility:auto]',
                    isTopPick && 'border-primary/40 ring-primary/25 ring-2',
                  )}
                  data-testid={`match-result-${product.i}`}
                >
                  {isTopPick && (
                    <div className="mb-1.5 flex items-center gap-2">
                      <p className="text-primary flex shrink-0 items-center gap-1 font-sans text-[10px] font-bold tracking-widest uppercase">
                        <Sparkles size={11} aria-hidden />
                        {t('match.results.topPick')}
                      </p>
                      {rankAdvantage && (
                        <span
                          className="text-text-tertiary min-w-0 truncate font-sans text-[11px]"
                          title={rankAdvantage}
                          data-testid="match-rank-advantage"
                        >
                          {rankAdvantage}
                        </span>
                      )}
                    </div>
                  )}
                  <div className="flex items-start gap-3">
                    <div className="border-border-light flex h-20 w-18 shrink-0 items-center justify-center overflow-hidden rounded-2xl border bg-white">
                      <ProductImage
                        src={product.img}
                        alt={product.n}
                        brand={product.b}
                        photoCount={product.imgs?.length}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-text-tertiary truncate font-sans text-[10px] font-medium tracking-wide uppercase">
                        {product.b}
                      </p>
                      <h3 className="text-text-primary font-sans text-[14px] leading-snug font-semibold">
                        {product.n}
                      </h3>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {showPercent && (
                          <span
                            className="bg-primary-soft text-primary rounded-full px-1.5 py-0.5 font-sans text-[10px] font-semibold"
                            data-testid={`match-metric-${product.i}`}
                          >
                            {t('match.goalStage.matchPercent', { percent: result.percent })}
                          </span>
                        )}
                        {product.spf != null && (
                          <span className="rounded-full bg-orange-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
                            SPF {product.spf}
                          </span>
                        )}
                        {product.hc && (
                          <span className="bg-surface-secondary text-text-tertiary rounded-full px-1.5 py-0.5 font-sans text-[10px]">
                            {t(`match.hairSub.${product.hc}`)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        aria-label={t('match.results.compare')}
                        data-testid={`match-compare-${product.i}`}
                        aria-pressed={compared}
                        onClick={(event) => {
                          event.stopPropagation();
                          onToggleCompare(result);
                        }}
                        className={clsx(
                          'flex h-9 w-9 items-center justify-center rounded-full transition-all active:scale-95',
                          compared ? 'bg-primary-soft text-primary' : 'text-text-tertiary',
                        )}
                      >
                        {compared ? <Check size={15} /> : <GitCompareArrows size={15} />}
                      </button>
                      <button
                        aria-label={
                          inWishlist
                            ? t('match.results.inWishlist')
                            : t('match.results.addWishlist')
                        }
                        data-testid={`match-wishlist-${product.i}`}
                        aria-pressed={inWishlist}
                        onClick={(event) => {
                          event.stopPropagation();
                          onToggleWishlist(result);
                        }}
                        className={clsx(
                          'flex h-9 w-9 items-center justify-center rounded-full transition-all active:scale-95',
                          inWishlist
                            ? 'bg-status-error/10 text-status-error'
                            : 'text-text-tertiary',
                        )}
                      >
                        <Heart size={15} fill={inWishlist ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  </div>

                  <div className="mt-2 space-y-1.5">
                    <div className="flex items-start gap-1.5">
                      <ShieldCheck size={14} className="text-primary mt-0.5 shrink-0" />
                      <p
                        className="text-text-primary font-sans text-[12px] leading-relaxed"
                        data-testid={`match-reason-${product.i}`}
                      >
                        <span className="font-semibold">{t('match.insight.whyFits')}: </span>
                        {insight.reason ?? t('match.insight.noReason')}
                      </p>
                    </div>
                    {insight.nuance && (
                      <div className="flex items-start gap-1.5">
                        <AlertCircle size={14} className="mt-0.5 shrink-0 text-amber-600" />
                        <p
                          className="text-text-secondary font-sans text-[11px] leading-relaxed"
                          data-testid={`match-nuance-${product.i}`}
                        >
                          {insight.nuance}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span
                      className="bg-primary-soft text-primary rounded-full px-2 py-0.5 font-sans text-[10px] font-medium"
                      data-testid={`match-confidence-${product.i}`}
                    >
                      {t('match.insight.confidenceLabel', {
                        level: t(`match.insight.confidence.${insight.confidence}`),
                      })}
                    </span>
                    <span
                      className="bg-surface-secondary text-text-secondary rounded-full px-2 py-0.5 font-sans text-[10px]"
                      data-testid={`match-completeness-${product.i}`}
                    >
                      {t(`match.insight.completeness.${insight.completeness}`)}
                    </span>
                    {price && (
                      <span
                        className="bg-surface-secondary text-text-secondary rounded-full px-2 py-0.5 font-sans text-[10px]"
                        data-testid={`match-price-${product.i}`}
                      >
                        {t('match.insight.observedPrice', { price })}
                      </span>
                    )}
                    {bagIds.has(product.i) && (
                      <span
                        className="text-status-good font-sans text-[10px]"
                        data-testid={`match-owned-${product.i}`}
                      >
                        {t('match.quick.owned')}
                      </span>
                    )}
                  </div>

                  <div className="border-border-light mt-2 flex items-center justify-between gap-2 border-t pt-1.5">
                    <button
                      type="button"
                      data-testid={`match-add-bag-${product.i}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onAddToBag(result);
                      }}
                      className="bg-primary text-text-on-primary flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 font-sans text-[12px] font-semibold active:scale-95"
                    >
                      <ShoppingBag size={14} aria-hidden />
                      {bagIds.has(product.i) ? t('match.quick.owned') : t('match.results.addBag')}
                    </button>
                    <button
                      type="button"
                      data-testid={`match-details-${product.i}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        openDetails(result);
                      }}
                      className="text-primary flex min-h-10 items-center px-1 font-sans text-[12px] font-semibold"
                    >
                      {t('match.insight.details')}
                    </button>
                    <button
                      aria-label={t('match.search.copy.title')}
                      data-testid={`match-copy-${product.i}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onCopyProduct(product);
                      }}
                      className="text-text-tertiary flex h-9 w-9 items-center justify-center rounded-full transition-all active:scale-95"
                    >
                      <Copy size={15} />
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>
          {visibleResults.length < results.length && (
            <button
              type="button"
              data-testid="results-list-show-more"
              onClick={() => setShownCount((n) => n + RESULTS_BATCH_SIZE)}
              className="bg-surface border-border-main text-text-primary flex min-h-11 w-full items-center justify-center rounded-2xl border py-3 font-sans text-[13px] font-semibold active:scale-95"
            >
              {t('match.search.showMore', { count: results.length - visibleResults.length })}
            </button>
          )}
        </>
      )}

      {!hideFooter && (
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
      )}

      <ProductDetailSheet
        result={openResult}
        inWishlist={openResult ? wishlistIds.has(openResult.product.i) : false}
        inBag={openResult ? bagIds.has(openResult.product.i) : false}
        language={language}
        onToggleWishlist={() => openResult && onToggleWishlist(openResult)}
        onCopyProduct={() => openResult && onCopyProduct(openResult.product)}
        onAddToBag={() => {
          if (!openResult) return;
          onAddToBag(openResult);
          setOpenResult(null);
        }}
        onClose={() => setOpenResult(null)}
        t={t}
      />
    </div>
  );
}
