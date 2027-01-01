import React, { useState, useMemo, useCallback, useRef } from 'react';
import {
  Search,
  Trash2,
  Scale,
  Package,
  X,
  Undo2,
  Sun,
  Moon,
  MoreHorizontal,
  type LucideIcon,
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
import { useAnalyzeEntry } from '../hooks/useAnalyzeEntry';
import { CareArt } from '../components/care/CareArt';
import { IconButton, PrimaryButton, ScreenHeader } from '../components/ui';

const FACE_PRODUCT_TYPE_IDS = new Set(FACE_CATEGORIES.map((c) => c.id));
const HAIR_PRODUCT_TYPE_IDS = new Set(HAIR_CATEGORIES.map((c) => c.id));

type SortMode = 'newest' | 'oldest' | 'scoreDesc' | 'scoreAsc';

type DayGroup = 'groupToday' | 'groupYesterday' | 'groupThisWeek' | 'groupOlder';

const DAY_MS = 86_400_000;

/** Соседние записи одного периода собираются вместе, порядок списка не меняется. */
function groupByDay<T extends { date: string }>(items: T[]): { key: DayGroup; items: T[] }[] {
  const today = new Date().setHours(0, 0, 0, 0);
  const groups: { key: DayGroup; items: T[] }[] = [];
  for (const item of items) {
    const age = Math.round((today - new Date(item.date).setHours(0, 0, 0, 0)) / DAY_MS);
    const key: DayGroup =
      age <= 0
        ? 'groupToday'
        : age === 1
          ? 'groupYesterday'
          : age < 7
            ? 'groupThisWeek'
            : 'groupOlder';
    const last = groups.at(-1);
    if (last?.key === key) last.items.push(item);
    else groups.push({ key, items: [item] });
  }
  return groups;
}

function MenuRow({
  icon: Icon,
  danger = false,
  onClick,
  children,
}: {
  icon: LucideIcon;
  danger?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      data-no-press
      onClick={onClick}
      className={clsx(
        'hover:bg-surface-secondary flex min-h-11 w-full items-center gap-2.5 px-4 text-left text-[14px]',
        danger ? 'text-status-danger' : 'text-text-primary',
      )}
    >
      <Icon size={16} className="shrink-0" aria-hidden />
      <span>{children}</span>
    </button>
  );
}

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
  const { openAnalyzer } = useAnalyzeEntry();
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

  const comparing = mode === 'compare' && sourceId;
  const locale = profile.language === 'ru' ? 'ru-RU' : 'en-US';
  // По дате — с заголовками дней; при сортировке по оценке дни только мешали бы.
  const byDate = sortMode === 'newest' || sortMode === 'oldest';
  const groups = byDate
    ? groupByDay(filteredHistory)
    : filteredHistory.length > 0
      ? [{ key: null, items: filteredHistory }]
      : [];

  const openItem = (id: string) => {
    if (!comparing) void handleViewDetails(id);
    else if (sourceId === id) navigate('/history');
    else navigate(`/compare?a=${sourceId}&b=${id}`);
  };

  const menuAction = (action: () => void) => () => {
    setMenuOpenId(null);
    action();
  };

  return (
    <div className="bg-background scroll-stable flex min-h-0 flex-1 flex-col overflow-y-auto pb-8">
      <ScreenHeader
        title={t('history.title')}
        subtitle={
          historyMeta.length > 0
            ? formatAnalysesCount(historyMeta.length, profile.language)
            : undefined
        }
        actions={
          historyMeta.length > 0 && (
            <IconButton
              icon={Trash2}
              label={t('history.clearConfirm')}
              onClick={() => setConfirmClearOpen(true)}
            />
          )
        }
      />

      <div className="mx-auto w-full max-w-5xl px-5">
        {historyMeta.length > 0 && (
          <>
            <div className="relative">
              <Search
                className="text-text-tertiary absolute top-1/2 left-4 -translate-y-1/2"
                size={18}
                aria-hidden
              />
              <input
                type="text"
                placeholder={t('history.searchPlaceholder')}
                aria-label={t('history.searchPlaceholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-surface border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary h-12 w-full rounded-2xl border pr-4 pl-11 text-[16px] outline-none"
              />
            </div>
            <div className="mt-3 flex items-center gap-2">
              {(['all', 'face', 'hair'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className={clsx(
                    'min-h-10 rounded-full border px-4 text-[14px] font-medium',
                    filter === f
                      ? 'bg-primary border-primary text-text-on-primary'
                      : 'bg-surface border-border-main text-text-primary',
                  )}
                >
                  {f === 'all'
                    ? t('history.filterAll')
                    : f === 'face'
                      ? t('history.filterFace')
                      : t('history.filterHair')}
                </button>
              ))}
              {historyMeta.length > 1 && (
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  aria-label={t('history.sortLabel')}
                  className="text-text-secondary ml-auto min-h-10 min-w-0 bg-transparent text-right text-[13px] font-medium outline-none"
                >
                  <option value="newest">{t('history.sortNewest')}</option>
                  <option value="oldest">{t('history.sortOldest')}</option>
                  <option value="scoreDesc">{t('history.sortScoreDesc')}</option>
                  <option value="scoreAsc">{t('history.sortScoreAsc')}</option>
                </select>
              )}
            </div>
          </>
        )}

        {filteredHistory.length === 0 ? (
          <div className="flex flex-col items-center px-4 pt-8 pb-6 text-center">
            <CareArt className="w-60" />
            <p className="text-text-primary mt-5 text-[17px] font-semibold">
              {historyMeta.length > 0 ? t('history.notFound') : t('history.empty')}
            </p>
            {historyMeta.length === 0 && (
              <PrimaryButton className="mt-5 max-w-64" onClick={openAnalyzer}>
                {t('history.startAnalysis')}
              </PrimaryButton>
            )}
          </div>
        ) : (
          groups.map((group) => (
            <section key={group.key ?? 'all'} className="mt-5">
              {group.key && (
                <h2 className="text-text-secondary mb-2 text-[13px] font-semibold">
                  {t(`history.${group.key}`)}
                </h2>
              )}
              <ul className="space-y-2.5">
                {group.items.map((item) => {
                  const selected = comparing && sourceId === item.id;
                  return (
                    <li
                      key={item.id}
                      className={clsx(
                        'bg-surface relative flex items-center rounded-3xl border',
                        selected ? 'border-primary ring-primary/20 ring-2' : 'border-border-main',
                      )}
                    >
                      <button
                        type="button"
                        data-no-press
                        onClick={() => openItem(item.id)}
                        data-testid={`history-open-${item.id}`}
                        className="flex min-w-0 flex-1 items-center gap-3.5 py-3.5 pl-4 text-left"
                      >
                        <span
                          data-testid={`history-score-${item.id}`}
                          className={clsx(
                            'metric-value flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-[17px] font-bold',
                            item.scoreWithheld
                              ? 'bg-surface-secondary text-text-tertiary'
                              : SCORE_STATUS_CLASS[getScoreStatus(item.overallScore)],
                          )}
                          aria-label={
                            item.scoreWithheld ? t('narrative.verdictWithheld') : undefined
                          }
                        >
                          {item.scoreWithheld ? '—' : item.overallScore}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="text-text-primary line-clamp-2 text-[15px] leading-snug font-semibold">
                            {item.name || String(t(`categories.${item.productType}.title`))}
                          </span>
                          <span className="text-text-secondary mt-0.5 block truncate text-[13px]">
                            {getProductTypeLabel(t, item.productType)}
                            {' · '}
                            {new Date(item.date).toLocaleDateString(locale, {
                              day: 'numeric',
                              month: 'short',
                            })}
                          </span>
                          {item.algorithmVerdict && (
                            <span className="text-text-tertiary mt-0.5 line-clamp-1 text-[12px]">
                              {item.algorithmVerdict}
                            </span>
                          )}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMenuOpenId(menuOpenId === item.id ? null : item.id)}
                        aria-label={t('history.more')}
                        aria-expanded={menuOpenId === item.id}
                        data-testid={`history-more-${item.id}`}
                        className="text-text-tertiary mr-1 flex h-12 w-11 shrink-0 items-center justify-center rounded-full"
                      >
                        <MoreHorizontal size={20} aria-hidden />
                      </button>
                      {menuOpenId === item.id && (
                        <>
                          <div
                            className="fixed inset-0 z-10"
                            onClick={() => setMenuOpenId(null)}
                            aria-hidden
                          />
                          <div className="bg-surface border-border-main absolute top-14 right-2 z-20 w-60 overflow-hidden rounded-2xl border py-1 shadow-xl">
                            {historyMeta.length >= 2 && (
                              <MenuRow
                                icon={Scale}
                                onClick={menuAction(() => {
                                  navigate(`/history?mode=compare&source=${item.id}`);
                                  addToast(t('history.compareSelectSecond'), 'info');
                                })}
                              >
                                {t('history.compare')}
                              </MenuRow>
                            )}
                            <MenuRow
                              icon={Sun}
                              onClick={menuAction(() => void handleAddToBag(item.id, 'am'))}
                            >
                              {t('history.addToBag')} · {t('cosmeticBag.tabAm')}
                            </MenuRow>
                            <MenuRow
                              icon={Moon}
                              onClick={menuAction(() => void handleAddToBag(item.id, 'pm'))}
                            >
                              {t('history.addToBag')} · {t('cosmeticBag.tabPm')}
                            </MenuRow>
                            <MenuRow
                              icon={Package}
                              onClick={menuAction(() => void handleAddToBag(item.id, 'shelf'))}
                            >
                              {t('cosmeticBag.addProduct.destShelf')}
                            </MenuRow>
                            <MenuRow
                              icon={Trash2}
                              danger
                              onClick={menuAction(() => void handleDelete(item.id))}
                            >
                              {t('history.delete')}
                            </MenuRow>
                          </div>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}

        <p
          className="text-text-tertiary mt-6 text-[12px] leading-relaxed"
          data-testid="history-retention-policy"
        >
          {t('history.storagePolicy')}
        </p>
      </div>

      {/* Compare Mode Indicator */}
      <AnimatePresence>
        {mode === 'compare' && (
          <motion.div
            initial={{ y: 100 }}
            animate={{ y: 0 }}
            exit={{ y: 100 }}
            className="bg-primary text-text-on-primary pb-safe-4 fixed right-4 bottom-[calc(var(--tabbar-h)+10px)] left-4 z-50 flex items-center justify-between gap-3 rounded-2xl px-4 pt-4 shadow-xl"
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
            className="bg-surface border-border-main pb-safe-3 fixed right-4 bottom-[calc(var(--tabbar-h)+10px)] left-4 z-50 flex items-center justify-between gap-2 rounded-2xl border px-3 pt-3 shadow-xl"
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
