import React, { useState, useMemo, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  Search,
  Trash2,
  ChevronRight,
  Calendar,
  Scale,
  History,
  Package,
  X,
  Undo2,
  Sun,
  Moon,
  MoreHorizontal,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAppStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { useTranslation } from '../i18n';
import { clsx } from 'clsx';
import {
  formatAnalysesCount,
  getProductTypeLabel,
  normalizeBagProductType,
} from '../utils/translationUtils';
import { motion, AnimatePresence } from 'motion/react';
import { FACE_CATEGORIES, HAIR_CATEGORIES } from '../constants/categories';
import { getScoreStatus, SCORE_STATUS_CLASS } from '../services/narrative/bands';
import { allBagItems, findBagDuplicate } from '../services/bagIdentity';
import { ConfirmModal } from '../components/common/ConfirmModal';

const FACE_PRODUCT_TYPE_IDS = new Set(FACE_CATEGORIES.map((c) => c.id));
const HAIR_PRODUCT_TYPE_IDS = new Set(HAIR_CATEGORIES.map((c) => c.id));

type SortMode = 'newest' | 'oldest' | 'scoreDesc' | 'scoreAsc';

export function HistoryScreen() {
  const {
    historyMeta,
    clearHistory,
    deleteAnalysis,
    loadAnalysis,
    saveAnalysis,
    addToCosmeticBag,
    profile,
    addToast,
  } = useAppStore(
    useShallow((s) => ({
      historyMeta: s.historyMeta,
      clearHistory: s.clearHistory,
      deleteAnalysis: s.deleteAnalysis,
      loadAnalysis: s.loadAnalysis,
      saveAnalysis: s.saveAnalysis,
      addToCosmeticBag: s.addToCosmeticBag,
      profile: s.profile,
      addToast: s.addToast,
    })),
  );
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const mode = searchParams.get('mode');
  const sourceId = searchParams.get('source');

  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'face' | 'hair'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  /* Undo-удаление вместо window.confirm: запись можно вернуть 6 секунд. */
  const [undoRecord, setUndoRecord] = useState<import('../types').AnalysisResult | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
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
            if ((a.scoreWithheld === true) !== (b.scoreWithheld === true))
              return a.scoreWithheld ? 1 : -1;
            return b.overallScore - a.overallScore;
          case 'scoreAsc':
            if ((a.scoreWithheld === true) !== (b.scoreWithheld === true))
              return a.scoreWithheld ? 1 : -1;
            return a.overallScore - b.overallScore;
          case 'newest':
          default:
            return new Date(b.date).getTime() - new Date(a.date).getTime();
        }
      });
  }, [historyMeta, searchQuery, filter, sortMode, t]);

  const handleViewDetails = useCallback(
    async (id: string) => {
      const record = await loadAnalysis(id);
      // Записи может не быть в IndexedDB (удалена/pruned) — не уходим в пустой экран.
      if (record?.id === id) {
        navigate(`/result/${id}`);
      } else {
        addToast(t('result.notFoundAnalysis'), 'warning');
      }
    },
    [loadAnalysis, navigate, addToast, t],
  );

  const handleDelete = useCallback(
    async (id: string) => {
      // Сохраняем полную запись до удаления, чтобы показать «Вернуть».
      const record = await loadAnalysis(id);
      const deleted = await deleteAnalysis(id);
      if (!deleted) return;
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

  const handleUndo = useCallback(async () => {
    if (!undoRecord) return;
    const restored = await saveAnalysis(undoRecord);
    if (!restored) return;
    setUndoRecord(null);
    if (undoTimer.current) clearTimeout(undoTimer.current);
  }, [undoRecord, saveAnalysis]);

  /* «В косметичку» прямо из истории: одним кликом в утро / вечер / на полку. */
  const handleAddToBag = useCallback(
    async (id: string, dest: 'am' | 'pm' | 'shelf') => {
      const analysis = await loadAnalysis(id);
      if (!analysis) {
        addToast(t('result.notFoundAnalysis'), 'warning');
        return;
      }
      const productType = normalizeBagProductType(analysis.productType);
      const duplicate = findBagDuplicate(allBagItems(useAppStore.getState()), {
        rawComposition: analysis.rawComposition,
        productType,
      });
      if (duplicate) {
        addToast(t('match.detail.inBag'), 'info');
        return;
      }
      addToCosmeticBag({
        id: crypto.randomUUID(),
        name: analysis.productName ?? String(t(`categories.${analysis.productType}.title`)),
        productType,
        ingredients: analysis.ingredients,
        rawComposition: analysis.rawComposition,
        isFromCatalog: false,
        compositionComplete: true,
        addedAt: new Date().toISOString(),
        timeOfDay: dest,
      });
      addToast(t('history.addedToBagToast'), 'success');
    },
    [loadAnalysis, addToCosmeticBag, addToast, t],
  );

  return (
    <div className="bg-background flex flex-1 flex-col overflow-hidden">
      {/* Header */}
      <div className="bg-surface border-border-main/50 pt-safe-4 border-b px-4 pb-4 shadow-sm sm:px-5">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
              aria-label={String(t('common.back'))}
              data-testid="history-back-btn"
              className="text-text-primary hover:bg-surface-secondary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors"
            >
              <ArrowLeft size={20} />
            </button>
            <div className="bg-primary/10 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
              <History size={20} className="text-primary" />
            </div>
            <div>
              <h1 className="heading-ui text-text-primary text-[20px] leading-tight">
                {t('history.title')}
              </h1>
              <p className="text-text-tertiary text-[12px]">
                {formatAnalysesCount(historyMeta.length, profile.language)}
              </p>
            </div>
          </div>
          {historyMeta.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              aria-label={t('history.clearConfirm')}
              className="text-text-tertiary hover:text-status-danger p-2 transition-colors"
            >
              <Trash2 size={20} />
            </button>
          )}
        </div>

        {/* Search & Filter Bar */}
        <div className="flex flex-col gap-2 min-[420px]:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search
              className="text-text-tertiary absolute top-1/2 left-3 -translate-y-1/2"
              size={16}
            />
            <input
              type="text"
              placeholder={t('history.searchPlaceholder')}
              aria-label={t('history.searchPlaceholder')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-surface-secondary text-text-primary placeholder:text-text-tertiary focus:border-primary/30 w-full rounded-xl border border-transparent py-2.5 pr-4 pl-9 text-[14px] transition-all outline-none"
            />
          </div>
          <div className="bg-surface-secondary flex shrink-0 rounded-xl p-1">
            {(['all', 'face', 'hair'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={clsx(
                  'min-h-9 flex-1 rounded-lg px-3 py-1.5 text-[11px] font-bold transition-all min-[420px]:flex-initial',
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

      <div className="px-4 pt-3">
        <p
          className="bg-surface-secondary text-text-secondary rounded-xl px-3 py-2 text-[11px] leading-relaxed"
          data-testid="history-retention-policy"
        >
          {t('history.storagePolicy')}
        </p>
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
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="text-text-primary truncate font-sans text-[16px] font-bold">
                    {item.name || String(t(`categories.${item.productType}.title`))}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="text-text-tertiary bg-surface-secondary rounded px-1.5 py-0.5 text-[11px] font-bold">
                      {getProductTypeLabel(t, item.productType)}
                    </span>
                    <span className="text-text-tertiary flex items-center gap-1 text-[11px]">
                      <Calendar size={10} />
                      {new Date(item.date).toLocaleDateString(
                        profile.language === 'ru' ? 'ru-RU' : 'en-US',
                        { day: 'numeric', month: 'short' },
                      )}
                    </span>
                  </div>
                  <p className="text-text-secondary mt-2 line-clamp-1 text-[12px]">
                    {item.algorithmVerdict || t('history.noVerdict')}
                  </p>
                </div>
                <div
                  data-testid={`history-score-${item.id}`}
                  className={clsx(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[15px] font-black',
                    item.scoreWithheld
                      ? 'bg-surface-secondary text-text-tertiary'
                      : SCORE_STATUS_CLASS[getScoreStatus(item.overallScore)],
                  )}
                  aria-label={item.scoreWithheld ? t('narrative.verdictWithheld') : undefined}
                >
                  {item.scoreWithheld ? '—' : item.overallScore}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  onClick={() => handleViewDetails(item.id)}
                  data-testid={`history-open-${item.id}`}
                  className="bg-primary text-text-on-primary flex min-h-11 min-w-[110px] flex-1 items-center justify-center gap-1 rounded-xl px-3 text-[12px] font-bold whitespace-nowrap transition-all active:scale-95"
                >
                  {t('history.open')}
                  <ChevronRight size={14} />
                </button>
                {historyMeta.length >= 2 && (
                  <button
                    onClick={() => {
                      if (mode === 'compare' && sourceId) {
                        if (sourceId === item.id) navigate('/history');
                        else navigate(`/compare?a=${sourceId}&b=${item.id}`);
                      } else {
                        navigate(`/history?mode=compare&source=${item.id}`);
                        addToast(t('history.compareSelectSecond'), 'info');
                      }
                    }}
                    className={clsx(
                      'flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-[11px] font-bold transition-all',
                      mode === 'compare' && sourceId === item.id
                        ? 'bg-primary border-primary text-text-on-primary'
                        : 'bg-surface border-border-main text-text-primary hover:bg-surface-secondary',
                    )}
                  >
                    <Scale size={12} />
                    {mode === 'compare' && sourceId === item.id
                      ? t('history.comparing')
                      : t('history.compare')}
                  </button>
                )}
                <div className="relative">
                  <button
                    onClick={() => setMenuOpenId(menuOpenId === item.id ? null : item.id)}
                    aria-label={t('history.more')}
                    aria-expanded={menuOpenId === item.id}
                    data-testid={`history-more-${item.id}`}
                    className="border-border-main text-text-secondary flex h-11 w-11 items-center justify-center rounded-xl border"
                  >
                    <MoreHorizontal size={17} />
                  </button>
                  {menuOpenId === item.id && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setMenuOpenId(null)} />
                      <div className="bg-surface border-border-main absolute top-12 right-0 z-20 w-52 rounded-xl border py-1 shadow-xl">
                        <button
                          onClick={() => {
                            setMenuOpenId(null);
                            void handleAddToBag(item.id, 'am');
                          }}
                          className="text-text-secondary hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px]"
                        >
                          <Sun size={14} /> {t('history.addToBag')} · {t('cosmeticBag.tabAm')}
                        </button>
                        <button
                          onClick={() => {
                            setMenuOpenId(null);
                            void handleAddToBag(item.id, 'pm');
                          }}
                          className="text-text-secondary hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px]"
                        >
                          <Moon size={14} /> {t('history.addToBag')} · {t('cosmeticBag.tabPm')}
                        </button>
                        <button
                          onClick={() => {
                            setMenuOpenId(null);
                            void handleAddToBag(item.id, 'shelf');
                          }}
                          className="text-text-secondary hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px]"
                        >
                          <Package size={14} /> {t('cosmeticBag.addProduct.destShelf')}
                        </button>
                        <div className="border-border-light my-1 border-t" />
                        <button
                          onClick={() => {
                            setMenuOpenId(null);
                            void handleDelete(item.id);
                          }}
                          className="text-status-danger hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px]"
                        >
                          <Trash2 size={14} /> {t('history.delete')}
                        </button>
                      </div>
                    </>
                  )}
                </div>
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
            className="bg-primary text-text-on-primary pb-safe-4 fixed right-4 bottom-22 left-4 z-50 flex items-center justify-between gap-3 rounded-2xl px-4 pt-4 shadow-xl"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="bg-text-on-primary/15 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                <Scale size={20} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[14px] font-bold">{t('history.compareActive')}</p>
                <p className="text-text-on-primary/80 truncate text-[11px]">
                  {t('history.comparePrompt')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/history')}
              aria-label={String(t('common.close'))}
              className="hover:bg-text-on-primary/10 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors"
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
            className="bg-surface border-border-main pb-safe-3 fixed right-4 bottom-22 left-4 z-50 flex items-center justify-between gap-2 rounded-2xl border px-3 pt-3 shadow-xl"
          >
            <p className="text-text-secondary text-[13px]">{t('history.deletedToast')}</p>
            <button
              onClick={() => void handleUndo()}
              className="text-primary hover:bg-primary/10 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-bold transition-colors"
            >
              <Undo2 size={14} />
              {t('history.undoBtn')}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmModal
        isOpen={confirmClearOpen}
        title={t('history.clearConfirmTitle')}
        message={t('history.clearConfirm')}
        confirmText={t('history.clearConfirmButton')}
        cancelText={t('common.cancel')}
        isDestructive
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          setConfirmClearOpen(false);
          void clearHistory();
        }}
      />
    </div>
  );
}
