import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronRight,
  Droplets,
  Flame,
  FlaskConical,
  Heart,
  History,
  Lightbulb,
  Loader2,
  Search,
  Sprout,
  Wheat,
  X,
} from 'lucide-react';
import { useAppStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { concernsToGoals } from '../store/appStore';
import { ENABLED_CATEGORY_DOMAINS, type CategoryDomainConfig } from '../constants/categoryRegistry';
import { productTypeById } from '../constants/categories';
import { useTranslation } from '../i18n';
import { buildDailyTips, getDaySeed } from '../utils/tipsRotation';
import { useNavigate } from 'react-router';
import { loadProductDb, type MatchDb } from '../services/match/productDb';
import type { BrandSuggestion } from '../services/match/brandCatalog';
import type { AutocompleteSuggestion } from '../services/match/catalogAutocomplete';
import { getCategoryTypeLabel } from '../utils/translationUtils';
import { ruCountForm } from '../utils/ruCount';
import { SEED_EDITORIAL_SPOTLIGHTS } from '../data/editorialSpotlights';
import { brandInitials } from '../components/match/brandInitials';
import { MetricPill, SectionHeader, SemanticBadge, SurfaceCard } from '../components/common';
import type { MatchProduct } from '../services/match/types';

type HomeSearchHelpers = {
  suggestBrands: typeof import('../services/match/brandCatalog').suggestBrands;
  canonicalBrandOf: typeof import('../services/match/brandCatalog').canonicalBrandOf;
  brandSlugForProduct: typeof import('../services/match/brandCatalog').brandSlugForProduct;
  suggestCatalogProducts: typeof import('../services/match/catalogAutocomplete').suggestCatalogProducts;
};

const DOMAIN_ICONS: Record<CategoryDomainConfig['icon'], typeof Sprout> = {
  Sprout,
  Wheat,
  Heart,
  Sparkles: Droplets,
};

const DEMO_INCI =
  'Aqua, Glycerin, Niacinamide, Panthenol, Sodium Hyaluronate, Ceramide NP, Centella Asiatica Extract, Allantoin, Tocopherol';

function scoreBadgeTone(score: number): 'good' | 'warning' | 'danger' {
  if (score >= 7.5) return 'good';
  if (score >= 5) return 'warning';
  return 'danger';
}

export function HomeScreen() {
  const { selectCategory, selectSubcategory, setCurrentAnalysis, profile, historyMeta, addToast } =
    useAppStore(
      useShallow((s) => ({
        selectCategory: s.selectCategory,
        selectSubcategory: s.selectSubcategory,
        setCurrentAnalysis: s.setCurrentAnalysis,
        profile: s.profile,
        historyMeta: s.historyMeta ?? [],
        addToast: s.addToast,
      })),
    );
  const { t } = useTranslation(profile.language);
  const lang = profile.language === 'en' ? 'en' : 'ru';
  const navigate = useNavigate();
  const [activeTipIndex, setActiveTipIndex] = useState(0);

  // Spotify-style live brand + product search right on HomeScreen (lazy-loaded on focus)
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [catalogDb, setCatalogDb] = useState<MatchDb | null>(null);
  const [searchHelpers, setSearchHelpers] = useState<HomeSearchHelpers | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  const ensureCatalogLoaded = () => {
    if ((catalogDb && searchHelpers) || catalogLoading) return;
    setCatalogLoading(true);
    Promise.all([
      loadProductDb(),
      import('../services/match/brandCatalog'),
      import('../services/match/catalogAutocomplete'),
    ])
      .then(([loaded, brandMod, autoMod]) => {
        setCatalogDb(loaded);
        setSearchHelpers({
          suggestBrands: brandMod.suggestBrands,
          canonicalBrandOf: brandMod.canonicalBrandOf,
          brandSlugForProduct: brandMod.brandSlugForProduct,
          suggestCatalogProducts: autoMod.suggestCatalogProducts,
        });
      })
      .catch(() => {})
      .finally(() => setCatalogLoading(false));
  };

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(event.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setDebouncedSearchQuery('');
      return;
    }
    const timer = setTimeout(() => setDebouncedSearchQuery(searchQuery), 150);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const brandHits: BrandSuggestion[] = useMemo(() => {
    if (!catalogDb || !searchHelpers || debouncedSearchQuery.trim().length < 2) return [];
    return searchHelpers.suggestBrands(catalogDb.products, debouncedSearchQuery, 3);
  }, [catalogDb, searchHelpers, debouncedSearchQuery]);

  const productHits: AutocompleteSuggestion[] = useMemo(() => {
    if (!catalogDb || !searchHelpers || debouncedSearchQuery.trim().length < 2) return [];
    return searchHelpers.suggestCatalogProducts(catalogDb.products, debouncedSearchQuery, 5);
  }, [catalogDb, searchHelpers, debouncedSearchQuery]);

  const handleOpenProduct = async (product: MatchProduct) => {
    setSearchOpen(false);
    const rawInci = (product.face?.rawInci?.length ? product.face.rawInci : product.ci).join(', ');
    if (!rawInci) return;
    try {
      const [{ matchProductType }, { analyzeProductLocally }] = await Promise.all([
        import('../services/match/routineBuilder'),
        import('../services/localAnalysisService'),
      ]);
      const mappedType = matchProductType(product);
      const brandName = searchHelpers ? searchHelpers.canonicalBrandOf(product) : product.b;
      const displayName = product.n.toLowerCase().includes(brandName.toLowerCase())
        ? product.n
        : `${brandName} — ${product.n}`;
      const result = await analyzeProductLocally(
        rawInci,
        mappedType,
        getCategoryTypeLabel(t, mappedType),
        profile,
        displayName,
      );
      const brandSlug = searchHelpers ? searchHelpers.brandSlugForProduct(product) : '';
      setCurrentAnalysis(result);
      navigate('/result', {
        state: brandSlug ? { brand: { name: brandName, slug: brandSlug } } : undefined,
      });
    } catch {
      addToast(String(t('common.error')), 'error');
    }
  };

  const openUniversalInput = () => {
    selectSubcategory({
      id: 'universal',
      title: String(t('home.universalAnalysis')),
      description: '',
      icon: '',
      type: 'face' as const,
    });
    navigate('/input');
  };

  const handleTryDemo = async () => {
    if (demoLoading) return;
    setDemoLoading(true);
    try {
      const { analyzeProductLocally } = await import('../services/localAnalysisService');
      const serumSub = productTypeById('serum');
      const result = await analyzeProductLocally(
        DEMO_INCI,
        'serum',
        serumSub ? getCategoryTypeLabel(t, serumSub.id) : String(t('categories.serum.title')),
        profile,
        'Demo Barrier Niacinamide Serum',
      );
      setCurrentAnalysis(result);
      navigate('/result');
    } catch {
      addToast(String(t('common.error')), 'error');
    } finally {
      setDemoLoading(false);
    }
  };

  const recentItems = useMemo(
    () => (Array.isArray(historyMeta) ? historyMeta.slice(0, 3) : []),
    [historyMeta],
  );
  const hypePreview = useMemo(() => SEED_EDITORIAL_SPOTLIGHTS.slice(0, 2), []);

  const visibleTips = useMemo(() => {
    const allTips = t('tips') as unknown as string[];
    if (!Array.isArray(allTips) || allTips.length === 0) return [];

    // Контекстные пулы включаются только при осознанно заполненном профиле.
    const contextPools: string[][] = [];
    if (profile.personalized) {
      for (const goal of concernsToGoals(profile.concerns)) {
        const pool = t(`tipsContext.byGoal.${goal}`);
        if (Array.isArray(pool) && pool.length > 0) contextPools.push(pool as string[]);
      }
      if (profile.skinType) {
        const pool = t(`tipsContext.bySkinType.${profile.skinType}`);
        if (Array.isArray(pool) && pool.length > 0) contextPools.push(pool as string[]);
      }
    }

    return buildDailyTips(allTips, contextPools, getDaySeed());
  }, [t, profile.concerns, profile.skinType, profile.personalized]);

  const showDropdown =
    searchOpen &&
    debouncedSearchQuery.trim().length >= 2 &&
    (brandHits.length > 0 || productHits.length > 0);

  return (
    <div className="momentum-scroll scroll-stable bg-background min-h-0 flex-1 overflow-y-auto pb-28 lg:pb-10">
      <div className="mx-auto w-full max-w-4xl">
        {/* Clean compact header */}
        <div className="pt-safe flex items-center justify-between px-5 pt-6">
          <div>
            <h1 className="heading-editorial text-text-primary text-[26px] leading-tight">
              INCI Analyzer
            </h1>
            <p className="text-text-secondary mt-0.5 font-sans text-[14px]">{t('home.welcome')}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/history')}
              className="bg-surface border-border-light text-text-secondary hover:text-text-primary flex h-10 w-10 items-center justify-center rounded-xl border transition-colors lg:hidden"
              aria-label={String(t('tabs.history'))}
            >
              <History size={19} />
            </button>
            <button
              type="button"
              onClick={() => navigate('/search')}
              className="bg-surface border-border-light text-text-secondary hover:text-text-primary flex h-10 w-10 items-center justify-center rounded-xl border transition-colors"
              aria-label={(t('common.search') as string) || 'Поиск'}
            >
              <Search size={19} />
            </button>
          </div>
        </div>

        {/* Hero Action Card: Spotify-style Brand/Product Search + 1-tap Universal Analysis */}
        <div className="mt-5 px-5">
          <SurfaceCard className="p-4 sm:p-5">
            <div ref={searchWrapRef} className="relative">
              <Search
                size={17}
                className="text-text-tertiary pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
                aria-hidden
              />
              <input
                type="text"
                data-testid="home-universal-search"
                value={searchQuery}
                onFocus={() => {
                  ensureCatalogLoaded();
                  if (searchQuery.trim().length >= 2) setSearchOpen(true);
                }}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  if (val.trim().length >= 2) {
                    ensureCatalogLoaded();
                    setSearchOpen(true);
                  } else {
                    setSearchOpen(false);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setSearchOpen(false);
                }}
                placeholder={String(t('home.searchPlaceholder'))}
                aria-label={String(t('home.searchPlaceholder'))}
                className="bg-surface-subtle border-border-light text-text-primary placeholder:text-text-tertiary focus:border-primary focus:bg-surface w-full rounded-xl border py-3 pr-9 pl-10 font-sans text-[14px] transition-colors outline-none placeholder:text-[12.5px] sm:placeholder:text-[14px]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchOpen(false);
                  }}
                  aria-label={String(t('common.close'))}
                  className="text-text-tertiary absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg"
                >
                  <X size={15} />
                </button>
              )}

              {/* Live Spotify-style dropdown: Brands + Products */}
              {showDropdown && (
                <div
                  data-testid="home-search-dropdown"
                  className="bg-surface border-border-main absolute right-0 left-0 z-40 mt-2 max-h-96 overflow-y-auto rounded-2xl border shadow-xl"
                >
                  {brandHits.length > 0 && (
                    <div className="border-border-light border-b p-2">
                      <div className="text-text-tertiary px-2.5 py-1 font-sans text-[10px] font-semibold tracking-[0.07em] uppercase">
                        {t('home.brandsGroup')}
                      </div>
                      {brandHits.map(({ brand }) => (
                        <button
                          key={brand.slug}
                          type="button"
                          data-testid={`home-brand-hit-${brand.slug}`}
                          onClick={() => {
                            setSearchOpen(false);
                            navigate(`/brand/${brand.slug}`);
                          }}
                          className="hover:bg-surface-subtle flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors"
                        >
                          <span className="bg-primary-soft text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-sans text-[12px] font-bold">
                            {brandInitials(brand.name)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-text-primary truncate font-sans text-[14px] font-semibold">
                              {brand.name}
                            </div>
                            <div className="text-text-tertiary font-sans text-[11px]">
                              {(() => {
                                const forms = t('brand.productsCountForms') as unknown as
                                  | [string, string, string]
                                  | string;
                                const unit =
                                  Array.isArray(forms) && forms.length === 3
                                    ? lang === 'en'
                                      ? Math.abs(Math.trunc(brand.productCount)) === 1
                                        ? forms[0]
                                        : forms[2]
                                      : ruCountForm(brand.productCount, forms)
                                    : '';
                                return t('brand.productsCount', {
                                  count: brand.productCount,
                                  unit,
                                });
                              })()}
                            </div>
                          </div>
                          <ChevronRight size={16} className="text-text-tertiary shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}

                  {productHits.length > 0 && (
                    <div className="p-2">
                      <div className="text-text-tertiary px-2.5 py-1 font-sans text-[10px] font-semibold tracking-[0.07em] uppercase">
                        {t('home.productsGroup')}
                      </div>
                      {productHits.map(({ product }) => {
                        const bName = searchHelpers
                          ? searchHelpers.canonicalBrandOf(product)
                          : product.b;
                        const bSlug = searchHelpers
                          ? searchHelpers.brandSlugForProduct(product)
                          : '';
                        return (
                          <div
                            key={product.i}
                            className="hover:bg-surface-subtle flex items-center gap-2 rounded-xl px-2.5 py-2 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => void handleOpenProduct(product)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="text-text-primary truncate font-sans text-[13px] font-medium">
                                {product.n}
                              </div>
                            </button>
                            {bSlug && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSearchOpen(false);
                                  navigate(`/brand/${bSlug}`);
                                }}
                                className="text-primary shrink-0 font-sans text-[11px] font-semibold hover:underline"
                              >
                                {bName}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Primary 1-tap INCI analysis CTA + Direct Demo Result */}
            <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={openUniversalInput}
                data-testid="home-universal-cta"
                className="bg-primary hover:bg-primary-dark text-text-on-primary flex h-12 min-h-12 w-full items-center justify-between rounded-xl px-4 sm:w-auto sm:flex-1"
              >
                <span className="font-sans text-[15px] font-semibold">
                  {t('home.universalAnalysis')}
                </span>
                <ArrowRight size={18} />
              </button>
              <button
                type="button"
                data-testid="home-try-demo"
                disabled={demoLoading}
                onClick={() => void handleTryDemo()}
                className="border-border-light bg-surface-subtle text-text-primary hover:border-primary/40 flex h-12 min-h-12 w-full items-center justify-center gap-2 rounded-xl border px-4 font-sans text-[14px] font-semibold sm:w-auto sm:shrink-0"
              >
                {demoLoading ? (
                  <Loader2 size={16} className="text-primary animate-spin" />
                ) : (
                  <FlaskConical size={16} className="text-primary" />
                )}
                <span>{t('home.tryDemo')}</span>
              </button>
            </div>
          </SurfaceCard>
        </div>

        {/* Compact Category Chips (Face / Hair — preserves direct subcategory flow) */}
        <div className="mt-5 px-5">
          <SectionHeader title={t('home.categoriesTitle')} className="mb-2.5" />
          <div className="grid grid-cols-2 gap-3">
            {ENABLED_CATEGORY_DOMAINS.map((domain) => {
              const Icon = DOMAIN_ICONS[domain.icon];
              return (
                <button
                  key={domain.id}
                  type="button"
                  onClick={() => {
                    selectCategory(domain.id);
                    navigate('/subcategory');
                  }}
                  className="bg-surface border-border-light hover:border-primary/40 flex items-center gap-2.5 rounded-2xl border p-3 text-left"
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${domain.cardClass}`}
                  >
                    <Icon size={18} className={domain.iconClass} strokeWidth={1.8} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-text-primary font-sans text-[13px] leading-tight font-semibold">
                      {t(domain.homeTitleKey)}
                    </h2>
                    <p className="text-text-tertiary mt-0.5 font-sans text-[11px] leading-snug">
                      {t(domain.homeSubtitleKey)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Recent Analyses (live dashboard when user has history) */}
        {recentItems.length > 0 && (
          <div className="mt-6 px-5" data-testid="home-recent-section">
            <SectionHeader
              title={t('home.recentTitle')}
              className="mb-2.5"
              action={
                <button
                  type="button"
                  onClick={() => navigate('/history')}
                  className="text-primary font-sans text-[12px] font-semibold hover:underline"
                >
                  {t('home.allHistory')}
                </button>
              }
            />
            <SurfaceCard padded={false} className="divide-border-light divide-y overflow-hidden">
              {recentItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(`/result/${item.id}`)}
                  className="hover:bg-surface-subtle flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-text-primary truncate font-sans text-[14px] font-semibold">
                      {item.name || item.productTypeRu || item.productType}
                    </div>
                    <div className="text-text-tertiary mt-0.5 truncate font-sans text-[11px]">
                      {item.productTypeRu || item.productType}
                    </div>
                  </div>
                  <MetricPill
                    value={`${Number(item.overallScore ?? 0).toFixed(1)}/10`}
                    tone={scoreBadgeTone(Number(item.overallScore ?? 0))}
                  />
                </button>
              ))}
            </SurfaceCard>
          </div>
        )}

        {/* Hype vs Formula editorial teaser */}
        <div className="mt-6 px-5" data-testid="home-hype-preview">
          <SectionHeader
            title={t('home.hypePreviewTitle')}
            className="mb-2.5"
            action={
              <button
                type="button"
                onClick={() => navigate('/tops?tab=hype')}
                className="text-primary font-sans text-[12px] font-semibold hover:underline"
              >
                {t('home.allTops')}
              </button>
            }
          />
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {hypePreview.map((spot) => (
              <button
                key={spot.id}
                type="button"
                onClick={() => navigate('/tops?tab=hype')}
                className="bg-surface border-border-light hover:border-primary/40 flex flex-col items-start rounded-2xl border p-3.5 text-left transition-colors"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <SemanticBadge tone="neutral">{spot.brand}</SemanticBadge>
                  <Flame size={14} className="text-status-warning shrink-0" />
                </div>
                <div className="heading-editorial text-text-primary mt-2 line-clamp-1 text-[15px]">
                  {spot.productName}
                </div>
                <p className="text-text-secondary mt-1 line-clamp-2 font-sans text-[12px] leading-snug">
                  {lang === 'en' ? spot.editorNoteEn : spot.editorNoteRu}
                </p>
              </button>
            ))}
          </div>
        </div>

        {/* Tip of the day (clean flat SurfaceCard, keeps 10-tip carousel contract) */}
        <div className="mt-6">
          <SectionHeader title={t('home.tipOfDay')} className="mb-2.5 px-5" />
          <div className="relative">
            <div className="overflow-hidden">
              <div
                className="flex transition-transform duration-300 ease-out"
                style={{ transform: `translateX(-${activeTipIndex * 100}%)` }}
              >
                {visibleTips.map((tip, index) => (
                  <div key={`${index}-${tip.slice(0, 24)}`} className="w-full shrink-0 px-5">
                    <article className="border-border-light bg-surface text-text-primary flex items-start gap-3.5 rounded-2xl border p-4">
                      <Lightbulb size={20} className="text-primary mt-0.5 shrink-0" />
                      <div className="flex-1">
                        <p className="text-text-primary font-sans text-[14px] leading-relaxed">
                          {tip}
                        </p>
                        {index === 0 && (
                          <p className="text-text-tertiary mt-2 font-sans text-[11px]">
                            {t('home.tipToday')}
                          </p>
                        )}
                      </div>
                    </article>
                  </div>
                ))}
              </div>
            </div>
            {/* Touch areas for swipe */}
            <div
              className="absolute inset-0 flex"
              onTouchStart={(e) => {
                const touch = e.touches[0];
                (e.currentTarget as HTMLElement & { startX?: number }).startX = touch.clientX;
              }}
              onTouchEnd={(e) => {
                const touch = e.changedTouches[0];
                const el = e.currentTarget as HTMLElement & { startX?: number };
                const startX = el.startX ?? 0;
                const diff = startX - touch.clientX;
                if (Math.abs(diff) > 50) {
                  if (diff > 0 && activeTipIndex < visibleTips.length - 1) {
                    setActiveTipIndex(activeTipIndex + 1);
                  } else if (diff < 0 && activeTipIndex > 0) {
                    setActiveTipIndex(activeTipIndex - 1);
                  }
                }
              }}
            >
              <div
                className="h-full w-1/2"
                onClick={() => activeTipIndex > 0 && setActiveTipIndex(activeTipIndex - 1)}
              />
              <div
                className="h-full w-1/2"
                onClick={() =>
                  activeTipIndex < visibleTips.length - 1 && setActiveTipIndex(activeTipIndex + 1)
                }
              />
            </div>
          </div>
          {visibleTips.length > 1 && (
            <p className="text-text-tertiary mt-2 px-5 text-center font-sans text-[11px]">
              {t('home.tipSwipe')}
            </p>
          )}
          <div className="mt-1 flex justify-center px-5">
            {visibleTips.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setActiveTipIndex(i)}
                aria-label={`${t('home.tipOfDay')} ${i + 1}`}
                aria-current={i === activeTipIndex}
                className="flex h-11 w-6 items-center justify-center"
              >
                <span
                  className={`h-1.5 rounded-full transition-all duration-300 ${i === activeTipIndex ? 'bg-primary w-5' : 'bg-border-main w-1.5'}`}
                />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
