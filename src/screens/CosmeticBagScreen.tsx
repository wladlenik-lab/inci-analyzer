import React, { useEffect, useState, useMemo, useRef } from 'react';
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
        className="border-border-main text-text-secondary hover:bg-surface-secondary mt-2 flex min-h-11 items-center gap-2 rounded-xl border px-6 py-2.5 text-[13px] font-medium transition-colors"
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
        className="border-border-main text-text-secondary hover:bg-surface-secondary mt-2 flex min-h-11 items-center gap-2 rounded-xl border px-6 py-2.5 text-[13px] font-medium transition-colors"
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
                // Удаление необратимо (в отличие от архива) — просим подтверждение.
                if (
                  typeof window !== 'undefined' &&
                  !window.confirm(String(t('cosmeticBag.menuDeleteConfirm')))
                ) {
                  setMenuOpen(false);
                  return;
                }
                onDelete(item.id);
                setMenuOpen(false);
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
    [dismissSlot],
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

  /* Ручные правки вечеров теперь применяются внутри движка (buildWeekly): он
   * пересобирает шаги дня под выбранную тему, поэтому здесь нужен только план —
   * прежняя пост-обработка меняла лишь eveningKind и рассинхронизировала шаги. */
  const editedPlan = plan;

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
        onDelete={(id) => {
          removeFromCosmeticBag(id);
          addToast(String(t('cosmeticBag.removedToast')), 'success');
        }}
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
        {/* Иконки вместо подписанных кнопок, и строка без переноса. Замер
            13.10.2026: «Проверить косметичку» (198 px) + зазор + «Подобрать
            рутину» (163 px) требовали 369 px при 350 px доступных на 390-пиксельном
            экране; обе кнопки `shrink-0`, поэтому `flex-wrap` лишь переносил ряд
            под заголовок, а на 375/320 px правая кнопка всё равно обрезалась
            оболочкой. Подписи живут в aria-label + title и возвращаются при
            ширине ≥ 430 px. */}
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-text-primary min-w-0 flex-1 truncate font-serif text-[24px] font-bold">
            {t('tabs.bag')}
          </h1>
          <div className="flex shrink-0 items-center gap-1.5">
            {/* «Очистить косметичку» ушло из шапки: необратимое действие на
                видном месте рядом с «добавить» — это ловушка, а не функция.
                Переехало во вкладку «Все средства», где список и чистят.
                Плюсик шапки ушёл следом (фидбек 07.10.2026): внизу списка, на
                пустых вкладках и у слота рутины уже есть «Добавить средство» —
                две кнопки одного действия только спорят, куда именно попадёт
                средство (в шапку или в конец списка). */}
            <button
              data-testid="cosmetic-bag-audit"
              onClick={() => setShowAudit(true)}
              aria-label={String(t('cosmeticBag.audit.button'))}
              title={String(t('cosmeticBag.audit.button'))}
              className="border-border-main text-text-secondary hover:border-primary hover:text-primary flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border text-[13px] font-medium transition-colors min-[430px]:w-auto min-[430px]:px-3"
            >
              <ClipboardCheck size={16} />
              <span className="hidden min-[430px]:inline">{t('cosmeticBag.audit.button')}</span>
            </button>
            <button
              data-testid="cosmetic-bag-wizard"
              onClick={() => setWizard({ cardId: activeCard?.id })}
              aria-label={String(t('cosmeticBag.pickRoutine'))}
              title={String(t('cosmeticBag.pickRoutine'))}
              className="bg-primary text-text-on-primary hover:bg-primary-dark flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl text-[13px] font-medium transition-colors min-[430px]:w-auto min-[430px]:px-3"
            >
              <Sparkles size={16} />
              <span className="hidden min-[430px]:inline">{t('cosmeticBag.pickRoutine')}</span>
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
          <div className="mt-3 flex items-center justify-between gap-2 px-1">
            <span className="text-text-tertiary text-[11px] font-bold tracking-widest uppercase">
              {t('cosmeticBag.allProducts')}
            </span>
            <div className="flex items-center gap-1">
              {cosmeticBag.length > 0 && (
                <button
                  data-testid="cosmetic-bag-clear"
                  onClick={() => {
                    // Необратимо (в отличие от архива) — спрашиваем подтверждение.
                    if (window.confirm(String(t('cosmeticBag.clearBagConfirm')))) {
                      clearCosmeticBag();
                    }
                  }}
                  className="text-text-tertiary hover:text-status-danger flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-colors hover:bg-red-50"
                >
                  <Trash2 size={12} />
                  {t('cosmeticBag.clearBag')}
                </button>
              )}
              <button
                onClick={() => setShowArchived(!showArchived)}
                className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-bold transition-all ${showArchived ? 'bg-primary/10 text-primary' : 'text-text-tertiary hover:text-text-secondary'}`}
              >
                <Archive size={12} />
                {showArchived ? t('cosmeticBag.hideArchive') : t('cosmeticBag.showArchive')}
              </button>
            </div>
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
                data-testid="bag-add-inline"
                onClick={() => openAdd('shelf')}
                className="bg-primary hover:bg-primary-dark mt-5 flex min-h-11 items-center gap-2 rounded-xl px-6 py-3 font-medium text-white transition-colors"
              >
                <Plus size={18} /> {t('cosmeticBag.addProductBtn')}
              </button>
              <button
                onClick={() => setWizard({})}
                className="border-border-main text-text-secondary hover:bg-surface-secondary mt-2 flex min-h-11 items-center gap-2 rounded-xl border px-6 py-2.5 text-[13px] font-medium transition-colors"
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
              className="border-border-light text-text-tertiary hover:border-primary hover:text-primary mt-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed px-3 py-2.5 text-[12px] font-medium transition-colors"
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
              <EmptyAM onAdd={() => openAdd('am')} onWizard={() => setWizard({})} lang={language} />
            ) : (
              <EmptyPM onAdd={() => openAdd('pm')} onWizard={() => setWizard({})} lang={language} />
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

          {/* Цели не выбраны → одна компактная строка, а не карточка на экран:
              под ней уже лежит план недели, и раньше оффер «выбери цели»
              выталкивал его из первого экрана (фидбек: «много мусора, суть
              ниже сгиба»). Премиум-блок уехал вниз списка по той же причине. */}
          {!hasGoals && !showIntro && (
            <div
              className="border-border-main bg-surface flex items-center gap-3 rounded-2xl border p-3"
              data-testid="bag-no-goals"
            >
              <Target size={18} className="text-primary shrink-0" />
              <p className="text-text-secondary min-w-0 flex-1 text-[12px] leading-snug">
                {t('cosmeticBag.cards.noGoalsDesc')}
              </p>
              <button
                onClick={() => setWizard({ cardId: activeCard?.id })}
                className="text-primary shrink-0 rounded-lg px-2 py-1.5 text-[12px] font-bold active:scale-95"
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

          {/* Премиум — ВНИЗУ списка, после плана, советов и своих средств.
              Раньше он стоял первым и выталкивал сам план недели за первый
              экран: открыть косметичку и увидеть не уход, а продажу. */}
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
                  className="mt-2 min-h-11 rounded-lg bg-amber-500 px-3.5 py-1.5 text-[12px] font-bold text-white shadow-sm transition-all hover:bg-amber-600 active:scale-95"
                >
                  {t('cosmeticBag.premiumDeepCta')}
                </button>
              </div>
            </div>
          )}

          {/* Кнопка добавления всегда на месте: и на пустой вкладке, и на собранной. */}
          <button
            data-testid="bag-add-inline"
            onClick={() => openAdd(activeTab)}
            className="border-border-light text-text-tertiary hover:border-primary hover:text-primary flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed px-3 py-2.5 text-[12px] font-medium transition-colors"
          >
            <Plus size={14} /> {t('cosmeticBag.addProductBtn')}
          </button>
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
    </div>
  );
}
