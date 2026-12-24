import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  FlaskConical,
  Heart,
  Loader2,
  Scale,
  Sparkles,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useNavigate, useParams } from 'react-router';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { loadProductDb, type MatchDb } from '../services/match/productDb';
import {
  findBrandBySlug,
  isNotableActive,
  type BrandCategoryKey,
} from '../services/match/brandCatalog';
import { useWishlistStore } from '../services/match/wishlistStore';
import { analyzeProductLocally } from '../services/localAnalysisService';
import { matchProductType } from '../services/match/routineBuilder';
import { getCategoryTypeLabel } from '../utils/translationUtils';
import { brandInitials } from '../components/match/brandInitials';
import { ProductImage } from '../components/match/ProductImage';
import {
  EmptyState,
  MetricPill,
  SectionHeader,
  SemanticBadge,
  SurfaceCard,
} from '../components/common';
import type { MatchProduct } from '../services/match/types';
import { recordEngagement } from '../services/productEngagementService';

const COUNTRY_LABEL_RU: Record<string, string> = {
  KR: 'Южная Корея',
  FR: 'Франция',
  US: 'США',
  DE: 'Германия',
  PL: 'Польша',
  UK: 'Великобритания',
  JP: 'Япония',
  CA: 'Канада',
  IT: 'Италия',
  ES: 'Испания',
  CH: 'Швейцария',
  TR: 'Турция',
  GR: 'Греция',
  AU: 'Австралия',
  RU: 'Россия',
  DK: 'Дания',
  SE: 'Швеция',
  NL: 'Нидерланды',
  IN: 'Индия',
};

const COUNTRY_LABEL_EN: Record<string, string> = {
  KR: 'South Korea',
  FR: 'France',
  US: 'USA',
  DE: 'Germany',
  PL: 'Poland',
  UK: 'United Kingdom',
  JP: 'Japan',
  CA: 'Canada',
  IT: 'Italy',
  ES: 'Spain',
  CH: 'Switzerland',
  TR: 'Turkey',
  GR: 'Greece',
  AU: 'Australia',
  RU: 'Russia',
  DK: 'Denmark',
  SE: 'Sweden',
  NL: 'Netherlands',
  IN: 'India',
};

function scoreTone(q: number): 'good' | 'warning' | 'danger' | 'neutral' {
  if (q >= 80) return 'good';
  if (q >= 60) return 'warning';
  if (q > 0) return 'danger';
  return 'neutral';
}

export function BrandScreen() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { profile, setCurrentAnalysis, addToast } = useAppStore(
    useShallow((s) => ({
      profile: s.profile,
      setCurrentAnalysis: s.setCurrentAnalysis,
      addToast: s.addToast,
    })),
  );
  const { t } = useTranslation(profile.language);
  const lang = profile.language === 'en' ? 'en' : 'ru';

  const [db, setDb] = useState<MatchDb | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<'all' | BrandCategoryKey>('all');
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);

  const wishlistItems = useWishlistStore((s) => s.items);
  const addToWishlist = useWishlistStore((s) => s.addToWishlist);
  const removeFromWishlist = useWishlistStore((s) => s.removeFromWishlist);
  const wishlistIds = useMemo(() => new Set(wishlistItems.map((p) => p.i)), [wishlistItems]);

  useEffect(() => {
    let active = true;
    setActiveCategory('all');
    loadProductDb()
      .then((loaded) => {
        if (active) setDb(loaded);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const brand = useMemo(() => {
    if (!db) return null;
    return findBrandBySlug(db.products, slug);
  }, [db, slug]);

  const visibleGroups = useMemo(() => {
    if (!brand) return [];
    if (activeCategory === 'all') return brand.categories;
    return brand.categories.filter((g) => g.category === activeCategory);
  }, [brand, activeCategory]);

  const handleAnalyzeProduct = async (product: MatchProduct) => {
    const rawInci = (product.face?.rawInci?.length ? product.face.rawInci : product.ci).join(', ');
    if (!rawInci) return;
    setAnalyzingId(product.i);
    try {
      const mappedType = matchProductType(product);
      const displayName = product.n.toLowerCase().includes(brand?.name.toLowerCase() ?? '')
        ? product.n
        : `${brand?.name ?? product.b} — ${product.n}`;
      const result = await analyzeProductLocally(
        rawInci,
        mappedType,
        getCategoryTypeLabel(t, mappedType),
        profile,
        displayName,
      );
      setCurrentAnalysis(result);
      recordEngagement(product.i, 'card_view');
      navigate('/result', {
        state: brand ? { brand: { name: brand.name, slug: brand.slug } } : undefined,
      });
    } catch {
      addToast(String(t('common.error')), 'error');
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleToggleWishlist = (product: MatchProduct) => {
    if (wishlistIds.has(product.i)) {
      removeFromWishlist(product.i);
    } else {
      addToWishlist(product);
      recordEngagement(product.i, 'wishlist');
      addToast(String(t('brand.inWishlist')), 'success');
    }
  };

  const countryLabel = brand?.countryCode
    ? ((lang === 'en' ? COUNTRY_LABEL_EN : COUNTRY_LABEL_RU)[brand.countryCode] ??
      brand.countryCode)
    : null;

  return (
    <div
      className="bg-background scroll-stable flex min-h-0 flex-1 flex-col overflow-y-auto pb-28 lg:pb-10"
      data-testid="brand-screen"
    >
      {/* Minimal sticky top bar */}
      <header className="bg-surface border-border-light pt-safe sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b px-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label={String(t('brand.back'))}
          className="text-text-primary hover:bg-surface-secondary flex h-10 w-10 items-center justify-center rounded-xl transition-colors"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-text-tertiary font-sans text-[11px] font-medium tracking-[0.06em] uppercase">
            {t('brand.title')}
          </p>
          <h1 className="heading-ui text-text-primary truncate text-[16px] leading-tight">
            {brand?.name ?? decodeURIComponent(slug)}
          </h1>
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl space-y-5 px-4 py-5 sm:px-6">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 size={24} className="text-primary animate-spin" />
          </div>
        ) : !brand ? (
          <EmptyState
            icon={Sparkles}
            title={String(t('brand.notFound'))}
            actionLabel={String(t('brand.back'))}
            onAction={() => navigate(-1)}
          />
        ) : (
          <>
            {/* Spotify-inspired clean Brand Hero Card (Level 1 surface) */}
            <SurfaceCard className="p-5" data-testid="brand-hero">
              <div className="flex items-start gap-4">
                <div className="bg-primary-soft text-primary border-primary/20 flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border font-sans text-[22px] font-bold tracking-tight">
                  {brandInitials(brand.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="heading-editorial text-text-primary text-[24px] leading-tight">
                      {brand.name}
                    </h2>
                    {countryLabel && <SemanticBadge tone="neutral">{countryLabel}</SemanticBadge>}
                  </div>
                  <p className="text-text-secondary mt-1 font-sans text-[13px]">
                    {t('brand.productsCount', { count: brand.productCount })}
                  </p>
                </div>
              </div>

              {/* Honest formula stats row — flat inset cells with tabular-nums */}
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div className="surface-inset px-3 py-2.5">
                  <div className="text-text-tertiary font-sans text-[11px] font-medium">
                    {t('brand.avgInci')}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <MetricPill
                      value={`${brand.avgInciScore}/100`}
                      tone={scoreTone(brand.avgInciScore)}
                    />
                  </div>
                </div>
                <div className="surface-inset px-3 py-2.5">
                  <div className="text-text-tertiary font-sans text-[11px] font-medium">
                    {t('brand.fragranceFree')}
                  </div>
                  <div className="metric-value text-text-primary mt-1 font-sans text-[16px] font-bold">
                    {brand.fragranceFreePct}%
                  </div>
                </div>
                {brand.topActives.length > 0 && (
                  <div className="surface-inset col-span-2 px-3 py-2.5 sm:col-span-1">
                    <div className="text-text-tertiary font-sans text-[11px] font-medium">
                      {t('brand.topActives')}
                    </div>
                    <div className="chip-row mt-1.5">
                      {brand.topActives.slice(0, 3).map((act) => (
                        <SemanticBadge key={act} tone="primary">
                          {act}
                        </SemanticBadge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </SurfaceCard>

            {/* Category Filter Chips — only categories this brand actually has */}
            {brand.categories.length > 1 && (
              <div
                className="chip-row"
                role="tablist"
                aria-label={String(t('brand.allCategories'))}
                data-testid="brand-category-filters"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === 'all'}
                  onClick={() => setActiveCategory('all')}
                  className={clsx(
                    'min-h-9 rounded-full border px-3.5 py-1.5 font-sans text-[12px] font-semibold transition-colors',
                    activeCategory === 'all'
                      ? 'border-primary bg-primary text-text-on-primary'
                      : 'border-border-light bg-surface text-text-secondary hover:text-text-primary',
                  )}
                >
                  {t('brand.allCategories')}{' '}
                  <span className="metric-value opacity-80">({brand.productCount})</span>
                </button>
                {brand.categories.map((group) => {
                  const selected = activeCategory === group.category;
                  return (
                    <button
                      key={group.category}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      data-testid={`brand-cat-${group.category}`}
                      onClick={() => setActiveCategory(group.category)}
                      className={clsx(
                        'min-h-9 rounded-full border px-3.5 py-1.5 font-sans text-[12px] font-semibold transition-colors',
                        selected
                          ? 'border-primary bg-primary text-text-on-primary'
                          : 'border-border-light bg-surface text-text-secondary hover:text-text-primary',
                      )}
                    >
                      {t(`brand.categories.${group.category}`)}{' '}
                      <span className="metric-value opacity-80">({group.products.length})</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Grouped Product Lists — clean 1-level SurfaceCard with hairline dividers */}
            <div className="space-y-5">
              {visibleGroups.map((group) => (
                <section
                  key={group.category}
                  data-testid={`brand-group-${group.category}`}
                  className="space-y-2"
                >
                  <SectionHeader
                    title={`${t(`brand.categories.${group.category}`)} · ${group.products.length}`}
                  />
                  <SurfaceCard
                    padded={false}
                    className="divide-border-light divide-y overflow-hidden"
                  >
                    {group.products.map((product) => {
                      const saved = wishlistIds.has(product.i);
                      const isBusy = analyzingId === product.i;
                      return (
                        <div
                          key={product.i}
                          data-testid="brand-product-row"
                          className="hover:bg-surface-subtle/60 flex items-center gap-3 px-4 py-3 transition-colors"
                        >
                          <div className="bg-surface-secondary flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl">
                            <ProductImage src={product.img} alt={product.n} brand={brand.name} />
                          </div>

                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAnalyzeProduct(product)}
                              className="text-text-primary hover:text-primary block w-full truncate text-left font-sans text-[14px] font-semibold transition-colors"
                            >
                              {product.n}
                            </button>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              {typeof product.q === 'number' && product.q > 0 && (
                                <MetricPill
                                  label="INCI"
                                  value={product.q}
                                  tone={scoreTone(product.q)}
                                />
                              )}
                              {(product.ci ?? [])
                                .filter((ing) => isNotableActive(ing))
                                .slice(0, 2)
                                .map((ing) => (
                                  <SemanticBadge key={ing} tone="neutral">
                                    {ing}
                                  </SemanticBadge>
                                ))}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleWishlist(product)}
                              aria-label={String(
                                saved ? t('brand.inWishlist') : t('brand.wishlist'),
                              )}
                              aria-pressed={saved}
                              className={clsx(
                                'flex h-9 w-9 items-center justify-center rounded-xl border transition-colors',
                                saved
                                  ? 'border-primary/30 bg-primary-soft text-primary'
                                  : 'border-border-light bg-surface text-text-tertiary hover:text-text-primary',
                              )}
                            >
                              <Heart size={16} className={saved ? 'fill-current' : undefined} />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                navigate('/compare', {
                                  state: { seedProduct: product },
                                })
                              }
                              aria-label={String(t('brand.compare'))}
                              className="border-border-light bg-surface text-text-tertiary hover:text-text-primary hidden h-9 w-9 items-center justify-center rounded-xl border transition-colors sm:flex"
                            >
                              <Scale size={15} />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAnalyzeProduct(product)}
                              className="bg-primary-soft text-primary hover:bg-primary hover:text-text-on-primary flex h-9 items-center gap-1 rounded-xl px-3 font-sans text-[12px] font-semibold transition-colors"
                            >
                              {isBusy ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <>
                                  <FlaskConical size={13} />
                                  <span className="hidden sm:inline">{t('brand.analyze')}</span>
                                  <ChevronRight size={14} className="sm:hidden" />
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </SurfaceCard>
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
