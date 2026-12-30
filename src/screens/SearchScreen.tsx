import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router';
import { Search, X, ArrowLeft, Loader2, FlaskConical, Filter, ChevronRight } from 'lucide-react';
import { useTranslation, ingredientCategoryLabel, ingredientFunctionLabel } from '../i18n';
import { useAppStore } from '../store';
import {
  searchIngredientFuzzy,
  advancedSearchIngredients,
  SearchFilters,
} from '../services/ingredientDbService';
import { getRuIngredientDisplayName } from '../services/ruIngredientNames';
import { IngredientDBEntry } from '../data/ingredientsDatabase';
import { resolveSafetyTier } from '../services/safetyTier';
import { loadProductDb, type MatchDb } from '../services/match/productDb';
import { canonicalBrandOf, suggestBrands } from '../services/match/brandCatalog';
import { suggestCatalogProducts } from '../services/match/catalogAutocomplete';
import { brandInitials } from '../components/match/brandInitials';
import { EmptyState, SectionHeader, SurfaceCard } from '../components/common';
import { ruCountForm } from '../utils/ruCount';
import { clsx } from 'clsx';

const DEBOUNCE_MS = 300;
const RESULTS_BATCH_SIZE = 24;

// Стартовые подсказки пустого экрана: без них диплинк /search?q=… и просто
// открытый поиск показывали абсолютно пустой экран (бета-аудит 11.12.2026).
const POPULAR_QUERIES = [
  'niacinamide',
  'retinol',
  'hyaluronic acid',
  'panthenol',
  'salicylic acid',
];

// Волна 3/Ступень 4: фильтр «Fungal Acne Safe» включён — safetyFlagRegistry
// заполняет fungalAcneSafe для курируемого набора (Malassezia-триггеры и безопасные).
const HAS_FUNGAL_ACNE_DATA = true;

export function SearchScreen() {
  const { profile } = useAppStore();
  const { t, tt, lang } = useTranslation(profile.language);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  /* Аудит косметички шлёт «Подобрать в поиске» с предустановленным запросом;
     диплинки и пересланные ссылки приходят через ?q=. */
  const initialQuery = (
    (location.state as { query?: string } | null)?.query ??
    searchParams.get('q') ??
    ''
  ).trim();

  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<IngredientDBEntry[]>([]);
  const [shownCount, setShownCount] = useState(RESULTS_BATCH_SIZE);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [catalogDb, setCatalogDb] = useState<MatchDb | null>(null);

  useEffect(() => {
    if (query.trim().length < 2 || catalogDb) return;
    let active = true;
    loadProductDb()
      .then((loaded) => {
        if (active) setCatalogDb(loaded);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [query, catalogDb]);

  const brandHits = useMemo(() => {
    if (!catalogDb || query.trim().length < 2) return [];
    return suggestBrands(catalogDb.products, query, 4);
  }, [catalogDb, query]);

  const productHits = useMemo(() => {
    if (!catalogDb || query.trim().length < 2) return [];
    return suggestCatalogProducts(catalogDb.products, query, 5);
  }, [catalogDb, query]);

  const [filters, setFilters] = useState<SearchFilters>({
    pregnancySafe: false,
    fungalAcneSafe: false,
    rating: undefined,
    category: undefined,
  });

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Monotonic request id so a slow in-flight search can never overwrite the
  // results of a newer query (stale-response guard).
  const requestIdRef = useRef(0);

  const performSearch = useCallback(async (q: string, currentFilters: SearchFilters) => {
    const hasFilters =
      currentFilters.pregnancySafe ||
      currentFilters.fungalAcneSafe ||
      currentFilters.rating ||
      currentFilters.category;

    if (!q.trim() && !hasFilters) {
      setResults([]);
      setSearched(false);
      setLoading(false);
      return;
    }
    const id = ++requestIdRef.current;
    setLoading(true);
    setSearched(true);
    setShownCount(RESULTS_BATCH_SIZE);
    try {
      let hits: IngredientDBEntry[] = [];
      if (hasFilters) {
        hits = await advancedSearchIngredients(q.trim(), currentFilters, 48);
      } else {
        hits = await searchIngredientFuzzy(q.trim(), 48);
      }
      if (id !== requestIdRef.current) return;
      setResults(hits);
    } catch {
      if (id === requestIdRef.current) setResults([]);
    } finally {
      if (id === requestIdRef.current) setLoading(false);
    }
  }, []);

  // Pre-filled query (from the bag audit) searches immediately on open.
  useEffect(() => {
    if (initialQuery) void performSearch(initialQuery, filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChange = (value: string) => {
    setQuery(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      performSearch(value, filters);
    }, DEBOUNCE_MS);
  };

  const toggleFilter = (key: keyof SearchFilters) => {
    const newFilters = { ...filters, [key]: !filters[key] };
    setFilters(newFilters);
    performSearch(query, newFilters);
  };

  const setFilterValue = (key: keyof SearchFilters, value: SearchFilters[keyof SearchFilters]) => {
    const newFilters = { ...filters, [key]: filters[key] === value ? undefined : value };
    setFilters(newFilters);
    performSearch(query, newFilters);
  };

  const handleClear = () => {
    setQuery('');
    setResults([]);
    setShownCount(RESULTS_BATCH_SIZE);
    setSearched(false);
  };

  const visibleResults = useMemo(() => results.slice(0, shownCount), [results, shownCount]);

  const getSafetyColor = (ing: IngredientDBEntry) => {
    switch (resolveSafetyTier(ing)) {
      case 'safe':
        return 'text-status-good bg-status-good-light border-status-good-border';
      case 'caution':
        return 'text-status-warning bg-status-warning-light border-status-warning-border';
      case 'danger':
        return 'text-status-danger bg-status-danger-light border-status-danger-border';
      default:
        return 'text-text-tertiary bg-surface-secondary border-border-light';
    }
  };

  // Честная safety-метка (Ступень 3): регуляторный rating COSING не выдаём за
  // безопасность — не-экспертные записи дают «Неизвестно», а не зелёный «Безопасен».
  const getSafetyLabel = (ing: IngredientDBEntry) => {
    switch (resolveSafetyTier(ing)) {
      case 'safe':
        return tt('ingredient.ratingGood', 'Безопасен');
      case 'caution':
        return tt('ingredient.ratingWarning', 'Осторожно');
      case 'danger':
        return tt('ingredient.ratingBad', 'Опасен');
      default:
        return tt('ingredient.ratingUnknown', 'Неизвестно');
    }
  };

  return (
    <div className="bg-background flex min-h-0 flex-1 flex-col">
      {/* Header */}
      <div className="bg-background/95 border-border-main/50 pt-safe-4 sticky top-0 z-20 border-b px-4 pb-3 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="bg-surface-secondary text-text-secondary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl active:opacity-70"
            aria-label={tt('common.back', 'Назад', 'Back')}
          >
            <ArrowLeft size={18} />
          </button>

          <div className="relative flex-1">
            <Search
              size={16}
              className="text-text-tertiary absolute top-1/2 left-3 -translate-y-1/2"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => handleChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (debounceRef.current) clearTimeout(debounceRef.current);
                  void performSearch(query, filters);
                }
              }}
              placeholder={tt('common.search', 'Поиск ингредиентов...')}
              aria-label={tt('common.search', 'Поиск ингредиентов...')}
              className="bg-surface-secondary border-border-main text-text-primary placeholder:text-text-tertiary focus:ring-primary/20 h-10 w-full rounded-xl border pr-9 pl-9 font-sans text-[14px] focus:ring-2 focus:outline-none"
              autoFocus
            />
            {query && (
              <button
                type="button"
                onClick={handleClear}
                aria-label={tt('common.clear', 'Очистить', 'Clear')}
                className="bg-text-tertiary/20 text-text-tertiary absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            aria-label={tt('search.filters', 'Фильтры', 'Filters')}
            aria-expanded={showFilters}
            className={clsx(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors',
              showFilters || Object.values(filters).some((v) => v === true || v !== undefined)
                ? 'bg-primary text-text-on-primary'
                : 'bg-surface-secondary text-text-secondary',
            )}
          >
            <Filter size={18} />
          </button>
        </div>

        {/* Advanced Filters Panel */}
        {showFilters && (
          <div className="bg-surface-secondary animate-in fade-in slide-in-from-top-2 mt-3 space-y-4 rounded-xl p-3 duration-200">
            {/* Boolean Toggles */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => toggleFilter('pregnancySafe')}
                className={clsx(
                  'rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-all',
                  filters.pregnancySafe
                    ? 'bg-primary border-primary text-text-on-primary'
                    : 'bg-surface border-border-main text-text-secondary',
                )}
              >
                {tt('search.filterPregnancySafe', 'Для беременных')}
              </button>
              {HAS_FUNGAL_ACNE_DATA && (
                <button
                  onClick={() => toggleFilter('fungalAcneSafe')}
                  className={clsx(
                    'rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-all',
                    filters.fungalAcneSafe
                      ? 'bg-primary border-primary text-text-on-primary'
                      : 'bg-surface border-border-main text-text-secondary',
                  )}
                >
                  {tt('search.filterFungalSafe', 'Fungal Acne Safe')}
                </button>
              )}
            </div>

            {/* Rating Filter */}
            <div className="space-y-2">
              <p className="text-text-tertiary text-[11px] font-bold tracking-wider uppercase">
                {tt('search.filterRating', 'Рейтинг')}
              </p>
              <div className="flex gap-2">
                {(['good', 'warning', 'bad'] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => setFilterValue('rating', r)}
                    className={clsx(
                      'flex-1 rounded-lg border py-1.5 text-[11px] font-bold capitalize transition-all',
                      filters.rating === r
                        ? 'bg-primary border-primary text-text-on-primary'
                        : 'bg-surface border-border-main text-text-secondary',
                    )}
                  >
                    {r === 'good'
                      ? t('ingredient.ratingGood')
                      : r === 'warning'
                        ? t('ingredient.ratingWarning')
                        : t('ingredient.ratingBad')}
                  </button>
                ))}
              </div>
            </div>

            {/* Category Filter (Horizontal Scroll) */}
            <div className="space-y-2">
              <p className="text-text-tertiary text-[11px] font-bold tracking-wider uppercase">
                {tt('search.filterCategory', 'Категория')}
              </p>
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {(
                  [
                    'active',
                    'surfactant',
                    'humectant',
                    'emollient',
                    'preservative',
                    'soothing',
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setFilterValue('category', cat)}
                    className={clsx(
                      'rounded-lg border px-3 py-1.5 text-[11px] font-medium whitespace-nowrap transition-all',
                      filters.category === cat
                        ? 'bg-primary border-primary text-text-on-primary'
                        : 'bg-surface border-border-main text-text-secondary',
                    )}
                  >
                    {ingredientCategoryLabel(profile.language, cat)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Results */}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3 pb-24">
        {brandHits.length > 0 && (
          <section data-testid="search-brands-section" className="space-y-2">
            <SectionHeader title={t('home.brandsGroup')} />
            <SurfaceCard padded={false} className="divide-border-light divide-y overflow-hidden">
              {brandHits.map(({ brand }) => (
                <button
                  key={brand.slug}
                  type="button"
                  onClick={() => navigate(`/brand/${brand.slug}`)}
                  className="hover:bg-surface-subtle flex w-full items-center gap-3 px-4 py-3 text-left transition-colors"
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
            </SurfaceCard>
          </section>
        )}

        {productHits.length > 0 && (
          <section data-testid="search-products-section" className="space-y-2">
            <SectionHeader title={t('home.productsGroup')} />
            <SurfaceCard padded={false} className="divide-border-light divide-y overflow-hidden">
              {productHits.map(({ product }) => (
                <button
                  key={product.i}
                  type="button"
                  onClick={() => navigate(`/result?src=match&id=${encodeURIComponent(product.i)}`)}
                  className="hover:bg-surface-subtle flex w-full items-center gap-3 px-4 py-3 text-left transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-text-primary truncate font-sans text-[14px] font-semibold">
                      {product.n}
                    </div>
                    <div className="text-text-tertiary truncate font-sans text-[11px]">
                      {canonicalBrandOf(product)}
                    </div>
                  </div>
                  <ChevronRight size={16} className="text-text-tertiary shrink-0" />
                </button>
              ))}
            </SurfaceCard>
          </section>
        )}

        {loading && (
          <div className="text-text-tertiary flex items-center justify-center gap-2 py-12">
            <Loader2 size={18} className="animate-spin" />
            <span className="font-sans text-[13px]">{t('input.searching')}</span>
          </div>
        )}

        {!loading &&
          searched &&
          results.length === 0 &&
          brandHits.length === 0 &&
          productHits.length === 0 && (
            <EmptyState
              icon={FlaskConical}
              title={tt('common.nothingFound', 'Ничего не найдено')}
              description={tt(
                'search.emptyDesc',
                'Попробуйте ввести название на английском или русском',
              )}
            />
          )}

        {!loading && !searched && (
          <div className="px-1 py-6">
            <p className="text-text-secondary font-sans text-[13px] leading-snug">
              {t('search.startDesc')}
            </p>
            <p className="text-text-tertiary mt-4 mb-2 font-sans text-[11px] font-bold tracking-widest uppercase">
              {t('search.popularTitle')}
            </p>
            <div className="flex flex-wrap gap-2">
              {POPULAR_QUERIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    setQuery(q);
                    void performSearch(q, filters);
                  }}
                  className="bg-surface border-border-main text-text-secondary hover:border-primary hover:text-primary min-h-11 rounded-full border px-3 py-2 font-sans text-[13px] transition-colors active:scale-95"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {!loading &&
          visibleResults.map((ing) => (
            <button
              key={ing.name}
              onClick={() => navigate(`/ingredient/${encodeURIComponent(ing.name)}`)}
              className="bg-surface border-border-main hover:bg-surface-secondary w-full rounded-xl border p-3 text-left transition-colors [contain-intrinsic-size:auto_120px] [content-visibility:auto] active:opacity-80"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-text-primary truncate font-sans text-[14px] font-medium">
                    {profile.language === 'ru'
                      ? (getRuIngredientDisplayName(ing.name) ?? ing.name)
                      : ing.name}
                  </p>
                  <p className="text-text-tertiary mt-0.5 truncate font-sans text-[11px]">
                    {profile.language === 'ru' && getRuIngredientDisplayName(ing.name)
                      ? ing.name
                      : ing.aliases.slice(0, 3).join(', ')}
                  </p>
                  {ing.functions.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {ing.functions.slice(0, 3).map((f) => (
                        <span
                          key={f}
                          className="bg-primary/10 text-primary rounded-md px-1.5 py-0.5 font-sans text-[10px]"
                        >
                          {ingredientFunctionLabel(profile.language, f)}
                        </span>
                      ))}
                      {ing.functions.length > 3 && (
                        <span className="bg-primary/10 text-primary rounded-md px-1.5 py-0.5 font-sans text-[10px]">
                          +{ing.functions.length - 3}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <span
                  className={`shrink-0 rounded-md border px-2 py-0.5 font-sans text-[10px] font-medium ${getSafetyColor(
                    ing,
                  )}`}
                >
                  {getSafetyLabel(ing)}
                </span>
              </div>
            </button>
          ))}

        {!loading && visibleResults.length < results.length && (
          <button
            type="button"
            data-testid="search-show-more"
            onClick={() => setShownCount((n) => n + RESULTS_BATCH_SIZE)}
            className="bg-surface border-border-main text-text-primary flex min-h-11 w-full items-center justify-center rounded-2xl border py-3 font-sans text-[13px] font-semibold active:scale-95"
          >
            {t('brand.showMoreCount', { count: results.length - visibleResults.length })}
          </button>
        )}
      </div>
    </div>
  );
}
