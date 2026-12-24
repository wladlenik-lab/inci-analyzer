import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { clsx } from 'clsx';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import {
  Plus,
  Package,
  Edit3,
  Sparkles,
  Archive,
  Trash2,
  Sun,
  Target,
  Crown,
  ClipboardCheck,
  CalendarDays,
  Heart,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  X,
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
  ProductRow,
} from '../components/routine';
import type { SlotActions, MissingSlotActions } from '../components/routine';
import type { PlanSlot } from '../services/routine';
import { GuestPrompt } from '../components/auth/GuestPrompt';
import {
  ConfirmModal,
  EmptyState,
  MetricPill,
  SemanticBadge,
  SurfaceCard,
} from '../components/common';
import { ProductImage } from '../components/match/ProductImage';
import { useWishlistStore } from '../services/match/wishlistStore';
import { brandSlugForProduct, canonicalBrandOf } from '../services/match/brandCatalog';
import { matchProductType, phaseToTimeOfDay, toBagItem } from '../services/match/routineBuilder';
import {
  countShelfInternalConflicts,
  evaluateShelfCompatibility,
} from '../services/shelfCompatibility';
import { compareByLadder, isOccasionalType, isHairType } from '../data/goalSynergy';
import { useRoutinePlan } from '../hooks/useRoutinePlan';
import { matchShelfForProductType } from '../services/match/routineBuilder';
import { parseMatchQuery } from '../services/match/query/parseMatchQuery';
import { encodeSearchState } from '../services/match/query/queryCodec';

type TabId = 'today' | 'products' | 'week' | 'customize' | 'archive';

const DAILY_STEP_LIMIT = 5;

export function CosmeticBagScreen() {
  const {
    cosmeticBag,
    archiveCosmeticBagItem,
    unarchiveCosmeticBagItem,
    moveItemTimeOfDay,
    clearCosmeticBag,
    removeFromCosmeticBag,
    addToCosmeticBag,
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
      addToCosmeticBag: s.addToCosmeticBag,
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
  const lang = language === 'en' ? 'en' : 'ru';
  const { plan, uvLoading } = useRoutinePlan();
  const navigate = useNavigate();

  const [shelfView, setShelfView] = useState<'shelf' | 'wishlist'>('shelf');
  const wishlistItems = useWishlistStore((s) => s.items);
  const removeFromWishlist = useWishlistStore((s) => s.removeFromWishlist);
  const internalConflictCount = useMemo(
    () => countShelfInternalConflicts(cosmeticBag),
    [cosmeticBag],
  );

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

  const renderRows = (items: CosmeticBagItem[]) => (
    <div className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:items-start">
      {items.map((item) => (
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
      ))}
    </div>
  );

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
      {/* Compact single-surface header: title + 2-segment My Shelf / Want to buy switcher */}
      <div className="bg-surface border-border-light border-b px-4 pt-4 pb-3 sm:px-5">
        <div className="flex items-center justify-between gap-2">
          <h1 className="heading-ui text-text-primary truncate text-[21px]">{t('shelf.title')}</h1>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => openAdd('shelf')}
              data-testid="shelf-quick-add"
              className="bg-primary text-text-on-primary hover:bg-primary-dark flex h-9 items-center gap-1 rounded-xl px-3 font-sans text-[12px] font-semibold transition-colors"
            >
              <Plus size={14} />
              <span>{t('cosmeticBag.addProductBtn')}</span>
            </button>
          </div>
        </div>

        {/* Top 2-section segmented bar: On Shelf vs Want to buy (Wishlist) */}
        <div
          className="bg-surface-secondary mt-3 grid grid-cols-2 gap-1 rounded-xl p-1"
          role="tablist"
          aria-label={String(t('shelf.title'))}
          data-testid="shelf-primary-tabs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={shelfView === 'shelf'}
            data-testid="shelf-tab-owned"
            onClick={() => setShelfView('shelf')}
            className={clsx(
              'flex h-9 items-center justify-center gap-1.5 rounded-lg font-sans text-[13px] font-semibold transition-colors',
              shelfView === 'shelf'
                ? 'bg-surface text-text-primary shadow-xs'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            <Package size={14} />
            <span>{t('shelf.tabOnShelf')}</span>
            <span className="metric-value text-text-tertiary text-[11px]">
              ({cosmeticBag.filter((i) => !i.archived).length})
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={shelfView === 'wishlist'}
            data-testid="shelf-tab-wishlist"
            onClick={() => setShelfView('wishlist')}
            className={clsx(
              'flex h-9 items-center justify-center gap-1.5 rounded-lg font-sans text-[13px] font-semibold transition-colors',
              shelfView === 'wishlist'
                ? 'bg-surface text-text-primary shadow-xs'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            <Heart size={14} />
            <span>{t('shelf.tabWishlist')}</span>
            {wishlistItems.length > 0 && (
              <span className="metric-value bg-primary-soft text-primary rounded-full px-1.5 py-0.5 text-[10px] font-bold">
                {wishlistItems.length}
              </span>
            )}
          </button>
        </div>

        {shelfView === 'shelf' && (
          <div className="mt-2.5 space-y-2">
            <ScenarioSwitcher language={language} />

            {/* Slim single-line sub-navigation pills (keeps all bag-tab-* testids intact) */}
            <nav aria-label={String(t('cosmeticBag.today.navigation'))}>
              <div className="grid grid-cols-4 gap-1">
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
                      className={clsx(
                        'relative flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1.5 text-center font-sans text-[10px] leading-[1.15] font-semibold transition-colors sm:min-h-9 sm:flex-row sm:gap-1 sm:text-[11px]',
                        isActive
                          ? 'border-primary/30 bg-primary-soft text-primary'
                          : 'border-border-light bg-surface-subtle text-text-secondary hover:text-text-primary',
                      )}
                    >
                      <span className="inline-flex items-center gap-1">
                        <Icon size={13} className="shrink-0" />
                        {count > 0 && (
                          <span className="metric-value text-[10px] opacity-80">{count}</span>
                        )}
                      </span>
                      <span className="w-full sm:w-auto">
                        {t(`cosmeticBag.today.tab.${tabId}`)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </nav>
          </div>
        )}
      </div>

      <GuestPrompt context="cosmeticbag" dismissible />

      {/* Wishlist («Хочу купить») View with live shelf compatibility + 1-tap Bought → Move to shelf */}
      {shelfView === 'wishlist' && (
        <div
          className="scroll-stable min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 pb-28 lg:pb-10"
          data-testid="shelf-wishlist-tab"
        >
          {wishlistItems.length === 0 ? (
            <EmptyState
              icon={Heart}
              title={String(t('shelf.wishlistEmpty'))}
              description={String(t('shelf.wishlistEmptyDesc'))}
              actionLabel={String(t('shelf.goToMatch'))}
              onAction={() => navigate('/match')}
            />
          ) : (
            <SurfaceCard padded={false} className="divide-border-light divide-y overflow-hidden">
              {wishlistItems.map((product) => {
                const inci = product.face?.rawInci?.length ? product.face.rawInci : product.ci;
                const compat = evaluateShelfCompatibility(inci, cosmeticBag);
                const brandName = canonicalBrandOf(product);
                const brandSlug = brandSlugForProduct(product);
                return (
                  <div
                    key={product.i}
                    data-testid="shelf-wishlist-row"
                    className="flex flex-col gap-2.5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="bg-surface-secondary flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl">
                        <ProductImage src={product.img} alt={product.n} brand={brandName} />
                      </div>
                      <div className="min-w-0 flex-1">
                        {brandSlug && (
                          <button
                            type="button"
                            onClick={() => navigate(`/brand/${brandSlug}`)}
                            className="text-primary block max-w-full truncate font-sans text-[11px] font-semibold uppercase hover:underline"
                          >
                            {brandName}
                          </button>
                        )}
                        <p className="text-text-primary truncate font-sans text-[14px] font-semibold">
                          {product.n}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {typeof product.q === 'number' && product.q > 0 && (
                            <MetricPill
                              label="INCI"
                              value={product.q}
                              tone={
                                product.q >= 80 ? 'good' : product.q >= 60 ? 'warning' : 'danger'
                              }
                            />
                          )}
                          {compat.status === 'conflict' && (
                            <SemanticBadge tone="warning">
                              <AlertTriangle size={11} />
                              {t('shelf.compatWithShelfWarn')}
                            </SemanticBadge>
                          )}
                          {compat.status === 'compatible' && (
                            <SemanticBadge tone="good">
                              <ShieldCheck size={11} />
                              {t('shelf.compatWithShelfOk')}
                            </SemanticBadge>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        data-testid={`wishlist-move-to-shelf-${product.i}`}
                        onClick={() => {
                          const type = matchProductType(product);
                          const tod = phaseToTimeOfDay(type === 'spf' ? ['am'] : ['am', 'pm']);
                          addToCosmeticBag(toBagItem(product, type, tod));
                          removeFromWishlist(product.i);
                          addToast(
                            String(t('shelf.movedToShelfToast', { name: product.n })),
                            'success',
                          );
                        }}
                        className="bg-primary text-text-on-primary hover:bg-primary-dark flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 font-sans text-[12px] font-semibold transition-colors sm:flex-initial"
                      >
                        <span>{t('shelf.boughtMoveToShelf')}</span>
                        <ArrowRight size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromWishlist(product.i)}
                        aria-label={String(t('common.delete'))}
                        className="border-border-light bg-surface text-text-tertiary hover:text-status-danger flex h-9 w-9 items-center justify-center rounded-xl border transition-colors"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </SurfaceCard>
          )}
        </div>
      )}

      {/* On-Shelf Content */}
      {shelfView === 'shelf' && activeTab === 'today' && (
        <div
          className="scroll-stable min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 pb-28 lg:pb-10"
          data-testid="bag-today-tab"
        >
          {/* Live Shelf Compatibility Summary Card */}
          {cosmeticBag.filter((i) => !i.archived).length >= 2 && (
            <SurfaceCard
              className="flex items-center justify-between gap-3 py-3"
              data-testid="shelf-compat-summary"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div
                  className={clsx(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                    internalConflictCount > 0
                      ? 'bg-status-warning-light text-status-warning'
                      : 'bg-status-good-light text-status-good',
                  )}
                >
                  {internalConflictCount > 0 ? (
                    <AlertTriangle size={17} />
                  ) : (
                    <ShieldCheck size={17} />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-text-primary font-sans text-[13px] font-semibold">
                    {internalConflictCount > 0
                      ? t('shelf.compatConflicts', { count: internalConflictCount })
                      : t('shelf.compatOk')}
                  </div>
                  <p className="text-text-secondary line-clamp-2 font-sans text-[11px] leading-snug">
                    {lang === 'en'
                      ? internalConflictCount > 0
                        ? 'Review pairing notes in routine audit'
                        : t('shelf.compatOkDesc')
                      : internalConflictCount > 0
                        ? 'Откройте аудит полки, чтобы развести активы по времени'
                        : t('shelf.compatOkDesc')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAudit(true)}
                className="text-primary shrink-0 font-sans text-[12px] font-semibold hover:underline"
              >
                {t('cosmeticBag.today.reviewChanges')}
              </button>
            </SurfaceCard>
          )}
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
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
                    {renderPhaseBoard('am', true)}
                    {renderPhaseBoard('pm', true)}
                  </div>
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

      {shelfView === 'shelf' && activeTab === 'products' && renderProductCollection(false)}
      {shelfView === 'shelf' && activeTab === 'archive' && renderProductCollection(true)}

      {shelfView === 'shelf' && activeTab === 'week' && (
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

      {shelfView === 'shelf' && activeTab === 'customize' && (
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
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
              {renderPhaseBoard('am', false)}
              {renderPhaseBoard('pm', false)}
            </div>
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
