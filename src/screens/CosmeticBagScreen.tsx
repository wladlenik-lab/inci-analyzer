import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router';
import { clsx } from 'clsx';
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
  CalendarDays,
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
import { ConfirmModal } from '../components/common/ConfirmModal';
import { getProductTypeLabel } from '../utils/translationUtils';
import { compareByLadder, isOccasionalType, isHairType } from '../data/goalSynergy';
import { useRoutinePlan } from '../hooks/useRoutinePlan';
import { matchShelfForProductType } from '../services/match/routineBuilder';
import { parseMatchQuery } from '../services/match/query/parseMatchQuery';
import { encodeSearchState } from '../services/match/query/queryCodec';

type TabId = 'today' | 'products' | 'week' | 'customize' | 'archive';

const DAILY_STEP_LIMIT = 5;

/* ── Single product row for "All products" tab ── */
function ProductRow({
  item,
  onEdit,
  onArchive,
  onUnarchive,
  onMove,
  onDelete,
  lang,
}: {
  item: CosmeticBagItem;
  onEdit: (i: CosmeticBagItem) => void;
  onArchive: (id: string) => void;
  onUnarchive: (id: string) => void;
  onMove: (id: string, to: 'am' | 'pm' | 'both') => void;
  onDelete: (id: string) => void;
  lang: Language;
}) {
  const { t } = useTranslation(lang);
  const locale = lang === 'en' ? 'en-GB' : 'ru-RU';
  const [menuOpen, setMenuOpen] = useState(false);
  /* Куда разворачивать меню строки и где его ставить на экране. Меню не может
     быть `absolute` внутри строки: список — `overflow-y-auto`, и выпадающий
     блок обрезается его краем. На мобильном Safari это кончалось тем, что
     пункт «В вечер» оказывался под backdrop'ом и тап не доходил (e2e
     critical-path-4, 23.10.2026). Поэтому меню — `fixed` по координатам строки,
     с зажимом в вьюпорт: оно не зависит от скролл-контейнера и нижних вкладок. */
  const rowRef = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null);
  const toggleMenu = () => {
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    const rect = rowRef.current?.getBoundingClientRect();
    const MENU_HEIGHT = 260; // правка + три перемещения + архив + удаление
    const BOTTOM_CHROME = 90; // нижние вкладки с отступом
    if (rect) {
      const openUp = rect.bottom + MENU_HEIGHT > window.innerHeight - BOTTOM_CHROME;
      setMenuPos({
        top: openUp
          ? Math.max(8, rect.top - MENU_HEIGHT - 4)
          : Math.min(window.innerHeight - MENU_HEIGHT - 8, rect.bottom + 4),
        right: Math.max(8, window.innerWidth - rect.right),
      });
    } else {
      setMenuPos(null);
    }
    setMenuOpen(true);
  };
  // Меню висит в координатах экрана: скролл списка или поворот экрана его бы
  // оторвали от строки, поэтому любой скролл/ресайз просто закрывает его.
  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [menuOpen]);
  const badge = {
    am: {
      label: t('cosmeticBag.badgeAm'),
      cls: 'bg-status-warning-light text-status-warning',
    },
    pm: {
      label: t('cosmeticBag.badgePm'),
      cls: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
    },
    both: {
      label: t('cosmeticBag.badgeBoth'),
      cls: 'bg-status-good-light text-status-good',
    },
    shelf: {
      label: t('cosmeticBag.badgeShelf'),
      cls: 'bg-surface-secondary text-text-secondary',
    },
  }[item.timeOfDay];

  const dotColor =
    item.timeOfDay === 'am'
      ? 'bg-amber-400'
      : item.timeOfDay === 'pm'
        ? 'bg-indigo-400'
        : item.timeOfDay === 'both'
          ? 'bg-green-400'
          : 'bg-gray-300';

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
    <div className="relative" data-testid="item-row" ref={rowRef}>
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
              <span className="bg-surface-secondary text-text-secondary rounded-full px-1.5 py-0.5 text-[11px] font-medium">
                {t('cosmeticBag.badgeArchive')}
              </span>
            )}
            {isExpired && (
              <span className="text-status-danger bg-status-danger-light rounded-full px-1.5 py-0.5 text-[11px] font-medium">
                {t('cosmeticBag.badgeExpired')}
              </span>
            )}
          </div>
          {expiryText && (
            <div className="mt-1 flex items-center gap-2">
              <span
                className={`text-[10px] ${isExpired ? 'text-status-danger' : 'text-text-tertiary'}`}
              >
                {expiryText}
              </span>
            </div>
          )}
        </div>
        {/* Только один орган управления на строке: «⋯». Быстрые ☀/☾ убраны —
            они дублировали «⋯ → Переместить» и превращали список в панель из
            мелких иконок (фидбек 07.10.2026). Дата добавления тоже ушла: на
            неё нельзя опереться ни в одном решении, а место она занимала. */}
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            onClick={toggleMenu}
            aria-label={String(t('cosmeticBag.menuAria'))}
            aria-expanded={menuOpen}
            className="text-text-tertiary hover:text-text-secondary hover:bg-surface-secondary rounded-full p-2"
          >
            <MoreHorizontal size={18} />
          </button>
        </div>
      </div>
      {menuOpen && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setMenuOpen(false)} />
          <div
            className="bg-surface border-border-main fixed z-50 w-48 rounded-xl border py-1 shadow-xl"
            style={menuPos ? { top: menuPos.top, right: menuPos.right } : undefined}
          >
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
                setMenuOpen(false);
                onDelete(item.id);
              }}
              className="text-status-danger hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2.5 text-left text-[14px]"
            >
              <Trash2 size={14} /> {t('cosmeticBag.menuDelete')}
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
    subscriptionExpiry,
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
      subscriptionExpiry: s.subscriptionExpiry,
      markBagAnalyzed: s.markBagAnalyzed,
      setDayEdit: s.setDayEdit,
    })),
  );
  const { t } = useTranslation(language);
  const { plan, uvLoading } = useRoutinePlan();
  const navigate = useNavigate();

  /* Канонический признак платной подписки — читаем из `subscriptionTier`,
     чтобы оверлей «Глубокий анализ» корректно скрывался сразу после
     выбора тарифа в модальном окне, не дожидаясь синхронизации с Supabase.
     SEC-04: истёкшая подписка не считается Premium (expiry из БД). */
  const isPremium =
    subscriptionTier === 'premium' &&
    (!subscriptionExpiry || new Date(subscriptionExpiry).getTime() > Date.now());

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  /* Inline-действия редактирования шаблона (редактировать / удалить /
     переставить). Передаются в RoutineBoard, который рендерит кнопки
     на каждом слоте. Удаление — через ConfirmModal (работает и в Telegram WebView). */
  const slotActions: SlotActions = useMemo(
    () => ({
      onEdit: (item: CosmeticBagItem) => setEditingItem(item),
      onRemove: (item: CosmeticBagItem) => {
        const message = String(t('cosmeticBag.slotRemoveConfirm')).replace('{{name}}', item.name);
        setConfirmState({
          title: String(t('cosmeticBag.menuDelete')),
          message,
          onConfirm: () => {
            removeFromCosmeticBag(item.id);
            addToast(
              String(t('cosmeticBag.slotRemovedToast')).replace('{{name}}', item.name),
              'success',
            );
          },
        });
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
      onMatch: (slot: PlanSlot) => {
        const type = slot.missingSlot?.type;
        if (!type) return;
        const shelf = matchShelfForProductType(type);
        if (!shelf) {
          setFillingSlot(slot);
          return;
        }
        const facets = {
          ...parseMatchQuery('', []),
          category: shelf.cat,
          hairSub: shelf.hairSub,
          explicit: ['category', ...(shelf.hairSub ? ['hairSub' as const] : [])] as (
            | 'category'
            | 'hairSub'
          )[],
        };
        const params = new URLSearchParams(encodeSearchState(facets, 'relevance')).toString();
        navigate(`/match?${params}`);
      },
    }),
    [dismissSlot, navigate],
  );

  const todayMissingSlotActions: MissingSlotActions = useMemo(
    () => ({ onMatch: missingSlotActions.onMatch }),
    [missingSlotActions],
  );

  /* Средства «на полке» без назначенного времени — подсказываем их в недостающих слотах. */
  const shelfItems = useMemo(
    () => cosmeticBag.filter((i) => i.timeOfDay === 'shelf' && !i.archived),
    [cosmeticBag],
  );

  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [showAddModal, setShowAddModal] = useState(false);
  const [addDest, setAddDest] = useState<RoutineType>('shelf');
  const openAdd = (dest: RoutineType) => {
    setAddDest(dest);
    setShowAddModal(true);
  };
  const [editingItem, setEditingItem] = useState<CosmeticBagItem | null>(null);
  const [editingSlot, setEditingSlot] = useState<PlanSlot | null>(null);
  const [fillingSlot, setFillingSlot] = useState<PlanSlot | null>(null);
  const [wizard, setWizard] = useState<null | { cardId?: string }>(null);
  const [showAudit, setShowAudit] = useState(false);
  /* UI-состояние календаря: движок детерминирован по дням недели, поэтому
   * листание недель/выбор дня не требуют пересчёта плана (useRoutinePlan не трогаем). */
  /* UI-состояние календаря: недели одинаковые (ротация), стрелок нет —
     остаётся только выбор дня для подробного просмотра. */
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | undefined>(undefined);

  /* Ручные правки вечеров теперь применяются внутри движка (buildWeekly): он
   * пересобирает шаги дня под выбранную тему, поэтому здесь нужен только план —
   * прежняя пост-обработка меняла лишь eveningKind и рассинхронизировала шаги. */
  const editedPlan = plan;

  /* Прогресс дня для шапки «Сегодня»: закрытые своими средствами шаги по фазам
     и число недостающих. Словами, а не прогресс-баром: план ухода — не загрузка
     файла (бета-аудит 13.12.2026). */
  const amFilled = editedPlan.am.filter((s) => s.item).length;
  const pmFilled = editedPlan.pm.filter((s) => s.item).length;
  const missingCount =
    editedPlan.am.filter((s) => !s.item && s.missingSlot).length +
    editedPlan.pm.filter((s) => !s.item && s.missingSlot).length;

  const cardGoals = activeCard?.goals ?? [];
  const hasGoals = cardGoals.length > 0;

  const visibleBag = useMemo(
    () =>
      activeTab === 'archive'
        ? cosmeticBag.filter((item) => item.archived)
        : cosmeticBag.filter((item) => !item.archived),
    [cosmeticBag, activeTab],
  );

  const counts = useMemo<Record<TabId, number>>(
    () => ({
      today: cosmeticBag.filter((item) => !item.archived).length,
      products: cosmeticBag.filter((item) => !item.archived).length,
      week: 0,
      customize: plan.warnings.length,
      archive: cosmeticBag.filter((item) => item.archived).length,
    }),
    [cosmeticBag, plan.warnings.length],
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

  const allGroups = useMemo(() => groupBag(visibleBag), [visibleBag]);

  const dailySlots = useMemo(() => {
    const select = (slots: PlanSlot[]) => {
      if (slots.length <= DAILY_STEP_LIMIT) return slots;
      const priority = (slot: PlanSlot) => {
        if (slot.slotKey.endsWith(':spf')) return 100;
        if (slot.slotKey.endsWith(':cleanser')) return 90;
        if (slot.slotKey.endsWith(':cream')) return 80;
        if (slot.item) return 60;
        if (slot.missingSlot) return 50;
        return 0;
      };
      return slots
        .map((slot, index) => ({ slot, index, priority: priority(slot) }))
        .sort((a, b) => b.priority - a.priority || a.index - b.index)
        .slice(0, DAILY_STEP_LIMIT)
        .sort((a, b) => a.index - b.index)
        .map(({ slot }) => slot);
    };
    return { am: select(plan.am), pm: select(plan.pm) };
  }, [plan]);

  const hasDailyOverflow = plan.am.length > DAILY_STEP_LIMIT || plan.pm.length > DAILY_STEP_LIMIT;

  const renderRows = (items: CosmeticBagItem[]) =>
    items.map((item) => (
      <ProductRow
        key={item.id}
        item={item}
        onEdit={setEditingItem}
        onArchive={archiveCosmeticBagItem}
        onUnarchive={unarchiveCosmeticBagItem}
        onMove={moveItemTimeOfDay}
        onDelete={(id) => {
          setConfirmState({
            title: String(t('cosmeticBag.menuDelete')),
            message: String(t('cosmeticBag.menuDeleteConfirm')),
            onConfirm: () => {
              removeFromCosmeticBag(id);
              addToast(String(t('cosmeticBag.removedToast')), 'success');
            },
          });
        }}
        lang={language}
      />
    ));

  const sectionTitle = (key: string) => (
    <p className="text-text-tertiary px-1 pt-2 text-[11px] font-bold tracking-widest uppercase">
      {t(key)}
    </p>
  );

  const showIntro = cosmeticBag.filter((item) => !item.archived).length === 0 && !hasGoals;

  const renderPhaseBoard = (phase: 'am' | 'pm', daily: boolean) => (
    <RoutineBoard
      phase={phase}
      slots={daily ? dailySlots[phase] : phase === 'am' ? plan.am : plan.pm}
      lang={language}
      compact={daily}
      onAddProduct={daily ? undefined : () => openAdd(phase)}
      shelfItems={shelfItems}
      slotActions={daily ? undefined : slotActions}
      missingSlotActions={daily ? todayMissingSlotActions : missingSlotActions}
    />
  );

  const renderProductCollection = (archiveView: boolean) => (
    <div
      className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-3 pb-28"
      data-testid={archiveView ? 'bag-archive-tab' : 'bag-products-tab'}
    >
      {/* Архив — состояние списка, а не вкладка: сегмент внутри «Моих средств»
          убирает пятую вкладку из ленты (бета-аудит 13.12.2026). */}
      <div
        className="bg-surface-secondary flex gap-1 rounded-xl p-1"
        data-testid="bag-products-seg"
      >
        <button
          type="button"
          data-testid="bag-seg-active"
          aria-pressed={!archiveView}
          onClick={() => setActiveTab('products')}
          className={clsx(
            'min-h-10 flex-1 rounded-lg font-sans text-[12px] font-semibold transition-colors',
            !archiveView ? 'bg-surface text-text-primary shadow-sm' : 'text-text-tertiary',
          )}
        >
          {t('cosmeticBag.segActive', { count: cosmeticBag.filter((i) => !i.archived).length })}
        </button>
        <button
          type="button"
          data-testid="bag-tab-archive"
          aria-pressed={archiveView}
          onClick={() => setActiveTab('archive')}
          className={clsx(
            'min-h-10 flex-1 rounded-lg font-sans text-[12px] font-semibold transition-colors',
            archiveView ? 'bg-surface text-text-primary shadow-sm' : 'text-text-tertiary',
          )}
        >
          {t('cosmeticBag.segArchive', { count: cosmeticBag.filter((i) => i.archived).length })}
        </button>
      </div>
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-text-tertiary text-[11px] font-bold tracking-widest uppercase">
          {t(archiveView ? 'cosmeticBag.today.tab.archive' : 'cosmeticBag.allProducts')}
        </span>
        {!archiveView && visibleBag.length > 0 && (
          <button
            data-testid="cosmetic-bag-clear"
            onClick={() => {
              setConfirmState({
                title: String(t('cosmeticBag.clearBag')),
                message: String(t('cosmeticBag.clearBagConfirm')),
                onConfirm: () => clearCosmeticBag(),
              });
            }}
            className="text-text-tertiary hover:text-status-danger hover:bg-status-danger-light flex min-h-11 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-colors"
          >
            <Trash2 size={12} />
            {t('cosmeticBag.clearBag')}
          </button>
        )}
      </div>

      {visibleBag.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-5 py-10 text-center">
          <div className="bg-surface-secondary mb-4 flex h-16 w-16 items-center justify-center rounded-2xl">
            {archiveView ? (
              <Archive size={28} className="text-slate-400" />
            ) : (
              <Package size={28} className="text-slate-400" />
            )}
          </div>
          <h3 className="text-text-primary font-sans text-[18px] font-bold">
            {t(
              archiveView
                ? 'cosmeticBag.today.emptyArchiveTitle'
                : 'cosmeticBag.emptyProductsTitle',
            )}
          </h3>
          <p className="text-text-secondary mt-2 max-w-70 text-[13px]">
            {t(
              archiveView ? 'cosmeticBag.today.emptyArchiveDesc' : 'cosmeticBag.emptyProductsDesc',
            )}
          </p>
          {!archiveView && (
            <button
              data-testid="bag-add-inline"
              onClick={() => openAdd('shelf')}
              className="bg-primary hover:bg-primary-dark text-text-on-primary mt-5 flex min-h-11 items-center gap-2 rounded-xl px-6 py-3 font-medium transition-colors"
            >
              <Plus size={18} /> {t('cosmeticBag.addProductBtn')}
            </button>
          )}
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

      {!archiveView && visibleBag.length > 0 && (
        <button
          data-testid="bag-add-inline"
          onClick={() => openAdd('shelf')}
          className="border-border-light text-text-tertiary hover:border-primary hover:text-primary mt-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed px-3 py-2.5 text-[12px] font-medium transition-colors"
        >
          <Plus size={14} /> {t('cosmeticBag.addProductBtn')}
        </button>
      )}
    </div>
  );

  return (
    <div className="bg-background relative flex min-h-0 flex-1 flex-col">
      <div className="bg-surface px-5 pt-5 pb-3">
        <h1 className="text-text-primary truncate font-serif text-[24px] font-bold">
          {t('tabs.bag')}
        </h1>
        <ScenarioSwitcher language={language} />
      </div>

      <GuestPrompt context="cosmeticbag" dismissible={false} />

      <nav
        className="bg-surface border-border-main/50 border-b px-3 py-2.5"
        aria-label={String(t('cosmeticBag.today.navigation'))}
      >
        {/* Четыре вкладки в сетке 4 колонки: на 390px и 446px все помещаются без
            обрезки «Цел…» и без горизонтального скроллбара. */}
        <div className="bg-surface-secondary grid grid-cols-4 gap-1 rounded-2xl p-1 shadow-inner">
          {(['today', 'products', 'week', 'customize'] as TabId[]).map((tabId) => {
            const Icon =
              tabId === 'today'
                ? Sun
                : tabId === 'products'
                  ? Package
                  : tabId === 'week'
                    ? CalendarDays
                    : tabId === 'customize'
                      ? Edit3
                      : Archive;
            const isActive = activeTab === tabId;
            const count = counts[tabId];
            return (
              <button
                key={tabId}
                type="button"
                data-testid={`bag-tab-${tabId}`}
                onClick={() => setActiveTab(tabId)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-center text-[10px] leading-[1.15] font-bold transition-colors ${
                  isActive
                    ? 'bg-surface text-primary shadow-sm'
                    : 'text-text-tertiary hover:text-text-secondary'
                }`}
              >
                <span className="relative inline-flex items-center justify-center">
                  <Icon size={15} />
                  {count > 0 && (
                    <span className="bg-primary text-text-on-primary absolute -top-1.5 -right-3 inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-1 text-[9px] leading-none font-bold">
                      {count}
                    </span>
                  )}
                </span>
                <span className="w-full">{t(`cosmeticBag.today.tab.${tabId}`)}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Content */}
      {activeTab === 'today' && (
        <div
          className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 pb-28"
          data-testid="bag-today-tab"
        >
          {showIntro ? (
            <div
              className="flex flex-col items-center px-5 py-8 text-center"
              data-testid="bag-empty-today"
            >
              <div className="bg-status-warning-light mb-4 flex h-16 w-16 items-center justify-center rounded-2xl">
                <Sun size={28} className="text-status-warning" />
              </div>
              <h2 className="text-text-primary font-serif text-[22px] font-bold">
                {t('cosmeticBag.today.title')}
              </h2>
              <p className="text-text-secondary mt-2 max-w-72 text-[13px] leading-relaxed">
                {t('cosmeticBag.today.emptyDesc')}
              </p>
              <button
                data-testid="cosmetic-bag-wizard"
                onClick={() => setWizard({ cardId: activeCard?.id })}
                className="bg-primary hover:bg-primary-dark text-text-on-primary mt-6 flex min-h-12 items-center gap-2 rounded-2xl px-6 py-3 font-bold transition-colors"
              >
                <Sparkles size={18} /> {t('cosmeticBag.today.buildRoutine')}
              </button>
              <button
                data-testid="bag-add-inline"
                onClick={() => openAdd('shelf')}
                className="border-border-main text-text-secondary hover:bg-surface-secondary mt-2 flex min-h-11 items-center gap-2 rounded-xl border px-6 py-2.5 text-[13px] font-medium transition-colors"
              >
                <Plus size={14} /> {t('cosmeticBag.addProductBtn')}
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3 px-1">
                <div>
                  <h2 className="text-text-primary font-serif text-[22px] font-bold">
                    {t('cosmeticBag.today.title')}
                  </h2>
                  <p className="text-text-secondary mt-1 text-[12px] leading-relaxed">
                    {t('cosmeticBag.today.subtitle')}
                  </p>
                  {uvLoading && (
                    <p className="text-text-tertiary mt-1 text-[11px]">
                      {t('cosmeticBag.cards.uvLoading')}
                    </p>
                  )}
                </div>
                <button
                  data-testid="cosmetic-bag-wizard"
                  onClick={() => setWizard({ cardId: activeCard?.id })}
                  className="bg-primary text-text-on-primary hover:bg-primary-dark flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-bold transition-colors"
                >
                  <Sparkles size={15} />
                  {t(
                    hasGoals ? 'cosmeticBag.today.updateRoutine' : 'cosmeticBag.today.buildRoutine',
                  )}
                </button>
              </div>

              {!hasGoals && (
                <>
                  <div
                    className="border-border-main bg-surface flex items-center gap-3 rounded-2xl border p-3"
                    data-testid="bag-no-goals"
                  >
                    <Target size={18} className="text-primary shrink-0" />
                    <p className="text-text-secondary min-w-0 flex-1 text-[12px] leading-snug">
                      {t('cosmeticBag.cards.noGoalsDesc')}
                    </p>
                  </div>
                  {cosmeticBag.some((i) => !i.archived) && (
                    <div className="space-y-2" data-testid="bag-today-items-nogoals">
                      {renderRows(cosmeticBag.filter((i) => !i.archived))}
                    </div>
                  )}
                </>
              )}

              {hasGoals && (
                <>
                  {/* Прогресс дня словами: сколько шагов закрыто своими
                      средствами в каждой фазе (бета-аудит 13.12.2026). */}
                  <div className="flex flex-wrap gap-1.5 px-1" data-testid="bag-today-progress">
                    <span className="bg-surface-secondary text-text-secondary rounded-full px-2.5 py-1 font-sans text-[11px] font-medium">
                      {t('cosmeticBag.today.progressAm', { count: amFilled })}
                    </span>
                    <span className="bg-surface-secondary text-text-secondary rounded-full px-2.5 py-1 font-sans text-[11px] font-medium">
                      {t('cosmeticBag.today.progressPm', { count: pmFilled })}
                    </span>
                    {missingCount > 0 && (
                      <span className="bg-surface-secondary text-text-tertiary rounded-full px-2.5 py-1 font-sans text-[11px]">
                        {t('cosmeticBag.today.progressMissing', { count: missingCount })}
                      </span>
                    )}
                  </div>
                  {renderPhaseBoard('am', true)}
                  {renderPhaseBoard('pm', true)}
                  {hasDailyOverflow && (
                    <button
                      data-testid="bag-more-steps"
                      onClick={() => setActiveTab('customize')}
                      className="border-border-main text-text-secondary hover:bg-surface-secondary min-h-11 w-full rounded-xl border px-3 py-2 text-[12px] font-medium"
                    >
                      {t('cosmeticBag.today.moreSteps')}
                    </button>
                  )}
                  {/* Нюансы — ПОСЛЕ плана: человек пришёл за расписанием дня, а
                      не за выговором; предупреждения остаются видимыми, но не
                      вытесняют рутину с первого экрана (бета-аудит 13.12.2026). */}
                  {plan.warnings.length > 0 && (
                    <div className="space-y-2" data-testid="bag-today-nuances">
                      <p className="text-text-tertiary px-1 font-sans text-[11px] font-bold tracking-widest uppercase">
                        {t('cosmeticBag.today.nuancesTitle', { count: plan.warnings.length })}
                      </p>
                      <PlanMessages messages={plan.warnings} lang={language} />
                      <button
                        data-testid="bag-review-changes"
                        onClick={() => setActiveTab('customize')}
                        className="text-primary min-h-11 px-1 text-left text-[12px] font-bold"
                      >
                        {t('cosmeticBag.today.reviewChanges')}
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}

      {activeTab === 'products' && renderProductCollection(false)}
      {activeTab === 'archive' && renderProductCollection(true)}

      {activeTab === 'week' && (
        <div
          className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 pb-28"
          data-testid="bag-week-tab"
        >
          <div className="px-1">
            <h2 className="text-text-primary font-serif text-[20px] font-bold">
              {t('cosmeticBag.today.tab.week')}
            </h2>
            {uvLoading && (
              <p className="text-text-tertiary mt-1 text-[11px]">
                {t('cosmeticBag.cards.uvLoading')}
              </p>
            )}
          </div>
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
        </div>
      )}

      {activeTab === 'customize' && (
        <div
          className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 pb-28"
          data-testid="bag-customize-tab"
        >
          <div className="flex items-center justify-between gap-3 px-1">
            <div>
              <h2 className="text-text-primary font-serif text-[20px] font-bold">
                {t('cosmeticBag.today.customizeTitle')}
              </h2>
              <p className="text-text-secondary mt-1 text-[12px]">
                {t('cosmeticBag.mentor.subtitle')}
              </p>
            </div>
            <button
              data-testid="bag-customize-wizard"
              onClick={() => setWizard({ cardId: activeCard?.id })}
              className="border-border-main text-text-secondary hover:bg-surface-secondary min-h-11 shrink-0 rounded-xl border px-3 py-2 text-[12px] font-medium"
            >
              {t('cosmeticBag.cards.setGoals')}
            </button>
          </div>

          <button
            data-testid="cosmetic-bag-audit"
            onClick={() => setShowAudit(true)}
            className="border-border-main bg-surface text-text-primary hover:border-primary flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-[12px] font-bold"
          >
            <ClipboardCheck size={16} />
            {t('cosmeticBag.today.reviewChanges')}
          </button>

          {!hasGoals && (
            <div
              className="border-border-main bg-surface flex items-center gap-3 rounded-2xl border p-3"
              data-testid="bag-no-goals"
            >
              <Target size={18} className="text-primary shrink-0" />
              <p className="text-text-secondary min-w-0 flex-1 text-[12px] leading-snug">
                {t('cosmeticBag.cards.noGoalsDesc')}
              </p>
            </div>
          )}

          <PlanMessages messages={plan.warnings} lang={language} />
          {hasGoals && (
            <>
              {renderPhaseBoard('am', false)}
              {renderPhaseBoard('pm', false)}
            </>
          )}
          {hasGoals && plan.tips.length > 0 && (
            <PlanMessages
              messages={plan.tips}
              lang={language}
              titleKey="cosmeticBag.cards.tipsTitle"
            />
          )}

          {!isPremium && (
            <div
              data-testid="bag-premium-upsell"
              className="border-status-warning-border bg-status-warning-light flex items-start gap-3 rounded-2xl border p-4"
            >
              <div className="bg-surface/80 flex h-10 w-10 shrink-0 items-center justify-center rounded-full">
                <Crown size={18} className="text-status-warning" />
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
                  className="mt-2 min-h-11 rounded-lg bg-[#9A5B00] px-3.5 py-1.5 text-[12px] font-bold text-white shadow-sm transition-all hover:bg-[#7F4A00] active:scale-95"
                >
                  {t('cosmeticBag.premiumDeepCta')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      {showAddModal && (
        <AddProductModalComponent
          initialTimeOfDay={addDest}
          onClose={() => setShowAddModal(false)}
        />
      )}
      {editingItem && (
        <EditProductModal product={editingItem} onClose={() => setEditingItem(null)} />
      )}
      {editingSlot && <EditSlotModal slot={editingSlot} onClose={() => setEditingSlot(null)} />}
      {fillingSlot && <SlotFillModal slot={fillingSlot} onClose={() => setFillingSlot(null)} />}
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
      <ConfirmModal
        isOpen={!!confirmState}
        title={confirmState?.title ?? ''}
        message={confirmState?.message ?? ''}
        confirmText={String(t('common.delete'))}
        cancelText={String(t('common.cancel'))}
        isDestructive
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          confirmState?.onConfirm();
          setConfirmState(null);
        }}
      />
    </div>
  );
}
