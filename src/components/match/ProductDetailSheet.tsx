/**
 * ProductDetailSheet — tap on a matched product: honest quality + why-it-matched
 * (goal actives, concern fit, calm-formula traits), INCI chips linking to the
 * ingredient screen, add-to-bag and wishlist actions.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useNavigate } from 'react-router';
import { ChevronDown, ChevronUp, Copy, FlaskConical, Heart, ShoppingBag, X } from 'lucide-react';
import { clsx } from 'clsx';
import type { GoalResult } from '../../services/match/goalEngine';
import { useDialogA11y } from '../../hooks';
import { getRuIngredientDisplayName } from '../../services/ruIngredientNames';
import { brandSlugForProduct, canonicalBrandOf } from '../../services/match/brandCatalog';
import { ProductGallery } from './ProductGallery';
import { FaceEvidence } from './FaceEvidence';
import { matchedTokenLabels, matchTokenLabels } from './matchTokenLabel';
import { buildCatalogFormulaSummary, buildCatalogShortDescription } from './catalogFormulaSummary';
import { ReportIssueButton } from '../common/ReportIssueButton';

const POSITIVE_TRAITS = [
  'no-fragrance',
  'no-alcohol',
  'no-silicones',
  'no-essential-oils',
  'no-sls',
  'vegan-friendly',
  'mineral-filters',
  'chemical-filters',
];

interface ProductDetailSheetProps {
  result: GoalResult | null;
  inWishlist: boolean;
  inBag: boolean;
  language: 'ru' | 'en';
  onToggleWishlist: () => void;
  onAddToBag: () => void;
  /** «Скопировать название» — вместо убранных ссылок на покупку. */
  onCopyProduct: () => void;
  onClose: () => void;
  t: (key: string, params?: Record<string, unknown>) => string;
}

export function ProductDetailSheet({
  result,
  inWishlist,
  inBag,
  language,
  onToggleWishlist,
  onAddToBag,
  onCopyProduct,
  onClose,
  t,
}: ProductDetailSheetProps) {
  const navigate = useNavigate();
  const product = result?.product ?? null;
  const matched = useMemo(() => new Set(result?.matched ?? []), [result?.matched]);
  const [showAllIngredients, setShowAllIngredients] = useState(false);

  useEffect(() => {
    setShowAllIngredients(false);
  }, [product?.i]);

  const summary = useMemo(
    () => (product ? buildCatalogFormulaSummary(product, matched, language) : null),
    [product, matched, language],
  );
  const shortDescription = useMemo(
    () =>
      product && summary
        ? buildCatalogShortDescription(product, summary, language, {
            includeFaceReason: !result?.face,
          })
        : '',
    [product, summary, language, result?.face],
  );
  // Шторка наброшена на выдачу и держит клики: Escape обязан из неё вести.
  const dialogRef = useDialogA11y<HTMLDivElement>(!!product, onClose);

  const display = (inci: string) =>
    language === 'ru' ? (getRuIngredientDisplayName(inci) ?? inci) : inci;

  // Подписи вместо внутренних id каталога (см. matchTokenLabel). Лимит — весь
  // список: здесь развёрнутая карточка, а не однострочная подпись в ленте.
  const matchedNames = result
    ? matchedTokenLabels(t, language, result.matched, display, result.matched.length)
    : [];
  const concernNames = result
    ? matchTokenLabels(t, language, result.matchedConcerns, result.matchedConcerns.length)
    : [];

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
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[120] flex max-h-[88dvh] justify-center">
            <motion.div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-label={product.n}
              tabIndex={-1}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="bg-surface pointer-events-auto w-full max-w-107 overflow-x-hidden overflow-y-auto rounded-t-3xl shadow-xl outline-none"
              data-testid="match-product-sheet"
            >
              <div className="border-border-light border-b px-5 pt-4 pb-4">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      data-testid="sheet-brand-link"
                      onClick={() => {
                        const slug = brandSlugForProduct(product);
                        onClose();
                        if (slug) navigate(`/brand/${slug}`);
                      }}
                      className="text-primary block max-w-full truncate font-sans text-[11px] font-semibold tracking-wide uppercase hover:underline"
                    >
                      {canonicalBrandOf(product)} →
                    </button>
                    <h3 className="heading-ui text-text-primary mt-0.5 text-[17px] leading-snug">
                      {product.n}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label={t('common.close')}
                    className="text-text-tertiary -mt-1 -mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  >
                    <X size={20} />
                  </button>
                </div>

                <ProductGallery
                  img={product.img}
                  imgs={product.imgs}
                  alt={product.n}
                  brand={product.b}
                />

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {result && result.totalSignals > 0 && result.percent > 0 && (
                    <span className="bg-primary-soft text-primary rounded-full px-2.5 py-0.5 font-sans text-[11px] font-semibold">
                      {t('match.goalStage.matchPercent', { percent: result.percent })}
                    </span>
                  )}
                  {product.q != null && (
                    <span className="bg-surface-secondary text-text-secondary rounded-full px-2.5 py-0.5 font-sans text-[11px] font-medium">
                      {t('match.detail.quality', { score: product.q })}
                    </span>
                  )}
                  {product.spf != null && (
                    <span className="rounded-full bg-orange-100 px-2.5 py-0.5 font-sans text-[11px] font-semibold text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
                      SPF {product.spf}
                    </span>
                  )}
                </div>
              </div>

              {result?.face && (
                <div className="px-5 pt-3">
                  <FaceEvidence result={result} language={language} t={t} detailed />
                </div>
              )}
              {result && matchedNames.length > 0 && (
                <div className="px-5 pt-4">
                  <p className="text-status-good font-sans text-[12px] font-medium">
                    {t('match.results.matchedActives', { names: matchedNames.join(' · ') })}
                  </p>
                  {concernNames.length > 0 && (
                    <p className="text-text-secondary mt-1 font-sans text-[12px]">
                      {t('match.results.forConcerns', { names: concernNames.join(' · ') })}
                    </p>
                  )}
                </div>
              )}

              {product.tr.filter((tr) => POSITIVE_TRAITS.includes(tr)).length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5 px-5">
                  {product.tr
                    .filter((tr) => POSITIVE_TRAITS.includes(tr))
                    .map((tr) => (
                      <span
                        key={tr}
                        className="bg-surface-secondary text-text-secondary rounded-full px-2 py-0.5 font-sans text-[11px]"
                      >
                        {t(`match.traits.${tr}`)}
                      </span>
                    ))}
                </div>
              )}

              {shortDescription && (
                <div className="px-5 pt-4" data-testid="match-sheet-description">
                  <h4 className="text-text-secondary mb-1 font-sans text-[12px] font-semibold tracking-wide uppercase">
                    {t('match.detail.aboutProduct')}
                  </h4>
                  <p className="text-text-secondary font-sans text-[13px] leading-relaxed">
                    {shortDescription}
                  </p>
                </div>
              )}

              <div className="pb-safe px-5 py-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h4 className="text-text-secondary font-sans text-[12px] font-semibold tracking-wide uppercase">
                    {t('match.results.ingredients')}
                  </h4>
                  <span
                    className="bg-surface-secondary text-text-secondary rounded-full px-2.5 py-0.5 font-sans text-[11px] font-medium"
                    data-testid="match-sheet-ingredient-count"
                  >
                    {t('match.detail.ingredientsRecognized', {
                      count: summary?.totalCount ?? product.ci.length,
                    })}
                  </span>
                </div>
                <p
                  className="text-text-tertiary mb-3 font-sans text-[11px] leading-snug"
                  data-testid="match-composition-note"
                >
                  {t(
                    product.face?.complete
                      ? 'match.quick.formulaNote'
                      : 'match.detail.compositionNote',
                  )}
                </p>

                {summary && summary.keyActives.length > 0 && (
                  <div className="mb-3" data-testid="match-sheet-key-actives">
                    <p className="text-text-secondary mb-1.5 font-sans text-[11px] font-semibold">
                      {t('match.detail.keyActivesLabel')}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {summary.keyActives.map((inci) => {
                        const isMatched = matched.has(inci);
                        return (
                          <button
                            key={inci}
                            type="button"
                            onClick={() => navigate(`/ingredient/${encodeURIComponent(inci)}`)}
                            className={clsx(
                              'rounded-full border px-2.5 py-1 font-sans text-[12px] transition-transform active:scale-95',
                              isMatched
                                ? 'border-primary bg-primary-soft text-primary font-semibold'
                                : 'border-border-light bg-surface-secondary text-text-primary font-medium',
                            )}
                            title={inci}
                          >
                            {display(inci)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {summary && summary.highlights.length > 0 && (
                  <div className="mb-3" data-testid="match-sheet-highlights">
                    <p className="text-text-secondary mb-1.5 font-sans text-[11px] font-semibold">
                      {t('match.detail.formulaHighlightsLabel')}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {summary.highlights.map((item) => (
                        <span
                          key={item.id}
                          className={clsx(
                            'rounded-full px-2.5 py-1 font-sans text-[11px] font-medium',
                            item.tone === 'good'
                              ? 'bg-status-good-light text-status-good'
                              : item.tone === 'warning'
                                ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                                : 'bg-primary-soft text-primary',
                          )}
                        >
                          {item.label}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {product.ci.length > 0 && (
                  <button
                    type="button"
                    aria-expanded={showAllIngredients}
                    onClick={() => setShowAllIngredients((prev) => !prev)}
                    data-testid="match-sheet-toggle-ingredients"
                    className="border-border-light bg-surface-secondary text-text-primary flex min-h-11 w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 font-sans text-[12px] font-semibold transition-transform active:scale-[0.99]"
                  >
                    <span>
                      {showAllIngredients
                        ? t('match.detail.hideAllIngredients')
                        : t('match.detail.showAllIngredients', { count: product.ci.length })}
                    </span>
                    {showAllIngredients ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                )}

                {showAllIngredients && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {product.ci.map((inci, index) => {
                      const isMatched = matched.has(inci);
                      return (
                        <button
                          key={`${index}:${inci}`}
                          type="button"
                          onClick={() => navigate(`/ingredient/${encodeURIComponent(inci)}`)}
                          className={clsx(
                            'rounded-full border px-2.5 py-1 font-sans text-[12px] transition-transform active:scale-95',
                            isMatched
                              ? 'border-primary bg-primary-soft text-primary font-semibold'
                              : 'border-border-light bg-surface-secondary text-text-secondary',
                          )}
                          data-testid={`match-inci-${inci}`}
                          title={inci}
                        >
                          {display(inci)}
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => navigate(`/result?src=match&id=${encodeURIComponent(product.i)}`)}
                  className="bg-primary-soft text-primary mt-4 flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl py-3 font-sans text-[13px] font-semibold active:scale-95"
                  data-testid="match-sheet-full-analysis"
                >
                  <FlaskConical size={15} aria-hidden />
                  {t('match.detail.fullAnalysis')}
                </button>

                <div className="mt-5 flex gap-3">
                  <button
                    onClick={onAddToBag}
                    disabled={inBag}
                    className={clsx(
                      'flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl font-sans text-[14px] font-semibold transition-transform active:scale-95',
                      inBag
                        ? 'bg-status-good-light text-status-good'
                        : 'bg-primary text-text-on-primary',
                    )}
                    data-testid="match-sheet-addbag"
                  >
                    <ShoppingBag size={16} />
                    {inBag ? t('match.detail.inBag') : t('match.detail.addToBag')}
                  </button>
                  {/* Копирование названия вместо ссылки на магазин: средство ищется
                      по строке «бренд + название» где угодно, а наша ссылка жива
                      ровно до следующей смены цены на чужой полке. */}
                  <button
                    onClick={onCopyProduct}
                    aria-label={t('match.search.copy.title')}
                    data-testid="match-sheet-copy"
                    className="bg-surface-secondary text-text-secondary flex h-12 w-14 items-center justify-center rounded-2xl font-sans text-[14px] font-semibold transition-transform active:scale-95"
                  >
                    <Copy size={18} />
                  </button>
                  <button
                    onClick={onToggleWishlist}
                    className={clsx(
                      'flex h-12 w-14 items-center justify-center rounded-2xl font-sans text-[14px] font-semibold transition-transform active:scale-95',
                      inWishlist
                        ? 'bg-status-error/10 text-status-error'
                        : 'bg-surface-secondary text-text-secondary',
                    )}
                    data-testid="match-sheet-wishlist"
                    aria-label={
                      inWishlist ? t('match.results.inWishlist') : t('match.results.addWishlist')
                    }
                  >
                    <Heart size={18} fill={inWishlist ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <div className="mt-3 flex justify-center">
                  <ReportIssueButton
                    targetType="catalog"
                    label={`${product.b} — ${product.n}`}
                    brand={product.b}
                    testId="match-report-issue"
                  />
                </div>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
