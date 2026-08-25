import React, { useState, useMemo, useCallback, useRef } from 'react';
import { Search, Trash2, ChevronRight, Calendar, Scale, History, Package, X, Sparkles, Undo2, Sun, Moon } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { clsx } from 'clsx';
import { formatAnalysesCount, getProductTypeLabel, normalizeBagProductType } from '../utils/translationUtils';
import { motion, AnimatePresence } from 'framer-motion';
import { FACE_CATEGORIES, HAIR_CATEGORIES } from '../constants/categories';

const FACE_PRODUCT_TYPE_IDS = new Set(FACE_CATEGORIES.map((c) => c.id));
const HAIR_PRODUCT_TYPE_IDS = new Set(HAIR_CATEGORIES.map((c) => c.id));

type SortMode = 'newest' | 'oldest' | 'scoreDesc' | 'scoreAsc';

export function HistoryScreen() {
  const { historyMeta, clearHistory, deleteAnalysis, loadAnalysis, saveAnalysis, addToCosmeticBag, profile, addToast } =
    useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const mode = searchParams.get('mode');
  const sourceId = searchParams.get('source');

  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'face' | 'hair'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  /* Undo-удаление вместо window.confirm: запись можно вернуть 6 секунд. */
  const [undoRecord, setUndoRecord] = useState<import('../types').AnalysisResult | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const filteredHistory = useMemo(() => {
    return historyMeta
      .filter((item) => {
        const title = t(`categories.${item.productType}.title`).toLowerCase();
        const name = (item.name ?? '').toLowerCase();
        const composition = item.rawComposition?.toLowerCase() || '';
        const matchesSearch =
          title.includes(searchQuery.toLowerCase()) ||
          name.includes(searchQuery.toLowerCase()) ||
          composition.includes(searchQuery.toLowerCase());

        if (filter === 'all') return matchesSearch;
        if (filter === 'hair') return matchesSearch && HAIR_PRODUCT_TYPE_IDS.has(item.productType);
        if (filter === 'face') return matchesSearch && FACE_PRODUCT_TYPE_IDS.has(item.productType);
        return matchesSearch;
      })
      .sort((a, b) => {
        switch (sortMode) {
          case 'oldest':
            return new Date(a.date).getTime() - new Date(b.date).getTime();
          case 'scoreDesc':
            return b.overallScore - a.overallScore;
          case 'scoreAsc':
            return a.overallScore - b.overallScore;
          case 'newest':
          default:
            return new Date(b.date).getTime() - new Date(a.date).getTime();
        }
      });
  }, [historyMeta, searchQuery, filter, sortMode, t]);

  const handleViewDetails = useCallback(
    async (id: string) => {
      await loadAnalysis(id);
      navigate(`/result/${id}`);
    },
    [loadAnalysis, navigate],
  );

  const handleDelete = useCallback(
    async (id: string) => {
      // Сохраняем полную запись до удаления, чтобы показать «Вернуть».
      await loadAnalysis(id);
      const record = useAppStore.getState().currentAnalysis;
      deleteAnalysis(id);
      addToast(t('history.deletedToast'), 'success');
      if (record) {
        setUndoRecord(record);
        if (undoTimer.current) clearTimeout(undoTimer.current);
        undoTimer.current = setTimeout(() => setUndoRecord(null), 6000);
      }
      if (mode === 'compare' && sourceId === id) navigate('/history');
    },
    [deleteAnalysis, loadAnalysis, addToast, mode, sourceId, navigate, t],
  );

  const handleUndo = useCallback(() => {
    if (!undoRecord) return;
    saveAnalysis(undoRecord);
    setUndoRecord(null);
    if (undoTimer.current) clearTimeout(undoTimer.current);
  }, [undoRecord, saveAnalysis]);

  /* «В косметичку» прямо из истории: одним кликом в утро / вечер / на полку. */
  const handleAddToBag = useCallback(
    async (id: string, dest: 'am' | 'pm' | 'shelf') => {
      await loadAnalysis(id);
      const analysis = useAppStore.getState().currentAnalysis;
      if (!analysis) return;
      addToCosmeticBag({
        id: crypto.randomUUID(),
        name:
          analysis.productName ?? String(t(`categories.${analysis.productType}.title`)),
        productType: normalizeBagProductType(analysis.productType),
        ingredients: analysis.ingredients,
        rawComposition: analysis.rawComposition,
        isFromCatalog: false,
        addedAt: new Date().toISOString(),
        timeOfDay: dest,
      });
      addToast(t('history.addedToBagToast'), 'success');
    },
    [loadAnalysis, addToCosmeticBag, addToast, t],
  );

  const handleAskExpert = useCallback(
    (name: string) => {
      navigate('/spirit', { state: { prefill: String(t('expert.prefillProduct', { name })) } });
    },
    [navigate, t],
  );

  return (
    <div className="bg-background flex flex-1 flex-col overflow-hidden">
      {/* Header */}
      <div className="bg-surface border-border-main/50 border-b px-5 pt-6 pb-4 shadow-sm">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-primary/10 flex h-10 w-10 items-center justify-center rounded-xl">
              <History size={22} className="text-primary" />
            </div>
            <div>
              <h1 className="text-text-primary font-serif text-[22px] leading-tight font-bold">
                {t('history.title')}
              </h1>
              <p className="text-text-tertiary text-[12px]">
                {formatAnalysesCount(historyMeta.length, profile.language)}
              </p>
            </div>
          </div>
          {historyMeta.length > 0 && (
            <button
              onClick={() => {
                if (window.confirm(t('history.clearConfirm'))) clearHistory();
              }}
              className="text-text-tertiary hover:text-status-danger p-2 transition-colors"
            >
              <Trash2 size={20} />
            </button>
          )}
        </div>

        {/* Search & Filter Bar */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search
              className="text-text-tertiary absolute top-1/2 left-3 -translate-y-1/2"
              size={16}
            />
            <input
              type="text"
              placeholder={t('history.searchPlaceholder')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-surface-secondary focus:border-primary/30 w-full rounded-xl border border-transparent py-2.5 pr-4 pl-9 text-[14px] transition-all outline-none"
            />
          </div>
          <div className="bg-surface-secondary flex rounded-xl p-1">
            {(['all', 'face', 'hair'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={clsx(
                  'rounded-lg px-3 py-1.5 text-[11px] font-bold transition-all',
                  filter === f ? 'bg-surface text-primary shadow-sm' : 'text-text-tertiary',
                )}
              >
                {f === 'all'
                  ? t('history.filterAll')
                  : f === 'face'
                    ? t('history.filterFace')
                    : t('history.filterHair')}
              </button>
            ))}
          </div>
        </div>

        {historyMeta.length > 1 && (
          <div className="mt-3 flex items-center gap-2">
            <span className="text-text-tertiary text-[11px]">{t('history.sortLabel')}:</span>
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label={t('history.sortLabel')}
              className="text-text-secondary bg-surface-secondary focus:ring-primary/30 rounded-lg px-2 py-1.5 text-[12px] font-semibold outline-none focus:ring-1"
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
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 pb-28">
        {filteredHistory.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center opacity-60">
            <Package size={48} className="text-text-tertiary mb-4" />
            <p className="text-text-secondary text-[14px] font-medium">{t('history.empty')}</p>
          </div>
        ) : (
          filteredHistory.map((item) => (
            <motion.div
              layout
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              key={item.id}
              className={clsx(
                'bg-surface rounded-2xl border p-4 transition-all active:scale-[0.99]',
                mode === 'compare' && sourceId === item.id
                  ? 'border-primary ring-primary/20 shadow-md ring-1'
                  : 'border-border-main hover:border-primary/20 shadow-xs',
              )}
            >
              <div className="mb-3 flex items-start justify-between">
                <div className="min-w-0 flex-1 pr-3">
                  <h3 className="text-text-primary truncate font-sans text-[16px] font-bold">
                    {item.name || String(t(`categories.${item.productType}.title`))}
                  </h3>
                  {/* INCI-сниппет отличает одинаковые «Сыворотки» (audit U3). */}
                  {item.rawComposition ? (
                    <p className="text-text-tertiary mt-0.5 truncate text-[11px]">
                      {item.rawComposition}
                    </p>
                  ) : null}
                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-text-tertiary bg-surface-secondary rounded px-1.5 py-0.5 text-[11px] font-bold">
                      {getProductTypeLabel(t, item.productType)}
                    </span>
                    <div className="text-text-tertiary flex items-center gap-1 text-[11px]">
                      <Calendar size={10} />
                      {new Date(item.date).toLocaleDateString(
                        profile.language === 'ru' ? 'ru-RU' : 'en-US',
                        { day: 'numeric', month: 'short' },
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div
                    className={clsx(
                      'flex h-10 w-10 flex-col items-center justify-center rounded-xl text-[15px] font-black',
                      item.overallScore >= 8
                        ? 'bg-status-good/10 text-status-good'
                        : item.overallScore >= 5
                          ? 'bg-status-warning/10 text-status-warning'
                          : 'bg-status-danger/10 text-status-danger',
                    )}
                  >
                    {item.overallScore}
                  </div>
                  <button
                    onClick={() => handleDelete(item.id)}
                    aria-label={t('history.deleteAriaLabel')}
                    className="text-text-tertiary hover:text-status-danger p-2 transition-colors"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>

              <div className="border-border-main/50 flex items-center justify-between border-t pt-3">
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
                        'flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[11px] font-bold transition-all',
                        mode === 'compare' && sourceId === item.id
                          ? 'bg-primary border-primary text-white'
                          : 'bg-surface border-border-main text-text-primary hover:bg-surface-secondary',
                      )}
                    >
                      <Scale
                        size={12}
                        className={
                          mode === 'compare' && sourceId === item.id ? 'text-white' : 'text-primary'
                        }
                      />
                      {mode === 'compare' && sourceId === item.id
                        ? t('history.comparing')
                        : t('history.compare')}
                    </button>
                  )}
                  <div
                    data-testid="history-add-to-bag"
                    className="flex items-center gap-1"
                    title={String(t('history.addToBag'))}
                  >
                    <button
                      onClick={() => handleAddToBag(item.id, 'am')}
                      aria-label={`${t('history.addToBag')} → ${t('cosmeticBag.tabAm')}`}
                      className="text-text-tertiary hover:text-amber-600 hover:bg-amber-50 rounded-md p-1.5 transition-colors"
                    >
                      <Sun size={13} />
                    </button>
                    <button
                      onClick={() => handleAddToBag(item.id, 'pm')}
                      aria-label={`${t('history.addToBag')} → ${t('cosmeticBag.tabPm')}`}
                      className="text-text-tertiary hover:text-indigo-600 hover:bg-indigo-50 rounded-md p-1.5 transition-colors"
                    >
                      <Moon size={13} />
                    </button>
                    <button
                      onClick={() => handleAddToBag(item.id, 'shelf')}
                      aria-label={`${t('history.addToBag')} → ${t('cosmeticBag.addProduct.destShelf')}`}
                      className="text-text-tertiary hover:text-primary hover:bg-primary/10 rounded-md p-1.5 transition-colors"
                    >
                      <Package size={13} />
                    </button>
                  </div>
                  <button
                    data-testid="history-ask-expert"
                    onClick={() =>
                      handleAskExpert(
                        item.name || String(t(`categories.${item.productType}.title`)),
                      )
                    }
                    aria-label={String(t('cosmeticBag.menuAskExpert'))}
                    title={String(t('cosmeticBag.menuAskExpert'))}
                    className="border-border-main text-text-secondary hover:border-primary hover:text-primary flex h-8 w-8 items-center justify-center rounded-lg border transition-all"
                  >
                    <Sparkles size={12} />
                  </button>
                </div>
                <button
                  onClick={() => handleViewDetails(item.id)}
                  className="bg-primary/5 text-primary flex items-center gap-1 rounded-lg px-3 py-1.5 text-[12px] font-bold transition-all active:scale-95"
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
            className="bg-primary fixed right-4 bottom-20 left-4 z-50 flex items-center justify-between rounded-2xl p-4 text-white shadow-xl"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20">
                <Scale size={20} />
              </div>
              <div>
                <p className="text-[14px] font-bold">{t('history.compareActive')}</p>
                <p className="text-[11px] text-white/80">{t('history.comparePrompt')}</p>
              </div>
            </div>
            <button
              onClick={() => navigate('/history')}
              className="rounded-lg p-2 transition-colors hover:bg-white/10"
            >
              <X size={20} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Undo-бар удаления: вместо блокирующего confirm. */}
      <AnimatePresence>
        {undoRecord && (
          <motion.div
            initial={{ y: 100 }}
            animate={{ y: 0 }}
            exit={{ y: 100 }}
            data-testid="history-undo-bar"
            className="bg-surface border-border-main fixed right-4 bottom-20 left-4 z-50 flex items-center justify-between rounded-2xl border p-3 shadow-xl"
          >
            <p className="text-text-secondary text-[13px]">{t('history.deletedToast')}</p>
            <button
              onClick={handleUndo}
              className="text-primary hover:bg-primary/10 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-bold transition-colors"
            >
              <Undo2 size={14} />
              {t('history.undoBtn')}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
