import { useEffect, useMemo, useState } from 'react';
import { clsx } from 'clsx';
import { Check, Heart, Plus, RotateCcw, TriangleAlert } from 'lucide-react';
import type { GoalResult } from '../../services/match/goalEngine';
import type { MatchProduct } from '../../services/match/types';
import { getRuIngredientDisplayName } from '../../services/ruIngredientNames';
import { useAppStore } from '../../store';
import { PrimaryButton } from '../ui';
import { CatalogLine, WishButton } from './CatalogLine';
import { ProductDetailSheet } from './ProductDetailSheet';
import { buildMatchCardInsight } from './matchInsight';

interface ResultsListProps {
  results: GoalResult[];
  hideFooter?: boolean;
  /** Список ещё сверяется с профилем: пустоту не показываем. */
  pending?: boolean;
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
  pending = false,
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
  const personalized = useAppStore((s) => s.profile.personalized === true);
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

  const displayName = (inci: string) =>
    (language === 'ru' ? getRuIngredientDisplayName(inci) : null) ?? inci;

  return (
    <div className="space-y-4 px-5 py-3">
      {pending ? (
        Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            aria-hidden
            className="bg-surface-secondary h-44 animate-pulse rounded-3xl"
          />
        ))
      ) : results.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-text-primary font-serif text-[22px] font-bold">
            {t('match.results.emptyTitle')}
          </p>
          <p className="text-text-secondary mx-auto mt-1.5 max-w-72 text-[15px]">
            {t('match.results.emptyText')}
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-start">
            {visibleResults.map((result, index) => {
              const product = result.product;
              const compared = comparedIds.has(product.i);
              const owned = bagIds.has(product.i);
              const insight = buildMatchCardInsight(result, language, t, displayName);
              const best = index === 0 && results.length > 1;
              const price =
                insight.price === null
                  ? null
                  : new Intl.NumberFormat(language === 'ru' ? 'ru-RU' : 'en-GB', {
                      style: 'currency',
                      currency: 'RUB',
                      maximumFractionDigits: 0,
                    }).format(insight.price);

              return (
                <div
                  key={product.i}
                  className="[contain-intrinsic-size:auto_190px] [content-visibility:auto]"
                >
                  <CatalogLine
                    product={product}
                    testId={`match-result-${product.i}`}
                    onOpen={() => openDetails(result)}
                    trailing={
                      <WishButton
                        product={product}
                        on={wishlistIds.has(product.i)}
                        onToggle={() => onToggleWishlist(result)}
                      />
                    }
                    note={
                      <>
                        {best && (
                          <span className="text-primary block font-semibold">
                            {t('match.results.topPick')}
                          </span>
                        )}
                        {/* Анкета заполнена, а причины нет: совет заполнить её был бы неправдой. */}
                        {(insight.reason || !personalized) && (
                          <span className="line-clamp-2" data-testid={`match-reason-${product.i}`}>
                            {insight.reason ?? t('match.insight.noReason')}
                          </span>
                        )}
                        {insight.nuance && (
                          <span
                            className="mt-1 flex gap-1.5"
                            data-testid={`match-nuance-${product.i}`}
                          >
                            <TriangleAlert
                              size={15}
                              aria-hidden
                              className="text-status-warning mt-0.5 shrink-0"
                            />
                            <span className="line-clamp-2">{insight.nuance}</span>
                          </span>
                        )}
                        {price && (
                          <span
                            className="text-text-tertiary mt-1 block"
                            data-testid={`match-price-${product.i}`}
                          >
                            {t('match.insight.observedPrice', { price })}
                          </span>
                        )}
                      </>
                    }
                  >
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        data-testid={`match-add-bag-${product.i}`}
                        disabled={owned}
                        onClick={() => onAddToBag(result)}
                        className={clsx(
                          'flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-[14px] font-semibold',
                          owned ? 'text-status-good' : 'bg-primary-soft text-primary',
                        )}
                      >
                        {owned ? <Check size={17} aria-hidden /> : <Plus size={17} aria-hidden />}
                        <span data-testid={owned ? `match-owned-${product.i}` : undefined}>
                          {t(owned ? 'match.quick.owned' : 'match.results.addBag')}
                        </span>
                      </button>
                      <button
                        type="button"
                        data-testid={`match-compare-${product.i}`}
                        aria-pressed={compared}
                        onClick={() => onToggleCompare(result)}
                        className={clsx(
                          'flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full border px-4 text-[14px] font-medium',
                          compared
                            ? 'border-primary text-primary'
                            : 'border-border-main text-text-primary',
                        )}
                      >
                        {compared && <Check size={17} aria-hidden />}
                        {t('match.results.compare')}
                      </button>
                    </div>
                  </CatalogLine>
                </div>
              );
            })}
          </div>
          {visibleResults.length < results.length && (
            <PrimaryButton
              tone="soft"
              data-testid="results-list-show-more"
              onClick={() => setShownCount((n) => n + RESULTS_BATCH_SIZE)}
            >
              {t('match.search.showMore', { count: results.length - visibleResults.length })}
            </PrimaryButton>
          )}
        </>
      )}

      {!hideFooter && (
        <div className="space-y-2.5 pt-2">
          <PrimaryButton tone="soft" data-testid="match-new-search" onClick={onNewSearch}>
            <RotateCcw size={18} aria-hidden />
            {t('match.results.newSearch')}
          </PrimaryButton>
          <PrimaryButton data-testid="match-open-wishlist" onClick={onOpenWishlist}>
            <Heart size={18} aria-hidden />
            {t('match.results.openWishlist', { count: wishlistCount })}
          </PrimaryButton>
          <p className="text-text-tertiary text-center text-[13px] leading-snug">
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
