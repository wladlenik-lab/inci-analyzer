/**
 * ProductCard — карточка средства целиком: две оценки, причины для этого человека,
 * замены, ингредиенты. Одна и та же в списках (поверх выдачи, ProductDetailSheet)
 * и по ссылке `/product/:id` (ProductScreen).
 */
import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Heart,
  ShoppingBag,
} from 'lucide-react';
import { clsx } from 'clsx';
import type { GoalResult } from '../../services/match/goalEngine';
import type { MatchProduct } from '../../services/match/types';
import type { UserProfile } from '../../types';
import { useAppStore } from '../../store';
import { useFitAlternatives, useProductFit } from '../../hooks/useProductFit';
import { fitIngredientName, ingredientMarks } from '../../services/scoring/personalFit';
import { functionLabel } from '../../services/ingredientLabels';
import { getRuIngredientDisplayName } from '../../services/ruIngredientNames';
import { isHairProductType } from '../../services/hair/curlAnalysisService';
import { matchProductType } from '../../services/match/routineBuilder';
import { brandSlugForProduct, canonicalBrandOf } from '../../services/match/brandCatalog';
import { getCategoryTypeLabel } from '../../utils/translationUtils';
import { AssessmentTiles } from '../fit/AssessmentTiles';
import { FitReasonsCard } from '../fit/FitReasonsCard';
import { FitDetailsDialog } from '../fit/FitDetailsDialog';
import { FitQuestionsDialog } from '../fit/FitQuestionsDialog';
import { FIT_LOOK } from '../fit/fitStyle';
import { ProductGallery } from './ProductGallery';
import { ProductImage } from './ProductImage';
import { FaceEvidence } from './FaceEvidence';
import { matchedTokenLabels, matchTokenLabels } from './matchTokenLabel';
import { buildCatalogFormulaSummary, buildCatalogShortDescription } from './catalogFormulaSummary';
import { ReportIssueButton } from '../common/ReportIssueButton';
import { formulaView } from '../../services/scoring/formulaView';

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

const productPath = (product: MatchProduct): string => `/product/${encodeURIComponent(product.i)}`;

export interface ProductCardProps {
  result: GoalResult;
  inWishlist: boolean;
  inBag: boolean;
  language: 'ru' | 'en';
  onToggleWishlist: () => void;
  onAddToBag: () => void;
  /** «Скопировать название» — вместо убранных ссылок на покупку. */
  onCopyProduct: () => void;
  onBack: () => void;
  /** Уход на другой экран. Возврат оттуда обязан привести в эту же карточку. */
  onOpen: (path: string) => void;
  t: (key: string, params?: Record<string, unknown>) => string;
}

export function ProductCard({
  result,
  inWishlist,
  inBag,
  language,
  onToggleWishlist,
  onAddToBag,
  onCopyProduct,
  onBack,
  onOpen,
  t,
}: ProductCardProps) {
  const { product } = result;
  const { profile, updateProfile } = useAppStore();
  const [dialog, setDialog] = useState<'fit' | 'questions' | null>(null);
  const [showAll, setShowAll] = useState(false);

  const { catalog, fit, failed, retry } = useProductFit(product.i, profile);
  const alternatives = useFitAlternatives(catalog, fit, profile);
  const marks = useMemo(() => (fit ? ingredientMarks(fit) : null), [fit]);

  const type = matchProductType(product);
  const matched = useMemo(() => new Set(result.matched), [result.matched]);
  const summary = useMemo(
    () => buildCatalogFormulaSummary(product, matched, language),
    [product, matched, language],
  );
  const shortDescription = useMemo(
    () =>
      buildCatalogShortDescription(product, summary, language, { includeFaceReason: !result.face }),
    [product, summary, language, result.face],
  );

  const display = (inci: string) =>
    language === 'ru' ? (getRuIngredientDisplayName(inci) ?? inci) : inci;
  const matchedNames = matchedTokenLabels(
    t,
    language,
    result.matched,
    display,
    result.matched.length,
  );
  const concernNames = matchTokenLabels(
    t,
    language,
    result.matchedConcerns,
    result.matchedConcerns.length,
  );

  const functionsOf = useMemo(
    () =>
      new Map(
        catalog?.analysis.ingredients.map((item) => [item.name.toLowerCase(), item.functions]),
      ),
    [catalog],
  );
  /** Главное в составе: активы и всё, что мешает именно этому человеку. */
  const flagged = marks ? product.ci.filter((name) => marks.has(name)) : [];
  const keyRows = [...new Set([...summary.keyActives, ...flagged])];

  const openFit = () =>
    setDialog(fit?.unknownBecause === 'profile' ? 'questions' : fit ? 'fit' : null);
  const editProfile = () => onOpen('/profile');
  const saveAnswers = (patch: Partial<UserProfile>) => {
    updateProfile({ ...patch, personalized: true });
    setDialog(null);
  };
  const traits = product.tr.filter((trait) => POSITIVE_TRAITS.includes(trait));
  const needsSwap = fit?.status === 'avoid' || fit?.status === 'caution';

  return (
    <div className="bg-background flex h-full min-h-0 w-full flex-col font-sans">
      <header className="pt-safe-2 flex shrink-0 items-center px-2 pb-1">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('common.back')}
          data-testid="product-back"
          className="text-text-primary flex h-11 w-11 items-center justify-center"
        >
          <ChevronLeft size={22} aria-hidden />
        </button>
        <div className="flex-1" />
        <button
          type="button"
          onClick={onCopyProduct}
          aria-label={t('match.search.copy.title')}
          data-testid="match-sheet-copy"
          className="text-text-primary flex h-11 w-11 items-center justify-center"
        >
          <Copy size={20} aria-hidden />
        </button>
        <button
          type="button"
          onClick={onToggleWishlist}
          data-testid="match-sheet-wishlist"
          aria-pressed={inWishlist}
          aria-label={inWishlist ? t('match.results.inWishlist') : t('match.results.addWishlist')}
          className={clsx(
            'flex h-11 w-11 items-center justify-center',
            inWishlist ? 'text-status-danger' : 'text-text-primary',
          )}
        >
          <Heart size={22} fill={inWishlist ? 'currentColor' : 'none'} aria-hidden />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto pb-5" data-testid="product-card-scroll">
        <div className="px-4">
          <ProductGallery
            img={product.img}
            imgs={product.imgs}
            alt={product.n}
            brand={product.b}
            category={product.c[0]}
            thumbnails={false}
          />
        </div>

        <div className="px-5 pt-4">
          <button
            type="button"
            data-testid="sheet-brand-link"
            onClick={() => {
              const slug = brandSlugForProduct(product);
              if (slug) onOpen(`/brand/${slug}`);
            }}
            className="text-primary -my-2 max-w-full truncate py-2 text-[15px] font-semibold"
          >
            {canonicalBrandOf(product)}
          </button>
          <h1 className="text-text-primary mt-1 text-[23px] leading-[29px] font-bold tracking-tight [overflow-wrap:anywhere]">
            {product.n}
          </h1>
          <p className="text-text-secondary mt-1 text-[15px] leading-snug">
            {getCategoryTypeLabel(t, type)}
            {product.spf != null && ` · SPF ${product.spf}`}
            {result.totalSignals > 0 &&
              result.percent > 0 &&
              ` · ${t('match.goalStage.matchPercent', { percent: result.percent })}`}
          </p>
        </div>

        <div className="space-y-4 px-4 pt-4">
          <AssessmentTiles
            analysis={formulaView(catalog?.analysis ?? null)}
            fit={fit}
            failed={failed}
            language={language}
            onRetry={retry}
            onOpenComposition={() =>
              onOpen(`/result?src=match&id=${encodeURIComponent(product.i)}`)
            }
            onOpenFit={openFit}
            t={t}
          />

          {fit?.unknownBecause === 'profile' && (
            <section
              className="border-border-main bg-surface rounded-2xl border p-4"
              data-testid="fit-ask"
            >
              <h3 className="text-text-primary text-[17px] font-bold">{t('fit.askTitle')}</h3>
              <p className="text-text-secondary mt-1.5 mb-3.5 text-[15px] leading-relaxed">
                {t(isHairProductType(type) ? 'fit.askTextHair' : 'fit.askTextSkin')}
              </p>
              <button
                type="button"
                onClick={() => setDialog('questions')}
                className="bg-primary text-text-on-primary h-12 w-full rounded-xl text-[15px] font-semibold"
              >
                {t('fit.askButton')}
              </button>
            </section>
          )}
          {fit && (
            <FitReasonsCard
              fit={fit}
              onOpenAll={() => setDialog('fit')}
              onEditProfile={editProfile}
              t={t}
            />
          )}
        </div>

        {(result.face || matchedNames.length > 0) && (
          <div className="px-5 pt-4">
            {result.face && <FaceEvidence result={result} language={language} t={t} detailed />}
            {matchedNames.length > 0 && (
              <p className="text-status-good mt-1 text-[13px] font-medium">
                {t('match.results.matchedActives', { names: matchedNames.join(' · ') })}
              </p>
            )}
            {concernNames.length > 0 && (
              <p className="text-text-secondary mt-1 text-[13px]">
                {t('match.results.forConcerns', { names: concernNames.join(' · ') })}
              </p>
            )}
          </div>
        )}

        {alternatives.length > 0 && (
          <section className="pt-6" data-testid="fit-alternatives">
            <h3 className="text-text-primary px-5 pb-3 text-[17px] font-bold">
              {t(needsSwap ? 'fit.swapTitle' : 'fit.similarTitle')}
            </h3>
            <div className="scrollbar-hide flex gap-2.5 overflow-x-auto px-4">
              {alternatives.map((item) => (
                <button
                  key={item.product.i}
                  type="button"
                  onClick={() => onOpen(productPath(item.product))}
                  className="border-border-main bg-surface w-37 shrink-0 rounded-2xl border p-2.5 text-left"
                >
                  <span className="block h-29 overflow-hidden rounded-xl bg-white">
                    <ProductImage
                      src={item.product.img}
                      alt=""
                      name={item.product.n}
                      brand={item.product.b}
                      category={item.product.c[0]}
                    />
                  </span>
                  <span className="text-primary mt-2.5 block truncate text-[13px] font-semibold">
                    {canonicalBrandOf(item.product)}
                  </span>
                  <span className="text-text-primary line-clamp-2 min-h-10 text-[14px] leading-5 font-semibold">
                    {item.product.n}
                  </span>
                  {item.fit.status !== 'unknown' && (
                    <span
                      className={clsx(
                        'mt-1.5 block text-[13px] leading-snug font-semibold',
                        FIT_LOOK[item.fit.status].text,
                      )}
                    >
                      {t(item.fit.status === 'good' ? 'fit.reason.good' : 'fit.checkLabel')}
                    </span>
                  )}
                  <span className="text-text-secondary mt-0.5 block text-[13px]">
                    {t('fit.compositionScore', { score: item.score })}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {shortDescription && (
          <div className="px-5 pt-5" data-testid="match-sheet-description">
            <h3 className="text-text-primary text-[17px] font-bold">
              {t('match.detail.aboutProduct')}
            </h3>
            <p className="text-text-secondary mt-1 text-[14px] leading-relaxed">
              {shortDescription}
            </p>
          </div>
        )}

        <div className="px-4 pt-5">
          <section className="border-border-main bg-surface rounded-2xl border px-4 pt-4 pb-1.5">
            <h3 className="text-text-primary text-[17px] font-bold">{t('fit.mainInFormula')}</h3>
            <p
              className="text-text-tertiary mt-0.5 text-[13px]"
              data-testid="match-sheet-ingredient-count"
            >
              {t('match.detail.ingredientsRecognized', { count: summary.totalCount })}
            </p>
            {summary.highlights.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5" data-testid="match-sheet-highlights">
                {summary.highlights.map((item) => (
                  <span
                    key={item.id}
                    className={clsx(
                      'rounded-full px-2.5 py-1 text-[12px] font-medium',
                      item.tone === 'good'
                        ? 'bg-status-good-light text-status-good'
                        : item.tone === 'warning'
                          ? 'bg-status-warning-light text-status-warning'
                          : 'bg-primary-soft text-primary',
                    )}
                  >
                    {item.label}
                  </span>
                ))}
              </div>
            )}
            <div
              className="divide-border-light mt-1.5 divide-y"
              data-testid="match-sheet-key-actives"
            >
              {keyRows.map((inci) => {
                const mark = marks?.get(inci);
                const functions = (functionsOf.get(inci) ?? [])
                  .slice(0, 2)
                  .map((key) => functionLabel(language, key))
                  .join(', ');
                const name = fitIngredientName(inci, language);
                return (
                  <button
                    key={inci}
                    type="button"
                    onClick={() => onOpen(`/ingredient/${encodeURIComponent(inci)}`)}
                    className="flex w-full items-center gap-2.5 py-3 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span
                          className={clsx(
                            'text-[15px] leading-snug font-semibold',
                            matched.has(inci) ? 'text-primary' : 'text-text-primary',
                          )}
                        >
                          {name}
                        </span>
                        {mark && (
                          <span
                            className={clsx(
                              'rounded-lg px-2 py-0.5 text-[12px] font-semibold',
                              mark === 'allergen'
                                ? 'bg-status-danger-light text-status-danger'
                                : 'bg-status-warning-light text-status-warning',
                            )}
                          >
                            {t(`fit.mark.${mark}`)}
                          </span>
                        )}
                      </span>
                      {name.toLowerCase() !== inci && (
                        <span className="text-text-tertiary block text-[13px] leading-snug first-letter:uppercase">
                          {inci}
                        </span>
                      )}
                      {functions && (
                        <span className="text-text-secondary mt-0.5 block text-[14px] leading-snug first-letter:uppercase">
                          {functions}
                        </span>
                      )}
                    </span>
                    <ChevronRight size={18} className="text-text-tertiary shrink-0" aria-hidden />
                  </button>
                );
              })}
            </div>
            {product.ci.length > 0 && (
              <button
                type="button"
                aria-expanded={showAll}
                onClick={() => setShowAll((open) => !open)}
                data-testid="match-sheet-toggle-ingredients"
                className="border-border-light text-primary flex min-h-12 w-full items-center justify-between border-t text-[15px] font-semibold"
              >
                <span>
                  {showAll
                    ? t('match.detail.hideAllIngredients')
                    : t('match.detail.showAllIngredients', { count: product.ci.length })}
                </span>
                {showAll ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>
            )}
            {showAll && (
              <ol className="flex flex-wrap gap-1.5 pt-1 pb-3">
                {product.ci.map((inci, index) => {
                  const mark = marks?.get(inci);
                  return (
                    <li key={`${index}:${inci}`}>
                      <button
                        type="button"
                        onClick={() => onOpen(`/ingredient/${encodeURIComponent(inci)}`)}
                        data-testid={`match-inci-${inci}`}
                        title={inci}
                        className={clsx(
                          'min-h-9 rounded-full border px-3 text-[13px]',
                          mark === 'allergen'
                            ? 'border-status-danger-border bg-status-danger-light text-status-danger font-semibold'
                            : mark
                              ? 'border-status-warning-border bg-status-warning-light text-status-warning font-semibold'
                              : matched.has(inci)
                                ? 'border-primary bg-primary-soft text-primary font-semibold'
                                : 'border-border-light bg-surface-secondary text-text-secondary',
                        )}
                      >
                        {display(inci)}
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>

        <div className="px-5 pt-5">
          {traits.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {traits.map((trait) => (
                <span
                  key={trait}
                  className="bg-badge-neutral-bg text-badge-neutral-text rounded-full px-2.5 py-1 text-[12px]"
                >
                  {t(`match.traits.${trait}`)}
                </span>
              ))}
            </div>
          )}
          <p
            className="text-text-tertiary mt-4 text-[13px] leading-relaxed"
            data-testid="match-composition-note"
          >
            {t(product.face?.complete ? 'match.quick.formulaNote' : 'match.detail.compositionNote')}
          </p>
          <div className="mt-1 flex">
            <ReportIssueButton
              targetType="catalog"
              label={`${product.b} — ${product.n}`}
              brand={product.b}
              testId="match-report-issue"
            />
          </div>
        </div>
      </div>

      <footer className="border-border-main bg-surface pb-safe shrink-0 border-t">
        <div className="px-4 py-3">
          <button
            type="button"
            onClick={onAddToBag}
            disabled={inBag}
            data-testid="match-sheet-addbag"
            className={clsx(
              'flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-semibold transition-transform active:scale-[0.98]',
              inBag ? 'bg-status-good-light text-status-good' : 'bg-primary text-text-on-primary',
            )}
          >
            <ShoppingBag size={18} aria-hidden />
            {inBag ? t('match.detail.inBag') : t('match.detail.addToBag')}
          </button>
        </div>
      </footer>

      {dialog === 'fit' && fit && catalog && (
        <FitDetailsDialog
          fit={fit}
          analysis={formulaView(catalog.analysis)}
          productName={`${canonicalBrandOf(product)} · ${product.n}`}
          onClose={() => setDialog(null)}
          onEditProfile={editProfile}
          t={t}
        />
      )}
      {dialog === 'questions' && (
        <FitQuestionsDialog
          hair={isHairProductType(type)}
          profile={profile}
          onSave={saveAnswers}
          onClose={() => setDialog(null)}
          t={t}
        />
      )}
    </div>
  );
}
