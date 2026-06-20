import React, { useState, useMemo, useCallback } from "react";
import {
  Search,
  Trash2,
  ChevronRight,
  Calendar,
  Scale,
  History,
  Package,
  X
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAppStore } from "../store";
import { useTranslation } from "../i18n";
import { clsx } from "clsx";
import { formatAnalysesCount, getProductTypeLabel } from "../utils/translationUtils";
import { motion, AnimatePresence } from "framer-motion";
import { FACE_CATEGORIES, HAIR_CATEGORIES } from '../constants/categories';

const FACE_PRODUCT_TYPE_IDS = new Set(FACE_CATEGORIES.map((c) => c.id));
const HAIR_PRODUCT_TYPE_IDS = new Set(HAIR_CATEGORIES.map((c) => c.id));

type SortMode = 'newest' | 'oldest' | 'scoreDesc' | 'scoreAsc';

export function HistoryScreen() {
  const { historyMeta, clearHistory, deleteAnalysis, loadAnalysis, profile, addToast } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const mode = searchParams.get('mode');
  const sourceId = searchParams.get('source');

  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<'all' | 'face' | 'hair'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');

  const filteredHistory = useMemo(() => {
    return historyMeta
      .filter((item) => {
        const title = t(`categories.${item.productType}.title`).toLowerCase();
        const composition = item.rawComposition?.toLowerCase() || '';
        const matchesSearch = title.includes(searchQuery.toLowerCase()) || composition.includes(searchQuery.toLowerCase());

        if (filter === 'all') return matchesSearch;
        if (filter === 'hair') return matchesSearch && HAIR_PRODUCT_TYPE_IDS.has(item.productType);
        if (filter === 'face') return matchesSearch && FACE_PRODUCT_TYPE_IDS.has(item.productType);
        return matchesSearch;
      })
      .sort((a, b) => {
        switch (sortMode) {
          case 'oldest': return new Date(a.date).getTime() - new Date(b.date).getTime();
          case 'scoreDesc': return b.overallScore - a.overallScore;
          case 'scoreAsc': return a.overallScore - b.overallScore;
          case 'newest':
          default: return new Date(b.date).getTime() - new Date(a.date).getTime();
        }
      });
  }, [historyMeta, searchQuery, filter, sortMode, t]);

  const handleViewDetails = useCallback(async (id: string) => {
    await loadAnalysis(id);
    navigate(`/result/${id}`);
  }, [loadAnalysis, navigate]);

  const handleDelete = useCallback((id: string) => {
    if (window.confirm(t('history.deleteAnalysisMessage'))) {
      deleteAnalysis(id);
      addToast(t('history.deletedToast'), 'success');
      if (mode === 'compare' && sourceId === id) navigate('/history');
    }
  }, [deleteAnalysis, addToast, t, mode, sourceId, navigate]);

  return (
    <div className="flex-1 flex flex-col bg-background overflow-hidden">
      {/* Header */}
      <div className="px-5 pt-6 pb-4 bg-surface border-b border-border-main/50 shadow-sm">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <History size={22} className="text-primary" />
            </div>
            <div>
              <h1 className="font-serif font-bold text-[22px] text-text-primary leading-tight">{t("history.title")}</h1>
              <p className="text-[12px] text-text-tertiary">
                {formatAnalysesCount(historyMeta.length, profile.language)}
              </p>
            </div>
          </div>
          {historyMeta.length > 0 && (
            <button
              onClick={() => {
                if (window.confirm(t("history.clearConfirm"))) clearHistory();
              }}
              className="p-2 text-text-tertiary hover:text-status-danger transition-colors"
            >
              <Trash2 size={20} />
            </button>
          )}
        </div>

        {/* Search & Filter Bar */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" size={16} />
            <input
              type="text"
              placeholder={t("history.searchPlaceholder")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 bg-surface-secondary border border-transparent focus:border-primary/30 rounded-xl text-[14px] outline-none transition-all"
            />
          </div>
          <div className="flex bg-surface-secondary p-1 rounded-xl">
            {(['all', 'face', 'hair'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={clsx(
                  "px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all",
                  filter === f ? "bg-surface text-primary shadow-sm" : "text-text-tertiary"
                )}
              >
                {f === 'all' ? t('history.filterAll') : f === 'face' ? t('history.filterFace') : t('history.filterHair')}
              </button>
            ))}
          </div>
        </div>

        {historyMeta.length > 1 && (
          <div className="flex items-center gap-2 mt-3">
            <span className="text-[11px] text-text-tertiary">{t('history.sortLabel')}:</span>
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label={t('history.sortLabel')}
              className="text-[12px] font-semibold text-text-secondary bg-surface-secondary rounded-lg px-2 py-1.5 outline-none focus:ring-1 focus:ring-primary/30"
            >
              <option value="newest">{t('history.sortNewest')}</option>
              <option value="oldest">{t('history.sortOldest')}</option>
              <option value="scoreDesc">{t('history.sortScoreDesc')}</option>
              <option value="scoreAsc">{t('history.sortScoreAsc')}</option>
            </select>
          </div>
        )}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {filteredHistory.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full opacity-60">
            <Package size={48} className="text-text-tertiary mb-4" />
            <p className="text-[14px] font-medium text-text-secondary">{t("history.empty")}</p>
          </div>
        ) : (
          filteredHistory.map((item) => (
            <motion.div
              layout
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              key={item.id}
              className={clsx(
                "bg-surface p-4 rounded-2xl border transition-all active:scale-[0.99]",
                mode === 'compare' && sourceId === item.id
                  ? "border-primary ring-1 ring-primary/20 shadow-md"
                  : "border-border-main shadow-xs hover:border-primary/20"
              )}
            >
              <div className="flex justify-between items-start mb-3">
                <div className="min-w-0 flex-1 pr-3">
                  <h3 className="font-sans font-bold text-[16px] text-text-primary truncate">
                    {t(`categories.${item.productType}.title`)}
                  </h3>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[11px] font-bold text-text-tertiary px-1.5 py-0.5 bg-surface-secondary rounded">
                      {getProductTypeLabel(t, item.productType)}
                    </span>
                    <div className="flex items-center gap-1 text-[11px] text-text-tertiary">
                      <Calendar size={10} />
                      {new Date(item.date).toLocaleDateString(profile.language === 'ru' ? 'ru-RU' : 'en-US', { day: 'numeric', month: 'short' })}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className={clsx(
                    "w-10 h-10 rounded-xl flex flex-col items-center justify-center font-black text-[15px]",
                    item.overallScore >= 8 ? "bg-status-good/10 text-status-good" :
                    item.overallScore >= 5 ? "bg-status-warning/10 text-status-warning" :
                    "bg-status-danger/10 text-status-danger"
                  )}>
                    {item.overallScore}
                  </div>
                  <button
                    onClick={() => handleDelete(item.id)}
                    aria-label={t('history.deleteAriaLabel')}
                    className="p-2 text-text-tertiary hover:text-status-danger transition-colors"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>

              <div className="flex justify-between items-center pt-3 border-t border-border-main/50">
                <div className="flex gap-2">
                  {historyMeta.length >= 2 && (
                    <button
                      onClick={() => {
                        if (mode === 'compare' && sourceId) {
                          if (sourceId === item.id) {
                            navigate('/history'); // Deselect
                          } else {
                            navigate(`/compare?a=${sourceId}&b=${item.id}`);
                          }
                        } else {
                          navigate(`/history?mode=compare&source=${item.id}`);
                          addToast(t('history.compareSelectSecond'), 'info');
                        }
                      }}
                      className={clsx(
                        "h-8 px-3 rounded-lg flex items-center gap-1.5 text-[11px] font-bold transition-all border",
                        mode === 'compare' && sourceId === item.id
                          ? "bg-primary border-primary text-white"
                          : "bg-surface border-border-main text-text-primary hover:bg-surface-secondary"
                      )}
                    >
                      <Scale size={12} className={mode === 'compare' && sourceId === item.id ? "text-white" : "text-primary"} />
                      {mode === 'compare' && sourceId === item.id ? t('history.comparing') : t('history.compare')}
                    </button>
                  )}
                </div>
                <button
                  onClick={() => handleViewDetails(item.id)}
                  className="flex items-center gap-1 px-3 py-1.5 bg-primary/5 text-primary rounded-lg text-[12px] font-bold active:scale-95 transition-all"
                >
                  {t('history.details')}
                  <ChevronRight size={14} />
                </button>
              </div>
            </motion.div>
          ))
        )}
      </div>

      {/* Compare Mode Indicator */}
      <AnimatePresence>
        {mode === 'compare' && (
          <motion.div
            initial={{ y: 100 }}
            animate={{ y: 0 }}
            exit={{ y: 100 }}
            className="fixed bottom-20 left-4 right-4 bg-primary text-white p-4 rounded-2xl shadow-xl z-50 flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
                <Scale size={20} />
              </div>
              <div>
                <p className="text-[14px] font-bold">{t('history.compareActive')}</p>
                <p className="text-[11px] text-white/80">{t('history.comparePrompt')}</p>
              </div>
            </div>
            <button
              onClick={() => navigate('/history')}
              className="p-2 hover:bg-white/10 rounded-lg transition-colors"
            >
              <X size={20} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
