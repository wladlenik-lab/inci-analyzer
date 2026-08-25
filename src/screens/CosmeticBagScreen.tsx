import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../store';
import { useTranslation, Language } from '../i18n';
import {
  Plus,
  Package,
  MoreHorizontal,
  Edit3,
  Clock,
  Sparkles,
  Archive,
  ArchiveRestore,
  Trash2,
  Sun,
  Moon,
  Target,
  Crown,
  ClipboardCheck,
} from 'lucide-react';
import type { CosmeticBagItem, RoutineType } from '../types';
import {
  RoutineBoard,
  AddProductModal as AddProductModalComponent,
  EditProductModal,
  EditSlotModal,
  RoutineWizard,
  WeeklyPlan,
  ScenarioSwitcher,
  PlanMessages,
  BagAuditModal,
  SlotFillModal,
} from '../components/routine';
import type { SlotActions, MissingSlotActions } from '../components/routine';
import type { PlanSlot } from '../services/routine';
import { GuestPrompt } from '../components/auth/GuestPrompt';
import { getProductTypeLabel } from '../utils/translationUtils';
import { compareByLadder, isOccasionalType, isHairType } from '../data/goalSynergy';
import { useRoutinePlan } from '../hooks/useRoutinePlan';

type TabId = 'am' | 'pm' | 'products';

/* ── Empty-state helpers for the AM/PM tabs ── */
function EmptyAM({
  onAdd,
  onWizard,
  lang,
}: {
  onAdd: () => void;
  onWizard: () => void;
  lang: Language;
}) {
  const { t } = useTranslation(lang);
  return (
    <div className="flex flex-col items-center justify-center px-5 py-8" data-testid="bag-empty-am">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50">
        <Sun size={28} className="text-amber-400" />
      </div>
      <h3 className="text-text-primary font-sans text-[18px] font-bold">
        {t('cosmeticBag.emptyAmTitle')}
      </h3>
      <p className="text-text-secondary mt-2 max-w-70 text-center text-[13px] leading-relaxed">
        {t('cosmeticBag.emptyAmDesc')}
      </p>
      <p className="text-text-tertiary mt-4 max-w-70 text-center text-[12px]">
        {t('cosmeticBag.emptyAmSpfNote')}
      </p>
      <button
        onClick={onAdd}
        className="bg-primary hover:bg-primary-dark mt-6 flex items-center gap-2 rounded-xl px-6 py-3 font-medium text-white transition-colors"
      >
        <Plus size={18} /> {t('cosmeticBag.addProductBtn')}
      </button>
      <button
        onClick={onWizard}
        className="border-border-main text-text-secondary hover:bg-surface-secondary mt-2 flex items-center gap-2 rounded-xl border px-6 py-2.5 text-[13px] font-medium transition-colors"
      >
        <Sparkles size={14} /> {t('cosmeticBag.pickRoutine')}
      </button>
    </div>
  );
}

function EmptyPM({
  onAdd,
  onWizard,
  lang,
}: {
  onAdd: () => void;
  onWizard: () => void;
  lang: Language;
}) {
  const { t } = useTranslation(lang);
  return (
    <div className="flex flex-col items-center justify-center px-5 py-8" data-testid="bag-empty-pm">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50">
        <Moon size={28} className="text-indigo-400" />
      </div>
      <h3 className="text-text-primary font-sans text-[18px] font-bold">
        {t('cosmeticBag.emptyPmTitle')}
      </h3>
      <p className="text-text-secondary mt-2 max-w-70 text-center text-[13px] leading-relaxed">
        {t('cosmeticBag.emptyPmDesc')}
      </p>
      <p className="text-text-tertiary mt-4 max-w-70 text-center text-[12px]">
        {t('cosmeticBag.emptyPmNote')}
      </p>
      <button
        onClick={onAdd}
        className="bg-primary hover:bg-primary-dark mt-6 flex items-center gap-2 rounded-xl px-6 py-3 font-medium text-white transition-colors"
      >
        <Plus size={18} /> {t('cosmeticBag.addProductBtn')}
      </button>
      <button
        onClick={onWizard}
        className="border-border-main text-text-secondary hover:bg-surface-secondary mt-2 flex items-center gap-2 rounded-xl border px-6 py-2.5 text-[13px] font-medium transition-colors"
      >
        <Sparkles size={14} /> {t('cosmeticBag.pickRoutine')}
      </button>
    </div>
  );
}

/* ── Single product row for "All products" tab ── */
function ProductRow({
  item,
  onEdit,
  onArchive,
  onUnarchive,
  onMove,
  onAsk,
  lang,
}: {
  item: CosmeticBagItem;
  onEdit: (i: CosmeticBagItem) => void;
  onArchive: (id: string) => void;
  onUnarchive: (id: string) => void;
  onMove: (id: string, to: 'am' | 'pm' | 'both') => void;
  onAsk: (i: CosmeticBagItem) => void;
  lang: Language;
}) {
  const { t } = useTranslation(lang);
  const locale = lang === 'en' ? 'en-GB' : 'ru-RU';
  const [menuOpen, setMenuOpen] = useState(false);
  const badge = {
    am: { label: t('cosmeticBag.badgeAm'), cls: 'bg-amber-50 text-amber-700' },
    pm: { label: t('cosmeticBag.badgePm'), cls: 'bg-indigo-50 text-indigo-700' },
    both: { label: t('cosmeticBag.badgeBoth'), cls: 'bg-green-50 text-green-700' },
    shelf: { label: t('cosmeticBag.badgeShelf'), cls: 'bg-gray-50 text-gray-500' },
  }[item.timeOfDay];

  const dotColor =
    item.timeOfDay === 'am'
      ? 'bg-amber-400'
      : item.timeOfDay === 'pm'
        ? 'bg-indigo-400'
        : item.timeOfDay === 'both'
          ? 'bg-green-400'
          : 'bg-gray-300';

  const addedAtText = item.addedAt
    ? new Date(item.addedAt).toLocaleDateString(locale, { day: 'numeric', month: 'short' })
    : '';
  const expiryDateFormatted = item.expiryDate
    ? new Date(item.expiryDate).toLocaleDateString(locale, {
        day: 'numeric',
        month: 'short',
        year: '2-digit',
      })
    : '';
  const expiryText = expiryDateFormatted
    ? String(t('cosmeticBag.expiryDate')).replace('{{date}}', expiryDateFormatted)
    : '';
  const isExpired = item.expiryDate ? new Date(item.expiryDate) < new Date() : false;

  return (
    <div className="relative" data-testid="item-row">
      <div
        className={`bg-surface hover:border-primary/40 flex items-center gap-3 rounded-xl border p-3 transition-colors ${item.archived ? 'border-border-light opacity-60' : 'border-border-main'}`}
      >
        <div className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
        <div className="min-w-0 flex-1">
          <p className="text-text-primary truncate text-[14px] font-medium">{item.name}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <span className="text-text-tertiary text-[11px]">
              {getProductTypeLabel(t, item.productType)}
            </span>
            <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-medium ${badge.cls}`}>
              {badge.label}
            </span>
            {item.isPlaceholder && (
              <span className="text-text-tertiary text-[11px] italic">
                {t('cosmeticBag.badgePlaceholder')}
              </span>
            )}
            {item.archived && (
              <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-500">
                {t('cosmeticBag.badgeArchive')}
              </span>
            )}
            {isExpired && (
              <span className="text-status-danger rounded-full bg-red-50 px-1.5 py-0.5 text-[11px] font-medium">
                {t('cosmeticBag.badgeExpired')}
              </span>
            )}
          </div>
          {(addedAtText || expiryText) && (
            <div className="mt-1 flex items-center gap-2">
              {addedAtText && (
                <span className="text-text-tertiary text-[10px]">
                  {String(t('cosmeticBag.addedAt')).replace('{{date}}', addedAtText)}
                </span>
              )}
              {expiryText && (
                <span
                  className={`text-[10px] ${isExpired ? 'text-status-danger' : 'text-text-tertiary'}`}
                >
                  {expiryText}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {/* Быстрый перенос Утро/Вечер без меню ⋯ */}
          {item.timeOfDay !== 'am' && !item.archived && (
            <button
              onClick={() => onMove(item.id, 'am')}
              aria-label={String(t('cosmeticBag.menuMoveAm'))}
              title={String(t('cosmeticBag.menuMoveAm'))}
              className="text-text-tertiary hover:text-amber-600 hover:bg-amber-50 rounded-full p-1.5 transition-colors"
            >
              <Sun size={14} />
            </button>
          )}
          {item.timeOfDay !== 'pm' && !item.archived && (
            <button
              onClick={() => onMove(item.id, 'pm')}
              aria-label={String(t('cosmeticBag.menuMovePm'))}
              title={String(t('cosmeticBag.menuMovePm'))}
              className="text-text-tertiary hover:text-indigo-600 hover:bg-indigo-50 rounded-full p-1.5 transition-colors"
            >
              <Moon size={14} />
            </button>
          )}
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="text-text-tertiary hover:text-text-secondary hover:bg-surface-secondary rounded-full p-2"
          >
            <MoreHorizontal size={18} />
          </button>
        </div>
      </div>
      {menuOpen && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setMenuOpen(false)} />
          <div className="bg-surface border-border-main absolute top-full right-0 z-30 mt-1 w-48 rounded-xl border py-1 shadow-xl">
            <button
              onClick={() => {
                onEdit(item);
                setMenuOpen(false);
              }}
              className="text-text-secondary hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2.5 text-left text-[14px]"
            >
              <Edit3 size={14} /> {t('cosmeticBag.menuEdit')}
            </button>
            <div className="px-3 py-1">
              <p className="text-text-tertiary text-[11px] tracking-wide uppercase">
                {t('cosmeticBag.menuMoveTo')}
              </p>
            </div>
            {item.timeOfDay !== 'am' && (
              <button
                onClick={() => {
                  onMove(item.id, 'am');
                  setMenuOpen(false);
                }}
                className="text-text-secondary hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2 text-left text-[14px]"
              >
                <Sun size={14} /> {t('cosmeticBag.menuMoveAm')}
              </button>
            )}
            {item.timeOfDay !== 'pm' && (
              <button
                onClick={() => {
                  onMove(item.id, 'pm');
                  setMenuOpen(false);
                }}
                className="text-text-secondary hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2 text-left text-[14px]"
              >
                <Moon size={14} /> {t('cosmeticBag.menuMovePm')}
              </button>
            )}
            {item.timeOfDay !== 'both' && (
              <button
                onClick={() => {
                  onMove(item.id, 'both');
                  setMenuOpen(false);
                }}
                className="text-text-secondary hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2 text-left text-[14px]"
              >
                <Clock size={14} /> {t('cosmeticBag.menuMoveBoth')}
              </button>
            )}
            <div className="border-border-light my-1 border-t" />
            {item.archived ? (
              <button
                onClick={() => {
                  onUnarchive(item.id);
                  setMenuOpen(false);
                }}
                className="text-text-secondary hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2.5 text-left text-[14px]"
              >
                <ArchiveRestore size={14} /> {t('cosmeticBag.menuUnarchive')}
              </button>
            ) : (
              <button
                onClick={() => {
                  onArchive(item.id);
                  setMenuOpen(false);
                }}
                className="text-text-tertiary hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2.5 text-left text-[14px]"
              >
                <Archive size={14} /> {t('cosmeticBag.menuArchive')}
              </button>
            )}
            <div className="border-border-light my-1 border-t" />
            <button
              onClick={() => {
                onAsk(item);
                setMenuOpen(false);
              }}
              className="text-text-secondary hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2.5 text-left text-[14px]"
            >
              <Sparkles size={14} /> {t('cosmeticBag.menuAskExpert')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function CosmeticBagScreen() {
  const {
    cosmeticBag,
    archiveCosmeticBagItem,
    unarchiveCosmeticBagItem,
    moveItemTimeOfDay,
    clearCosmeticBag,
    removeFromCosmeticBag,
    dismissSlot,
    addToast,
    language,
    activeCard,
    subscriptionTier,
    markBagAnalyzed,
    setDayEdit,
  } = useAppStore(
    useShallow((s) => ({
      cosmeticBag: s.cosmeticBag,
      archiveCosmeticBagItem: s.archiveCosmeticBagItem,
      unarchiveCosmeticBagItem: s.unarchiveCosmeticBagItem,
      moveItemTimeOfDay: s.moveItemTimeOfDay,
      clearCosmeticBag: s.clearCosmeticBag,
      removeFromCosmeticBag: s.removeFromCosmeticBag,
      dismissSlot: s.dismissSlot,
      addToast: s.addToast,
      language: s.profile.language,
      activeCard: s.scenarios.find((sc) => sc.id === s.activeScenarioId) ?? null,
      subscriptionTier: s.subscriptionTier,
      markBagAnalyzed: s.markBagAnalyzed,
      setDayEdit: s.setDayEdit,
    })),
  );
  const { t } = useTranslation(language);
  const { plan, uvLoading } = useRoutinePlan();
  const navigate = useNavigate();

  /* Канонический признак платной подписки — читаем из `subscriptionTier`,
     чтобы оверлей «Глубокий анализ» корректно скрывался сразу после
     выбора тарифа в модальном окне, не дожидаясь синхронизации с Supabase. */
  const isPremium = subscriptionTier === 'premium';

  /* Inline-действия редактирования шаблона (редактировать / удалить /
     переставить). Передаются в RoutineBoard, который рендерит кнопки
     на каждом слоте. Удаление — с подтверждением через confirm(), чтобы
     исключить случайный клик. */
  const slotActions: SlotActions = useMemo(
    () => ({
      onEdit: (item: CosmeticBagItem) => setEditingItem(item),
      onRemove: (item: CosmeticBagItem) => {
        const message = String(t('cosmeticBag.slotRemoveConfirm')).replace('{{name}}', item.name);
        if (window.confirm(message)) {
          removeFromCosmeticBag(item.id);
          addToast(
            String(t('cosmeticBag.slotRemovedToast')).replace('{{name}}', item.name),
            'success',
          );
        }
      },
    }),
    [removeFromCosmeticBag, addToast, t],
  );

  /* Действия над жёлтыми рекомендациями (фидбек 11.08.2026): скрыть слот
     или настроить желаемый тип/активы через модалку. */
  const missingSlotActions: MissingSlotActions = useMemo(
    () => ({
      onDismiss: (slotKey: string) => {
        dismissSlot(slotKey);
      },
      onEdit: (slot: PlanSlot) => setEditingSlot(slot),
      onFill: (slot: PlanSlot) => setFillingSlot(slot),
    }),
    [dismissSlot, addToast, t],
  );

  /* Средства «на полке» без назначенного времени — подсказываем их в недостающих слотах. */
  const shelfItems = useMemo(
    () => cosmeticBag.filter((i) => i.timeOfDay === 'shelf' && !i.archived),
    [cosmeticBag],
  );

  const [activeTab, setActiveTab] = useState<TabId>('am');
  const [showAddModal, setShowAddModal] = useState(false);
  /* Куда положить новое средство: по умолчанию — активная вкладка
     (Утро→утро, Вечер→вечер, «Все»→полка). Пользователь может поменять
     сегмент-контролом прямо в модалке. */
  const [addDest, setAddDest] = useState<RoutineType>('shelf');
  const openAdd = (dest: RoutineType) => {
    setAddDest(dest);
    setShowAddModal(true);
  };
  const openAddForTab = () => openAdd(activeTab === 'products' ? 'shelf' : activeTab);
  /* «Спросить эксперта» про конкретное средство: чат с готовым вопросом. */
  const handleAskExpert = (item: CosmeticBagItem) => {
    navigate('/spirit', {
      state: { prefill: String(t('expert.prefillProduct', { name: item.name })) },
    });
  };
  const [editingItem, setEditingItem] = useState<CosmeticBagItem | null>(null);
  const [editingSlot, setEditingSlot] = useState<PlanSlot | null>(null);
  const [fillingSlot, setFillingSlot] = useState<PlanSlot | null>(null);
  const [wizard, setWizard] = useState<null | { cardId?: string }>(null);
  const [showAudit, setShowAudit] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  /* UI-состояние календаря: движок детерминирован по дням недели, поэтому
   * листание недель/выбор дня не требуют пересчёта плана (useRoutinePlan не трогаем). */
  /* UI-состояние календаря: недели одинаковые (ротация), стрелок нет —
     остаётся только выбор дня для подробного просмотра. */
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | undefined>(undefined);

  /* Ручные правки вечеров лежат поверх генератора: он их не затирает. */
  const editedPlan = useMemo(() => {
    const edits = activeCard?.dayEdits;
    if (!edits || Object.keys(edits).length === 0) return plan;
    return {
      ...plan,
      weekly: plan.weekly.map((day, idx) => {
        const edit = edits[idx];
        return edit?.eveningKind ? { ...day, eveningKind: edit.eveningKind } : day;
      }),
    };
  }, [plan, activeCard]);

  const cardGoals = activeCard?.goals ?? [];
  const hasGoals = cardGoals.length > 0;

  const visibleBag = useMemo(() => {
    if (showArchived) return cosmeticBag;
    return cosmeticBag.filter((i) => !i.archived);
  }, [cosmeticBag, showArchived]);

  const counts = useMemo(
    () => ({
      am: cosmeticBag.filter((i) => i.timeOfDay === 'am' || i.timeOfDay === 'both').length,
      pm: cosmeticBag.filter((i) => i.timeOfDay === 'pm' || i.timeOfDay === 'both').length,
      products: cosmeticBag.length,
    }),
    [cosmeticBag],
  );

  /* Средства фазы делятся на три полки: ежедневная лестница лица,
     «доп. средства» (маски и разовое) и волосы — у каждой свой порядок.
     Двойного списка «слоты + мои средства» больше нет. */
  const groupBag = (items: CosmeticBagItem[]) => ({
    daily: items
      .filter((i) => !isOccasionalType(i.productType) && !isHairType(i.productType))
      .sort((a, b) => compareByLadder(a.productType, b.productType)),
    occasional: items
      .filter((i) => isOccasionalType(i.productType))
      .sort((a, b) => compareByLadder(a.productType, b.productType)),
    hair: items
      .filter((i) => isHairType(i.productType))
      .sort((a, b) => compareByLadder(a.productType, b.productType)),
  });

  const phaseAll = useMemo(() => {
    if (activeTab === 'am')
      return visibleBag.filter((i) => i.timeOfDay === 'am' || i.timeOfDay === 'both');
    if (activeTab === 'pm')
      return visibleBag.filter((i) => i.timeOfDay === 'pm' || i.timeOfDay === 'both');
    return visibleBag;
  }, [visibleBag, activeTab]);

  const phaseGroups = useMemo(() => groupBag(phaseAll), [phaseAll]);
  const allGroups = useMemo(() => groupBag(visibleBag), [visibleBag]);

  const renderRows = (items: CosmeticBagItem[]) =>
    items.map((item) => (
      <ProductRow
        key={item.id}
        item={item}
        onEdit={setEditingItem}
        onArchive={archiveCosmeticBagItem}
        onUnarchive={unarchiveCosmeticBagItem}
        onMove={moveItemTimeOfDay}
        onAsk={handleAskExpert}
        lang={language}
      />
    ));

  const sectionTitle = (key: string) => (
    <p className="text-text-tertiary px-1 pt-2 text-[11px] font-bold tracking-widest uppercase">
      {t(key)}
    </p>
  );

  /* Пустой экран встречает пользователя интро-блоком: он стоит СВЕРХУ и
   * исчезает, как только пользователь добавил шаблон (цели) или свои средства. */
  const showIntro = phaseAll.length === 0 && !hasGoals;

  return (
    <div className="bg-background relative flex min-h-0 flex-1 flex-col">
      {/* Header */}
      <div className="bg-surface px-5 pt-5 pb-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-text-primary font-serif text-[24px] font-bold">{t('tabs.bag')}</h1>
          <div className="flex items-center gap-2">
            {cosmeticBag.length > 0 && (
              <button
                data-testid="cosmetic-bag-clear"
                onClick={() => {
                  if (window.confirm(String(t('cosmeticBag.clearBagConfirm')))) {
                    clearCosmeticBag();
                  }
                }}
                className="text-text-tertiary hover:text-status-danger flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors hover:bg-red-50"
                aria-label={String(t('cosmeticBag.clearBag'))}
                title={String(t('cosmeticBag.clearBag'))}
              >
                <Trash2 size={14} />
              </button>
            )}
            <button
              data-testid="cosmetic-bag-add"
              onClick={openAddForTab}
              className="bg-primary/10 text-primary hover:bg-primary/20 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors"
              aria-label={String(t('cosmeticBag.addProductAriaLabel'))}
            >
              <Plus size={16} />
            </button>
            <button
              data-testid="cosmetic-bag-audit"
              onClick={() => setShowAudit(true)}
              className="border-border-main text-text-secondary hover:border-primary hover:text-primary flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-medium transition-colors"
              aria-label={String(t('cosmeticBag.audit.button'))}
              title={String(t('cosmeticBag.audit.button'))}
            >
              <ClipboardCheck size={16} />
            </button>
            <button
              data-testid="cosmetic-bag-wizard"
              onClick={() => setWizard({ cardId: activeCard?.id })}
              className="bg-primary/10 text-primary hover:bg-primary/20 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors"
            >
              <Sparkles size={14} /> {t('cosmeticBag.pickRoutine')}
            </button>
          </div>
        </div>
        <ScenarioSwitcher language={language} />
      </div>

      <GuestPrompt context="cosmeticbag" dismissible={false} />

      {/* Tabs */}
      <div className="bg-surface border-border-main/50 border-b px-4 py-3">
        <div className="bg-surface-secondary flex gap-1.5 rounded-2xl p-1.5 shadow-inner">
          {(['am', 'pm', 'products'] as TabId[]).map((tabId) => {
            const Icon = tabId === 'am' ? Sun : tabId === 'pm' ? Moon : Package;
            const label =
              tabId === 'am'
                ? t('cosmeticBag.tabAm')
                : tabId === 'pm'
                  ? t('cosmeticBag.tabPm')
                  : t('cosmeticBag.tabAll');
            const count = counts[tabId];
            const isActive = activeTab === tabId;
            const activeCls =
              tabId === 'am'
                ? 'bg-amber-50 text-amber-700 shadow-sm scale-[1.02]'
                : tabId === 'pm'
                  ? 'bg-indigo-50 text-indigo-700 shadow-sm scale-[1.02]'
                  : 'bg-surface text-primary shadow-sm scale-[1.02]';
            return (
              <button
                key={tabId}
                data-testid={`bag-tab-${tabId}`}
                onClick={() => setActiveTab(tabId)}
                className={`flex flex-1 flex-col items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-bold transition-all ${
                  isActive ? activeCls : 'text-text-tertiary hover:text-text-secondary'
                }`}
              >
                <Icon
                  size={16}
                  className={
                    isActive
                      ? tabId === 'am'
                        ? 'text-amber-500'
                        : tabId === 'pm'
                          ? 'text-indigo-500'
                          : 'text-primary'
                      : 'text-text-tertiary'
                  }
                />
                <span className="flex items-center gap-1">
                  {label}
                  {count > 0 && (
                    <span
                      className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-none ${isActive ? 'bg-surface/80' : 'bg-surface text-text-tertiary'}`}
                    >
                      {count}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
        {activeTab === 'products' && (
          <div className="mt-3 flex items-center justify-between px-1">
            <span className="text-text-tertiary text-[11px] font-bold tracking-widest uppercase">
              {t('cosmeticBag.allProducts')}
            </span>
            <button
              onClick={() => setShowArchived(!showArchived)}
              className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-bold transition-all ${showArchived ? 'bg-primary/10 text-primary' : 'text-text-tertiary hover:text-text-secondary'}`}
            >
              <Archive size={12} />
              {showArchived ? t('cosmeticBag.hideArchive') : t('cosmeticBag.showArchive')}
            </button>
          </div>
        )}
      </div>

      {/* Content */}
      {activeTab === 'products' ? (
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-3 pb-28">
          {visibleBag.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-5">
              <div className="bg-surface-secondary mb-4 flex h-16 w-16 items-center justify-center rounded-2xl">
                <Package size={28} className="text-slate-400" />
              </div>
              <h3 className="text-text-primary font-sans text-[18px] font-bold">
                {t('cosmeticBag.emptyProductsTitle')}
              </h3>
              <p className="text-text-secondary mt-2 max-w-70 text-center text-[13px]">
                {t('cosmeticBag.emptyProductsDesc')}
              </p>
              <button
                onClick={() => openAdd('shelf')}
                className="bg-primary hover:bg-primary-dark mt-5 flex items-center gap-2 rounded-xl px-6 py-3 font-medium text-white transition-colors"
              >
                <Plus size={18} /> {t('cosmeticBag.addProductBtn')}
              </button>
              <button
                onClick={() => setWizard({})}
                className="border-border-main text-text-secondary hover:bg-surface-secondary mt-2 flex items-center gap-2 rounded-xl border px-6 py-2.5 text-[13px] font-medium transition-colors"
              >
                <Sparkles size={14} /> {t('cosmeticBag.pickRoutine')}
              </button>
            </div>
          ) : (
            <>
              {renderRows(allGroups.daily)}
              {allGroups.occasional.length > 0 && (
                <>
                  {sectionTitle('cosmeticBag.sectionOccasional')}
                  {renderRows(allGroups.occasional)}
                </>
              )}
              {allGroups.hair.length > 0 && (
                <>
                  {sectionTitle('cosmeticBag.sectionHair')}
                  {renderRows(allGroups.hair)}
                </>
              )}
            </>
          )}
          {/* Кнопка добавления не пропадает после первого средства. */}
          {visibleBag.length > 0 && (
            <button
              data-testid="bag-add-inline"
              onClick={() => openAdd('shelf')}
              className="border-border-light text-text-tertiary hover:border-primary hover:text-primary mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed px-3 py-2.5 text-[12px] font-medium transition-colors"
            >
              <Plus size={14} /> {t('cosmeticBag.addProductBtn')}
            </button>
          )}
        </div>
      ) : (
        <div
          className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3 pb-28"
          data-testid={`bag-${activeTab}-tab`}
        >
          {/* Intro встречает пользователя первым и пропадает после шаблона/средств */}
          {showIntro &&
            (activeTab === 'am' ? (
              <EmptyAM
                onAdd={() => openAdd('am')}
                onWizard={() => setWizard({})}
                lang={language}
              />
            ) : (
              <EmptyPM
                onAdd={() => openAdd('pm')}
                onWizard={() => setWizard({})}
                lang={language}
              />
            ))}

          {/* Mentor subtitle + UV loading hint */}
          {!showIntro && (
            <div className="px-1">
              <p className="text-text-secondary text-[12px]">{t('cosmeticBag.mentor.subtitle')}</p>
              {uvLoading && (
                <p className="text-text-tertiary mt-0.5 text-[11px]">
                  {t('cosmeticBag.cards.uvLoading')}
                </p>
              )}
            </div>
          )}

          {/* Engine warnings (critical/warning/info) — replaces the old health bar.
              На пустом экране их прячем: интро уже рассказывает про SPF и базу. */}
          {!showIntro && <PlanMessages messages={plan.warnings} lang={language} />}

          {/* Premium upsell — вернули оверлей «Глубокий анализ», который исчез вместе с HealthBar */}
          {!isPremium && (
            <div
              data-testid="bag-premium-upsell"
              className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-linear-to-br from-amber-50 to-white p-4"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100">
                <Crown size={18} className="text-amber-500" />
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-text-primary text-[13px] font-bold">
                  {t('cosmeticBag.premiumDeepTitle')}
                </h4>
                <p className="text-text-secondary mt-0.5 text-[11px] leading-relaxed">
                  {t('cosmeticBag.premiumDeepDesc')}
                </p>
                <button
                  data-testid="bag-premium-cta"
                  onClick={() => navigate('/profile', { state: { openPlans: true } })}
                  className="mt-2 rounded-lg bg-amber-500 px-3.5 py-1.5 text-[12px] font-bold text-white shadow-sm transition-all hover:bg-amber-600 active:scale-95"
                >
                  {t('cosmeticBag.premiumDeepCta')}
                </button>
              </div>
            </div>
          )}

          {/* Card without goals but with own products → CTA to pick goals */}
          {!hasGoals && !showIntro && (
            <div
              className="border-border-main bg-surface rounded-2xl border p-4 text-center"
              data-testid="bag-no-goals"
            >
              <div className="bg-primary/10 mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl">
                <Target size={22} className="text-primary" />
              </div>
              <h3 className="text-text-primary font-serif text-[16px] font-bold">
                {t('cosmeticBag.cards.noGoalsTitle')}
              </h3>
              <p className="text-text-secondary mt-1.5 text-[12px] leading-relaxed">
                {t('cosmeticBag.cards.noGoalsDesc')}
              </p>
              <button
                onClick={() => setWizard({ cardId: activeCard?.id })}
                className="bg-primary hover:bg-primary-dark mt-3 rounded-xl px-5 py-2.5 text-[13px] font-medium text-white transition-colors"
              >
                {t('cosmeticBag.cards.setGoals')}
              </button>
            </div>
          )}

          {/* Weekly plan: виден сразу; до «Проверить косметичку» внутри дисклеймер. */}
          <WeeklyPlan
            plan={editedPlan}
            bag={cosmeticBag}
            language={language}
            selectedDayIdx={selectedDayIdx}
            onSelectDay={setSelectedDayIdx}
            goals={activeCard?.goals}
            locked={!activeCard?.analyzedAt}
            onEditDay={(idx, kind) => setDayEdit(idx, { eveningKind: kind })}
          />

          {/* Day plan: the phase of the active tab from the engine */}
          {hasGoals && (
            <RoutineBoard
              phase={activeTab}
              slots={activeTab === 'am' ? plan.am : plan.pm}
              lang={language}
              onAddProduct={openAddForTab}
              shelfItems={shelfItems}
              slotActions={slotActions}
              missingSlotActions={missingSlotActions}
            />
          )}

          {/* Mentor tips */}
          {hasGoals && plan.tips.length > 0 && (
            <PlanMessages
              messages={plan.tips}
              lang={language}
              titleKey="cosmeticBag.cards.tipsTitle"
            />
          )}

          {/* Свои средства фазы. При активном шаблоне ежедневные средства
              показывает RoutineBoard (слоты) — двойной список убираем. */}
          {!hasGoals && phaseGroups.daily.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-text-tertiary text-[11px] font-bold tracking-widest uppercase">
                  {t('cosmeticBag.routineMine')} · {phaseGroups.daily.length}
                </span>
                <button
                  onClick={() => setShowArchived(!showArchived)}
                  className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-bold transition-all ${showArchived ? 'bg-primary/10 text-primary' : 'text-text-tertiary hover:text-text-secondary'}`}
                >
                  <Archive size={12} />
                  {showArchived ? t('cosmeticBag.hideArchive') : t('cosmeticBag.showArchive')}
                </button>
              </div>
              {renderRows(phaseGroups.daily)}
            </div>
          )}

          {/* «Доп. средства»: маски и разовое — вне ежедневной лестницы. */}
          {phaseGroups.occasional.length > 0 && (
            <div className="space-y-2">
              {sectionTitle('cosmeticBag.sectionOccasional')}
              {renderRows(phaseGroups.occasional)}
            </div>
          )}

          {/* Волосы — своя лестница, не смешиваем с лицом. */}
          {phaseGroups.hair.length > 0 && (
            <div className="space-y-2">
              {sectionTitle('cosmeticBag.sectionHair')}
              {renderRows(phaseGroups.hair)}
            </div>
          )}

          {/* Кнопка добавления всегда на месте: и на пустой вкладке, и на собранной. */}
          <button
            data-testid="bag-add-inline"
            onClick={() => openAdd(activeTab)}
            className="border-border-light text-text-tertiary hover:border-primary hover:text-primary flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed px-3 py-2.5 text-[12px] font-medium transition-colors"
          >
            <Plus size={14} /> {t('cosmeticBag.addProductBtn')}
          </button>
        </div>
      )}

      {/* FAB — hidden when empty */}
      {cosmeticBag.length > 0 && (
        <button
          onClick={openAddForTab}
          className="bg-primary shadow-primary/30 fixed right-5 bottom-20 z-30 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-xl transition-all hover:scale-105 active:scale-95"
          aria-label={t('cosmeticBag.addProductAriaLabel')}
        >
          <Plus size={24} />
        </button>
      )}

      {/* Modals */}
      {showAddModal && (
        <AddProductModalComponent initialTimeOfDay={addDest} onClose={() => setShowAddModal(false)} />
      )}
      {editingItem && (
        <EditProductModal product={editingItem} onClose={() => setEditingItem(null)} />
      )}
      {editingSlot && <EditSlotModal slot={editingSlot} onClose={() => setEditingSlot(null)} />}
      {fillingSlot && (
        <SlotFillModal slot={fillingSlot} onClose={() => setFillingSlot(null)} />
      )}
      {showAudit && (
        <BagAuditModal
          onClose={() => setShowAudit(false)}
          onAddProduct={(dest) => {
            setShowAudit(false);
            openAdd(dest);
          }}
        />
      )}
      {wizard && <RoutineWizard cardId={wizard.cardId} onClose={() => setWizard(null)} />}
    </div>
  );
}
