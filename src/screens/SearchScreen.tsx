import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router';
import { Search, X, ArrowLeft, Loader2, FlaskConical, Filter, Sparkles } from 'lucide-react';
import { useTranslation, ingredientCategoryLabel, ingredientFunctionLabel } from '../i18n';
import { useAppStore } from '../store';
import {
  searchIngredientFuzzy,
  advancedSearchIngredients,
  SearchFilters,
} from '../services/ingredientDbService';
import { getRuIngredientDisplayName } from '../services/ruIngredientNames';
import { IngredientDBEntry } from '../data/ingredientsDatabase';
import { EmptyState } from '../components/common';
import { clsx } from 'clsx';

const DEBOUNCE_MS = 300;

export function SearchScreen() {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const location = useLocation();
  /* Аудит косметички шлёт «Подобрать в поиске» с предустановленным запросом. */
  const initialQuery = ((location.state as { query?: string } | null)?.query ?? '').trim();

  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<IngredientDBEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const [filters, setFilters] = useState<SearchFilters>({
    pregnancySafe: false,
    fungalAcneSafe: false,
    spiritApproved: false,
    rating: undefined,
    category: undefined,
  });

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const performSearch = useCallback(async (q: string, currentFilters: SearchFilters) => {
    const hasFilters =
      currentFilters.pregnancySafe ||
      currentFilters.fungalAcneSafe ||
      currentFilters.spiritApproved ||
      currentFilters.rating ||
      currentFilters.category;

    if (!q.trim() && !hasFilters) {
      setResults([]);
      setSearched(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    setSearched(true);
    try {
      let hits: IngredientDBEntry[] = [];
      if (hasFilters) {
        hits = await advancedSearchIngredients(q.trim(), currentFilters, 30);
      } else {
        hits = await searchIngredientFuzzy(q.trim(), 20);
      }
      setResults(hits);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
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

  const setFilterValue = (key: keyof SearchFilters, value: any) => {
    const newFilters = { ...filters, [key]: filters[key] === value ? undefined : value };
    setFilters(newFilters);
    performSearch(query, newFilters);
  };

  const handleClear = () => {
    setQuery('');
    setResults([]);
    setSearched(false);
  };

  const getRatingColor = (rating: string) => {
    switch (rating) {
      case 'good':
        return 'text-emerald-600 bg-emerald-50 border-emerald-200';
      case 'warning':
        return 'text-amber-600 bg-amber-50 border-amber-200';
      case 'bad':
        return 'text-red-600 bg-red-50 border-red-200';
      default:
        return 'text-text-tertiary bg-surface-secondary border-border-light';
    }
  };

  const getRatingLabel = (rating: string) => {
    switch (rating) {
      case 'good':
        return t('ingredient.ratingGood') || 'Безопасен';
      case 'warning':
        return t('ingredient.ratingWarning') || 'Осторожно';
      case 'bad':
        return t('ingredient.ratingBad') || 'Опасен';
      default:
        return t('ingredient.ratingUnknown') || 'Неизвестно';
    }
  };

  return (
    <div className="bg-background flex min-h-0 flex-1 flex-col">
      {/* Header */}
      <div className="bg-background/95 border-border-main/50 sticky top-0 z-20 border-b px-4 pt-4 pb-3 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="bg-surface-secondary text-text-secondary flex h-9 w-9 shrink-0 items-center justify-center rounded-xl active:opacity-70"
            aria-label="Back"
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
              placeholder={t('common.search') || 'Поиск ингредиентов...'}
              className="bg-surface-secondary border-border-main text-text-primary placeholder:text-text-tertiary focus:ring-primary/20 h-10 w-full rounded-xl border pr-9 pl-9 font-sans text-[14px] focus:ring-2 focus:outline-none"
              autoFocus
            />
            {query && (
              <button
                onClick={handleClear}
                className="bg-text-tertiary/20 text-text-tertiary absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full"
              >
                <X size={12} />
              </button>
            )}
          </div>

          <button
            onClick={() => setShowFilters(!showFilters)}
            className={clsx(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors',
              showFilters || Object.values(filters).some((v) => v === true || v !== undefined)
                ? 'bg-primary text-white'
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
                onClick={() => toggleFilter('spiritApproved')}
                className={clsx(
                  'flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-bold transition-all',
                  filters.spiritApproved
                    ? 'bg-primary border-primary text-white'
                    : 'bg-surface border-border-main text-primary',
                )}
              >
                <Sparkles
                  size={14}
                  className={filters.spiritApproved ? 'text-white' : 'text-primary'}
                />
                {t('search.filterSpiritApproved') || 'Spirit Approved'}
              </button>
              <button
                onClick={() => toggleFilter('pregnancySafe')}
                className={clsx(
                  'rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-all',
                  filters.pregnancySafe
                    ? 'bg-primary border-primary text-white'
                    : 'bg-surface border-border-main text-text-secondary',
                )}
              >
                {t('search.filterPregnancySafe') || 'Для беременных'}
              </button>
              <button
                onClick={() => toggleFilter('fungalAcneSafe')}
                className={clsx(
                  'rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-all',
                  filters.fungalAcneSafe
                    ? 'bg-primary border-primary text-white'
                    : 'bg-surface border-border-main text-text-secondary',
                )}
              >
                {t('search.filterFungalSafe') || 'Fungal Acne Safe'}
              </button>
            </div>

            {/* Rating Filter */}
            <div className="space-y-2">
              <p className="text-text-tertiary text-[11px] font-bold tracking-wider uppercase">
                {t('search.filterRating') || 'Рейтинг'}
              </p>
              <div className="flex gap-2">
                {['good', 'warning', 'bad'].map((r) => (
                  <button
                    key={r}
                    onClick={() => setFilterValue('rating', r)}
                    className={clsx(
                      'flex-1 rounded-lg border py-1.5 text-[11px] font-bold capitalize transition-all',
                      filters.rating === r
                        ? 'bg-primary border-primary text-white'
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
                {t('search.filterCategory') || 'Категория'}
              </p>
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {['active', 'surfactant', 'humectant', 'emollient', 'preservative', 'soothing'].map(
                  (cat) => (
                    <button
                      key={cat}
                      onClick={() => setFilterValue('category', cat)}
                      className={clsx(
                        'rounded-lg border px-3 py-1.5 text-[11px] font-medium whitespace-nowrap transition-all',
                        filters.category === cat
                          ? 'bg-primary border-primary text-white'
                          : 'bg-surface border-border-main text-text-secondary',
                      )}
                    >
                      {ingredientCategoryLabel(profile.language, cat)}
                    </button>
                  ),
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Results */}
      <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3 pb-24">
        {loading && (
          <div className="text-text-tertiary flex items-center justify-center gap-2 py-12">
            <Loader2 size={18} className="animate-spin" />
            <span className="font-sans text-[13px]">{t('input.searching')}</span>
          </div>
        )}

        {!loading && searched && results.length === 0 && (
          <EmptyState
            icon={FlaskConical}
            title={t('common.nothingFound') || 'Ничего не найдено'}
            description={
              t('search.emptyDesc') || 'Попробуйте ввести название на английском или русском'
            }
          />
        )}

        {!loading &&
          results.map((ing) => (
            <button
              key={ing.name}
              onClick={() => navigate(`/ingredient/${encodeURIComponent(ing.name)}`)}
              className="bg-surface border-border-main hover:bg-surface-secondary w-full rounded-xl border p-3 text-left transition-colors active:opacity-80"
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
                  className={`shrink-0 rounded-md border px-2 py-0.5 font-sans text-[10px] font-medium ${getRatingColor(
                    ing.rating,
                  )}`}
                >
                  {getRatingLabel(ing.rating)}
                </span>
              </div>
            </button>
          ))}
      </div>
    </div>
  );
}
