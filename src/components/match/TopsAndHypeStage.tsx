import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Flame,
  Info,
  ShieldCheck,
  ShoppingBag,
  Trophy,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useNavigate } from 'react-router';
import { useAppStore } from '../../store';
import { useShallow } from 'zustand/react/shallow';
import type { MatchProduct, MatchProfileContext } from '../../services/match/types';
import type { GoalResult } from '../../services/match/goalEngine';
import {
  buildFormulaTops,
  TOP_ACTIVES,
  TOP_CATEGORIES,
  TOP_PROPERTIES,
  type TopActiveFilter,
  type TopCategoryFilter,
  type TopPropertyFilter,
} from '../../services/match/formulaTops';
import {
  evaluateSpotlight,
  loadEditorialSpotlights,
  type EvaluatedSpotlight,
} from '../../services/editorialSpotlightService';
import { brandSlugForProduct, canonicalBrandOf } from '../../services/match/brandCatalog';
import { ProductImage } from './ProductImage';
import { ProductDetailSheet } from './ProductDetailSheet';

interface TopsAndHypeStageProps {
  products: MatchProduct[];
  matchProfile: MatchProfileContext;
  wishlistIds: Set<string>;
  bagIds: Set<string>;
  onToggleWishlist: (result: GoalResult) => void;
  onAddToBag: (result: GoalResult) => void;
  onCopyProduct: (product: MatchProduct) => void;
  onViewProduct: (product: MatchProduct) => void;
  language: 'ru' | 'en';
  t: (key: string, params?: Record<string, unknown>) => string;
  initialTab?: 'formula' | 'hype';
}

type TopsSubTab = 'formula' | 'hype';
const TOPS_BATCH_SIZE = 24;

export function TopsAndHypeStage({
  products,
  matchProfile,
  wishlistIds,
  bagIds,
  onToggleWishlist,
  onAddToBag,
  onCopyProduct,
  onViewProduct,
  language,
  t,
  initialTab = 'formula',
}: TopsAndHypeStageProps) {
  const navigate = useNavigate();
  const { profile, setCurrentAnalysis } = useAppStore(
    useShallow((s) => ({
      profile: s.profile,
      setCurrentAnalysis: s.setCurrentAnalysis,
    })),
  );

  const [subTab, setSubTab] = useState<TopsSubTab>(initialTab);
  const [category, setCategory] = useState<TopCategoryFilter>('all');
  const [properties, setProperties] = useState<TopPropertyFilter[]>([]);
  const [activeFilter, setActiveFilter] = useState<TopActiveFilter>('any');
  const [shownFormulaCount, setShownFormulaCount] = useState(TOPS_BATCH_SIZE);
  const [shownHypeCount, setShownHypeCount] = useState(TOPS_BATCH_SIZE);
  const [openResult, setOpenResult] = useState<GoalResult | null>(null);

  const [spotlights, setSpotlights] = useState<EvaluatedSpotlight[]>([]);
  const [spotlightsLoading, setSpotlightsLoading] = useState(false);

  const toggleProperty = (prop: TopPropertyFilter) => {
    setProperties((prev) =>
      prev.includes(prop) ? prev.filter((p) => p !== prop) : [...prev, prop],
    );
  };

  const formulaTops = useMemo(
    () =>
      buildFormulaTops(
        products,
        { category, properties, active: activeFilter, limit: 25 },
        matchProfile,
      ),
    [products, category, properties, activeFilter, matchProfile],
  );

  useEffect(() => {
    setShownFormulaCount(TOPS_BATCH_SIZE);
  }, [category, properties, activeFilter, products]);

  const visibleFormulaTops = useMemo(
    () => formulaTops.slice(0, shownFormulaCount),
    [formulaTops, shownFormulaCount],
  );
  const visibleSpotlights = useMemo(
    () => spotlights.slice(0, shownHypeCount),
    [spotlights, shownHypeCount],
  );

  useEffect(() => {
    if (subTab !== 'hype' || spotlights.length > 0) return;
    let alive = true;
    setSpotlightsLoading(true);
    loadEditorialSpotlights()
      .then((list) => Promise.all(list.map((item) => evaluateSpotlight(item, profile))))
      .then((evaluated) => {
        if (alive) setSpotlights(evaluated);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setSpotlightsLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [subTab, spotlights.length, profile]);

  const openSpotlightFullAnalysis = (item: EvaluatedSpotlight) => {
    setCurrentAnalysis(item.analysis);
    navigate('/result');
  };

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pt-3 pb-28"
      data-testid="match-tops-stage"
    >
      {/* Sub-tabs: 9.7 Formula Tops vs 9.8 Hype vs Formula */}
      <div
        role="tablist"
        aria-label={t('match.tops.tabLabel')}
        className="bg-surface-secondary grid grid-cols-2 gap-1 rounded-2xl p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'formula'}
          data-testid="match-tops-subtab-formula"
          onClick={() => setSubTab('formula')}
          className={clsx(
            'flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 py-2 font-sans text-[12px] font-semibold transition-colors',
            subTab === 'formula'
              ? 'bg-surface text-primary shadow-sm'
              : 'text-text-secondary hover:text-text-primary',
          )}
        >
          <Trophy size={14} aria-hidden />
          {t('match.tops.formulaTab')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'hype'}
          data-testid="match-tops-subtab-hype"
          onClick={() => setSubTab('hype')}
          className={clsx(
            'flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 py-2 font-sans text-[12px] font-semibold transition-colors',
            subTab === 'hype'
              ? 'bg-surface text-primary shadow-sm'
              : 'text-text-secondary hover:text-text-primary',
          )}
        >
          <Flame size={14} aria-hidden />
          {t('match.tops.hypeTab')}
        </button>
      </div>

      {subTab === 'formula' ? (
        <div className="mt-3 space-y-3" data-testid="match-tops-formula-panel">
          {/* Honesty banner */}
          <div
            className="bg-surface-secondary/70 border-border-light flex items-start gap-2 rounded-2xl border p-3"
            data-testid="match-tops-honesty-note"
          >
            <Info size={14} className="text-primary mt-0.5 shrink-0" aria-hidden />
            <p className="text-text-secondary font-sans text-[11px] leading-snug">
              {t('match.tops.honestyNote')}
            </p>
          </div>

          {/* Category filter pills */}
          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label={t('match.tops.categoryLabel')}
          >
            {TOP_CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  data-testid={`match-tops-cat-${cat}`}
                  onClick={() => setCategory(cat)}
                  className={clsx(
                    'min-h-8 rounded-full border px-3 py-1 font-sans text-[11px] font-semibold transition-colors',
                    active
                      ? 'border-primary bg-primary text-text-on-primary'
                      : 'border-border-light bg-surface text-text-secondary',
                  )}
                >
                  {t(`match.tops.categories.${cat}`)}
                </button>
              );
            })}
          </div>

          {/* Combinable property chips */}
          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label={t('match.tops.filtersLabel')}
          >
            {TOP_PROPERTIES.map((prop) => {
              const active = properties.includes(prop);
              return (
                <button
                  key={prop}
                  type="button"
                  aria-pressed={active}
                  data-testid={`match-tops-prop-${prop}`}
                  onClick={() => toggleProperty(prop)}
                  className={clsx(
                    'min-h-8 rounded-full border px-2.5 py-1 font-sans text-[11px] font-medium transition-colors',
                    active
                      ? 'border-primary bg-primary-soft text-primary font-semibold'
                      : 'border-border-light bg-surface-secondary text-text-secondary',
                  )}
                >
                  {t(`match.tops.properties.${prop}`)}
                </button>
              );
            })}
          </div>

          {/* Active spotlight pills */}
          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label={t('match.tops.activesLabel')}
          >
            {TOP_ACTIVES.map((act) => {
              const selected = activeFilter === act;
              return (
                <button
                  key={act}
                  type="button"
                  aria-pressed={selected}
                  data-testid={`match-tops-active-${act}`}
                  onClick={() => setActiveFilter(act)}
                  className={clsx(
                    'min-h-8 rounded-full border px-2.5 py-1 font-sans text-[11px] font-medium transition-colors',
                    selected
                      ? 'border-primary bg-primary-soft text-primary font-semibold'
                      : 'border-border-light bg-surface text-text-tertiary',
                  )}
                >
                  {t(`match.tops.actives.${act}`)}
                </button>
              );
            })}
          </div>

          {/* Leaderboard cards */}
          {formulaTops.length === 0 ? (
            <div className="bg-surface border-border-light rounded-2xl border p-6 text-center">
              <p className="text-text-primary font-serif text-[16px] font-bold">
                {t('match.tops.emptyTitle')}
              </p>
              <p className="text-text-secondary mt-1 font-sans text-[12px]">
                {t('match.tops.emptyText')}
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-start">
                {visibleFormulaTops.map((entry) => {
                  const { product } = entry;
                  const inBag = bagIds.has(product.i);
                  return (
                    <article
                      key={product.i}
                      data-testid={`match-top-card-${entry.rank}`}
                      onClick={() => {
                        setOpenResult(entry.result);
                        onViewProduct(product);
                      }}
                      className="bg-surface border-border-light hover:border-primary/40 cursor-pointer rounded-2xl border p-3 shadow-xs transition-colors [contain-intrinsic-size:auto_120px] [content-visibility:auto]"
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={clsx(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-serif text-[13px] font-bold',
                            entry.rank <= 3
                              ? 'bg-primary text-text-on-primary'
                              : 'bg-surface-secondary text-text-secondary',
                          )}
                        >
                          #{entry.rank}
                        </span>
                        <div className="border-border-light flex h-18 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border bg-white">
                          <ProductImage
                            src={product.img}
                            alt={product.n}
                            brand={product.b}
                            photoCount={product.imgs?.length}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const slug = brandSlugForProduct(product);
                              if (slug) navigate(`/brand/${slug}`);
                            }}
                            className="text-primary block max-w-full truncate font-sans text-[10px] font-semibold uppercase hover:underline"
                          >
                            {canonicalBrandOf(product)}
                          </button>
                          <h3 className="text-text-primary line-clamp-2 font-sans text-[13.5px] leading-snug font-semibold">
                            {product.n}
                          </h3>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span className="metric-value bg-status-good-light text-status-good rounded-full px-2 py-0.5 font-sans text-[10px] font-bold">
                              INCI {entry.hygieneQ}/100
                            </span>
                            {entry.verified && (
                              <span className="bg-primary-soft text-primary inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-sans text-[10px] font-semibold">
                                <CheckCircle2 size={10} aria-hidden />
                                {t('match.insight.completeness.verified')}
                              </span>
                            )}
                            {entry.matchedActive && (
                              <span className="bg-surface-secondary text-text-secondary rounded-full px-2 py-0.5 font-sans text-[10px]">
                                {entry.matchedActive}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="border-border-light mt-2.5 flex items-center justify-between gap-2 border-t pt-2">
                        <span className="text-text-tertiary flex items-center gap-1 font-sans text-[11px]">
                          <ShieldCheck size={12} className="text-primary" aria-hidden />
                          {entry.calmTraits.length >= 2
                            ? t('match.tops.calmFormula')
                            : t('match.tops.inciRanked')}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAddToBag(entry.result);
                          }}
                          className="bg-primary text-text-on-primary inline-flex min-h-8 items-center gap-1 rounded-xl px-3 py-1 font-sans text-[11px] font-semibold active:scale-95"
                        >
                          <ShoppingBag size={12} aria-hidden />
                          {inBag ? t('match.quick.owned') : t('match.results.addBag')}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
              {visibleFormulaTops.length < formulaTops.length && (
                <button
                  type="button"
                  data-testid="match-tops-show-more"
                  onClick={() => setShownFormulaCount((n) => n + TOPS_BATCH_SIZE)}
                  className="bg-surface border-border-main text-text-primary flex min-h-11 w-full items-center justify-center rounded-2xl border py-3 font-sans text-[13px] font-semibold active:scale-95"
                >
                  {t('match.search.showMore', {
                    count: formulaTops.length - visibleFormulaTops.length,
                  })}
                </button>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="mt-3 space-y-3" data-testid="match-tops-hype-panel">
          {/* Honesty banner for Hype vs Formula */}
          <div className="bg-surface-secondary/70 border-border-light flex items-start gap-2 rounded-2xl border p-3">
            <Flame size={14} className="text-primary mt-0.5 shrink-0" aria-hidden />
            <p className="text-text-secondary font-sans text-[11px] leading-snug">
              {t('match.tops.hypeHonestyNote')}
            </p>
          </div>

          {spotlightsLoading ? (
            <p className="text-text-tertiary py-8 text-center font-sans text-[13px]">
              {t('common.loading')}
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-start">
                {visibleSpotlights.map((item) => {
                  const { spotlight } = item;
                  const verdictStyle =
                    item.verdictTier === 'justified'
                      ? 'bg-status-good-light text-status-good'
                      : item.verdictTier === 'nuanced'
                        ? 'bg-status-warning-light text-status-warning'
                        : 'bg-status-danger-light text-status-danger';

                  return (
                    <article
                      key={spotlight.id}
                      data-testid={`hype-card-${spotlight.slug}`}
                      className="bg-surface border-border-light flex flex-col rounded-2xl border p-4 shadow-xs [contain-intrinsic-size:auto_120px] [content-visibility:auto]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="bg-surface-secondary text-text-secondary rounded-full px-2 py-0.5 font-sans text-[10px] font-semibold uppercase">
                              {t(`match.tops.trendTags.${spotlight.trendTag}`)}
                            </span>
                            <span
                              className={clsx(
                                'rounded-full px-2 py-0.5 font-sans text-[10px] font-bold',
                                verdictStyle,
                              )}
                              data-testid={`hype-verdict-${spotlight.slug}`}
                            >
                              {t(`match.tops.hypeVerdict.${item.verdictTier}`)}
                            </span>
                          </div>
                          <p className="text-text-tertiary mt-2 font-sans text-[10px] font-semibold uppercase">
                            {spotlight.brand}
                          </p>
                          <h3 className="text-text-primary font-sans text-[14px] leading-snug font-bold">
                            {spotlight.productName}
                          </h3>
                        </div>
                        <div
                          className={clsx(
                            'flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl font-serif font-bold',
                            verdictStyle,
                          )}
                          data-testid={`hype-score-${spotlight.slug}`}
                        >
                          <span className="text-[16px] leading-none">{item.score}</span>
                          <span className="text-[9px] font-normal opacity-80">/10</span>
                        </div>
                      </div>

                      <p className="text-text-tertiary mt-2 font-sans text-[11px]">
                        <span className="font-semibold">{t('match.tops.hypeWhyTrending')}: </span>
                        {language === 'en' ? spotlight.hypeContextEn : spotlight.hypeContextRu}
                      </p>
                      <p className="text-text-secondary mt-1.5 font-sans text-[12px] leading-relaxed">
                        {language === 'en' ? spotlight.editorNoteEn : spotlight.editorNoteRu}
                      </p>

                      <button
                        type="button"
                        data-testid={`hype-open-analysis-${spotlight.slug}`}
                        onClick={() => openSpotlightFullAnalysis(item)}
                        className="bg-primary-soft text-primary mt-3 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 font-sans text-[12px] font-semibold active:scale-95"
                      >
                        {t('match.tops.hypeOpenAnalysis')}
                        <ArrowRight size={14} aria-hidden />
                      </button>
                    </article>
                  );
                })}
              </div>
              {visibleSpotlights.length < spotlights.length && (
                <button
                  type="button"
                  data-testid="match-hype-show-more"
                  onClick={() => setShownHypeCount((n) => n + TOPS_BATCH_SIZE)}
                  className="bg-surface border-border-main text-text-primary flex min-h-11 w-full items-center justify-center rounded-2xl border py-3 font-sans text-[13px] font-semibold active:scale-95"
                >
                  {t('match.search.showMore', {
                    count: spotlights.length - visibleSpotlights.length,
                  })}
                </button>
              )}
            </>
          )}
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
