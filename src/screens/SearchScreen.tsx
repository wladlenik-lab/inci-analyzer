import React, { useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Search, X, ArrowLeft, Loader2, FlaskConical, Filter, Sparkles } from "lucide-react";
import { useTranslation, ingredientCategoryLabel, ingredientFunctionLabel } from "../i18n";
import { useAppStore } from "../store";
import { searchIngredientFuzzy, advancedSearchIngredients, SearchFilters } from "../services/ingredientDbService";
import { IngredientDBEntry } from "../data/ingredientsDatabase";
import { EmptyState } from "../components/common";
import { clsx } from "clsx";

const DEBOUNCE_MS = 300;

export function SearchScreen() {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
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

  const performSearch = useCallback(
    async (q: string, currentFilters: SearchFilters) => {
      const hasFilters = currentFilters.pregnancySafe || 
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
    },
    []
  );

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
    setQuery("");
    setResults([]);
    setSearched(false);
  };

  const getRatingColor = (rating: string) => {
    switch (rating) {
      case "good":
        return "text-emerald-600 bg-emerald-50 border-emerald-200";
      case "warning":
        return "text-amber-600 bg-amber-50 border-amber-200";
      case "bad":
        return "text-red-600 bg-red-50 border-red-200";
      default:
        return "text-text-tertiary bg-surface-secondary border-border-light";
    }
  };

  const getRatingLabel = (rating: string) => {
    switch (rating) {
      case "good":
        return t("ingredient.ratingGood") || "Безопасен";
      case "warning":
        return t("ingredient.ratingWarning") || "Осторожно";
      case "bad":
        return t("ingredient.ratingBad") || "Опасен";
      default:
        return t("ingredient.ratingUnknown") || "Неизвестно";
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-background min-h-0">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-sm px-4 pt-4 pb-3 border-b border-border-main/50">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-xl bg-surface-secondary flex items-center justify-center text-text-secondary active:opacity-70 shrink-0"
            aria-label="Back"
          >
            <ArrowLeft size={18} />
          </button>

          <div className="flex-1 relative">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => handleChange(e.target.value)}
              placeholder={t("common.search") || "Поиск ингредиентов..."}
              className="w-full h-10 pl-9 pr-9 rounded-xl bg-surface-secondary border border-border-main text-text-primary font-sans text-[14px] placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-primary/20"
              autoFocus
            />
            {query && (
              <button
                onClick={handleClear}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-text-tertiary/20 flex items-center justify-center text-text-tertiary"
              >
                <X size={12} />
              </button>
            )}
          </div>
          
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={clsx(
              "w-10 h-10 rounded-xl flex items-center justify-center transition-colors shrink-0",
              showFilters || Object.values(filters).some(v => v === true || v !== undefined)
                ? "bg-primary text-white"
                : "bg-surface-secondary text-text-secondary"
            )}
          >
            <Filter size={18} />
          </button>
        </div>

        {/* Advanced Filters Panel */}
        {showFilters && (
          <div className="mt-3 p-3 bg-surface-secondary rounded-xl space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
            {/* Boolean Toggles */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => toggleFilter('spiritApproved')}
                className={clsx(
                  "px-3 py-1.5 rounded-lg text-[12px] font-bold border transition-all flex items-center gap-1.5",
                  filters.spiritApproved 
                    ? "bg-primary border-primary text-white" 
                    : "bg-surface border-border-main text-primary"
                )}
              >
                <Sparkles size={14} className={filters.spiritApproved ? "text-white" : "text-primary"} />
                {t('search.filterSpiritApproved') || 'Spirit Approved'}
              </button>
              <button
                onClick={() => toggleFilter('pregnancySafe')}
                className={clsx(
                  "px-3 py-1.5 rounded-lg text-[12px] font-medium border transition-all",
                  filters.pregnancySafe 
                    ? "bg-primary border-primary text-white" 
                    : "bg-surface border-border-main text-text-secondary"
                )}
              >
                {t('search.filterPregnancySafe') || 'Для беременных'}
              </button>
              <button
                onClick={() => toggleFilter('fungalAcneSafe')}
                className={clsx(
                  "px-3 py-1.5 rounded-lg text-[12px] font-medium border transition-all",
                  filters.fungalAcneSafe 
                    ? "bg-primary border-primary text-white" 
                    : "bg-surface border-border-main text-text-secondary"
                )}
              >
                {t('search.filterFungalSafe') || 'Fungal Acne Safe'}
              </button>
            </div>

            {/* Rating Filter */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold text-text-tertiary uppercase tracking-wider">{t('search.filterRating') || 'Рейтинг'}</p>
              <div className="flex gap-2">
                {['good', 'warning', 'bad'].map((r) => (
                  <button
                    key={r}
                    onClick={() => setFilterValue('rating', r)}
                    className={clsx(
                      "flex-1 py-1.5 rounded-lg text-[11px] font-bold border transition-all capitalize",
                      filters.rating === r
                        ? "bg-primary border-primary text-white"
                        : "bg-surface border-border-main text-text-secondary"
                    )}
                  >
                    {r === 'good' ? t('ingredient.ratingGood') : r === 'warning' ? t('ingredient.ratingWarning') : t('ingredient.ratingBad')}
                  </button>
                ))}
              </div>
            </div>

            {/* Category Filter (Horizontal Scroll) */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold text-text-tertiary uppercase tracking-wider">{t('search.filterCategory') || 'Категория'}</p>
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {['active', 'surfactant', 'humectant', 'emollient', 'preservative', 'soothing'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setFilterValue('category', cat)}
                    className={clsx(
                      "px-3 py-1.5 rounded-lg text-[11px] font-medium border whitespace-nowrap transition-all",
                      filters.category === cat
                        ? "bg-primary border-primary text-white"
                        : "bg-surface border-border-main text-text-secondary"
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
      <div className="flex-1 overflow-y-auto px-4 py-3 pb-24 space-y-2">
        {loading && (
          <div className="flex items-center justify-center py-12 gap-2 text-text-tertiary">
            <Loader2 size={18} className="animate-spin" />
            <span className="font-sans text-[13px]">{t("input.searching")}</span>
          </div>
        )}

        {!loading && searched && results.length === 0 && (
          <EmptyState
            icon={FlaskConical}
            title={t("common.nothingFound") || "Ничего не найдено"}
            description={t("search.emptyDesc") || "Попробуйте ввести название на английском или русском"}
          />
        )}

        {!loading &&
          results.map((ing) => (
            <button
              key={ing.name}
              onClick={() => navigate(`/ingredient/${encodeURIComponent(ing.name)}`)}
              className="w-full text-left rounded-xl bg-surface border border-border-main p-3 active:opacity-80 transition-colors hover:bg-surface-secondary"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="font-sans font-medium text-[14px] text-text-primary truncate">
                    {ing.name}
                  </p>
                  {ing.aliases.length > 0 && (
                    <p className="font-sans text-[11px] text-text-tertiary mt-0.5 truncate">
                      {ing.aliases.slice(0, 3).join(", ")}
                    </p>
                  )}
                  {ing.functions.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {ing.functions.slice(0, 3).map((f) => (
                        <span
                          key={f}
                          className="px-1.5 py-0.5 rounded-md bg-primary/10 text-primary text-[10px] font-sans"
                        >
                          {ingredientFunctionLabel(profile.language, f)}
                        </span>
                      ))}
                      {ing.functions.length > 3 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-primary/10 text-primary text-[10px] font-sans">
                          +{ing.functions.length - 3}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-md border text-[10px] font-sans font-medium ${getRatingColor(
                    ing.rating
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
