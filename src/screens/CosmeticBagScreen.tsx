import React, { useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useGoBack } from '../hooks/useGoBack';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import {
  AlertTriangle,
  ClipboardCheck,
  Crown,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Target,
} from 'lucide-react';
import type { CosmeticBagItem, ProductType, RoutineType } from '../types';
import {
  RoutineBoard,
  AddProductModal as AddProductModalComponent,
  EditProductModal,
  EditSlotModal,
  RoutineWizard,
  ScenarioSwitcher,
  PlanMessages,
  BagAuditModal,
  SlotFillModal,
} from '../components/routine';
import type { SlotActions, MissingSlotActions } from '../components/routine';
import type { PlanSlot } from '../services/routine';
import { GuestPrompt } from '../components/auth/GuestPrompt';
import { ConfirmModal } from '../components/common';
import { CareArt } from '../components/care/CareArt';
import { CareShelf } from '../components/care/CareShelf';
import { CareToday } from '../components/care/CareToday';
import { heldIds } from '../services/care/careDay';
import { translateGoal } from '../components/routine/planUtils';
import {
  IconButton,
  PrimaryButton,
  Row,
  RowGroup,
  ScreenHeader,
  SectionTitle,
  Segmented,
} from '../components/ui';
import { analyzeProductLocally } from '../services/localAnalysisService';
import { findCatalogProduct } from '../services/match/catalogAnalysis';
import { getProductTypeLabel } from '../utils/translationUtils';
import { SteamWishlistView } from '../components/match/SteamWishlistView';
import { useWishlistStore } from '../services/match/wishlistStore';
import { countShelfInternalConflicts } from '../services/shelfCompatibility';
import { useRoutinePlan } from '../hooks/useRoutinePlan';
import { matchShelfForProductType } from '../services/match/routineBuilder';
import { parseMatchQuery } from '../services/match/query/parseMatchQuery';
import { encodeSearchState } from '../services/match/query/queryCodec';

const VIEWS = ['today', 'shelf', 'wishlist', 'tune'] as const;
type View = (typeof VIEWS)[number];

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
    profile,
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
      profile: s.profile,
      language: s.profile.language,
      activeCard: s.scenarios.find((sc) => sc.id === s.activeScenarioId) ?? null,
      subscriptionTier: s.subscriptionTier,
      subscriptionExpiry: s.subscriptionExpiry,
      markBagAnalyzed: s.markBagAnalyzed,
      setDayEdit: s.setDayEdit,
    })),
  );
  const { t } = useTranslation(language);
  const { plan, uv } = useRoutinePlan();
  const navigate = useNavigate();
  const goBack = useGoBack();

  // Вкладка живёт в адресе: «назад» из карточки средства возвращает туда же.
  const [searchParams, setSearchParams] = useSearchParams();
  const time = searchParams.get('time');
  const view = VIEWS.find((id) => id === searchParams.get('tab')) ?? 'today';
  const setView = (next: View) =>
    setSearchParams(next === 'today' ? {} : { tab: next }, { replace: true });
  const wishlistItems = useWishlistStore((s) => s.items);
  const wishlistEntries = useWishlistStore((s) => s.entries);
  const removeFromWishlist = useWishlistStore((s) => s.removeFromWishlist);
  const setWishlistNote = useWishlistStore((s) => s.setWishlistNote);
  const moveWishlistItem = useWishlistStore((s) => s.moveWishlistItem);
  const setCurrentAnalysis = useAppStore((s) => s.setCurrentAnalysis);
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

  /* Средства «на полке» без назначенного времени — подсказываем их в недостающих слотах,
     кроме тех, что движок отложил из-за аллергии или беременности. */
  const shelfItems = useMemo(() => {
    const held = heldIds(plan);
    return cosmeticBag.filter((i) => i.timeOfDay === 'shelf' && !i.archived && !held.has(i.id));
  }, [cosmeticBag, plan]);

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
  const cardGoals = activeCard?.goals ?? [];
  const hasGoals = cardGoals.length > 0;

  const active = useMemo(() => cosmeticBag.filter((item) => !item.archived), [cosmeticBag]);
  const isEmpty = active.length === 0 && !hasGoals;

  const findByType = (type: ProductType) => {
    const shelf = matchShelfForProductType(type);
    if (!shelf) return navigate('/match');
    const facets = {
      ...parseMatchQuery('', []),
      category: shelf.cat,
      hairSub: shelf.hairSub,
      explicit: ['category', ...(shelf.hairSub ? ['hairSub' as const] : [])] as (
        | 'category'
        | 'hairSub'
      )[],
    };
    navigate(`/match?${new URLSearchParams(encodeSearchState(facets, 'relevance')).toString()}`);
  };

  const openItem = async (item: CosmeticBagItem) => {
    if (item.catalogProductId) {
      const found = await findCatalogProduct(item.catalogProductId).catch(() => undefined);
      if (found) return navigate(`/product/${encodeURIComponent(found.i)}`);
    }
    if (!item.rawComposition?.trim()) return setEditingItem(item);
    try {
      const analysis = await analyzeProductLocally(
        item.rawComposition,
        item.productType,
        getProductTypeLabel(t, item.productType),
        profile,
        item.name,
      );
      setCurrentAnalysis({ ...analysis, productName: item.name });
      navigate('/result');
    } catch {
      setEditingItem(item);
    }
  };

  const askDelete = (item: { id: string; name?: string }) =>
    setConfirmState({
      title: String(t('cosmeticBag.menuDelete')),
      message: String(t('cosmeticBag.menuDeleteConfirm')),
      onConfirm: () => {
        removeFromCosmeticBag(item.id);
        addToast(String(t('cosmeticBag.removedToast')), 'success');
      },
    });

  const renderPhaseBoard = (phase: 'am' | 'pm') => (
    <RoutineBoard
      phase={phase}
      slots={phase === 'am' ? plan.am : plan.pm}
      lang={language}
      onAddProduct={() => openAdd(phase)}
      shelfItems={shelfItems}
      slotActions={slotActions}
      missingSlotActions={missingSlotActions}
    />
  );

  const pairing = active.length >= 2 && (
    <RowGroup testId="shelf-compat-summary">
      <Row
        icon={internalConflictCount > 0 ? AlertTriangle : ShieldCheck}
        title={
          internalConflictCount > 0
            ? t('care.pairIssues', { count: internalConflictCount })
            : t('care.pairOk')
        }
        value={t('care.pairOpen')}
        onClick={() => setShowAudit(true)}
      />
    </RowGroup>
  );

  return (
    <div
      className="bg-background scroll-stable relative flex min-h-0 flex-1 flex-col overflow-y-auto pb-8 lg:pb-10"
      data-testid="care-screen"
    >
      {view === 'tune' ? (
        <ScreenHeader
          title={t('care.tune')}
          onBack={() => setView('today')}
          backTestId="care-tune-close"
        />
      ) : (
        <ScreenHeader
          title={t('care.title')}
          onBack={goBack}
          actions={
            <>
              <IconButton
                icon={SlidersHorizontal}
                label={t('care.tune')}
                data-testid="bag-tab-customize"
                onClick={() => setView('tune')}
              />
              <IconButton
                icon={Plus}
                solid
                label={t('care.add')}
                data-testid="shelf-quick-add"
                onClick={() => openAdd('shelf')}
              />
            </>
          }
        >
          <Segmented
            className="mt-4"
            label={t('care.sections')}
            value={view}
            onChange={setView}
            options={[
              { id: 'today', label: t('care.tabToday'), testId: 'bag-tab-today' },
              {
                id: 'shelf',
                label: t('care.tabShelf'),
                count: active.length,
                testId: 'bag-tab-products',
              },
              {
                id: 'wishlist',
                label: t('care.tabWish'),
                count: wishlistItems.length,
                testId: 'shelf-tab-wishlist',
              },
            ]}
          />
        </ScreenHeader>
      )}

      <GuestPrompt context="cosmeticbag" dismissible />

      <div className="mx-auto w-full max-w-5xl px-5 pt-2">
        {view === 'today' &&
          (isEmpty ? (
            <div
              className="flex flex-col items-center pt-4 text-center"
              data-testid="bag-empty-today"
            >
              <CareArt className="w-64" />
              <h2 className="text-text-primary mt-5 font-serif text-[25px] font-bold">
                {t('care.introTitle')}
              </h2>
              <p className="text-text-secondary mt-2 max-w-80 text-[15px] leading-relaxed">
                {t('care.introText')}
              </p>
              <div className="mt-6 w-full max-w-80 space-y-2.5">
                <PrimaryButton data-testid="bag-add-inline" onClick={() => openAdd('shelf')}>
                  <Plus size={18} aria-hidden /> {t('care.add')}
                </PrimaryButton>
                <PrimaryButton
                  tone="soft"
                  data-testid="cosmetic-bag-wizard"
                  onClick={() => setWizard({ cardId: activeCard?.id })}
                >
                  {t('care.introBuild')}
                </PrimaryButton>
              </div>
            </div>
          ) : (
            <CareToday
              plan={plan}
              uv={uv}
              items={cosmeticBag}
              goals={cardGoals}
              onBuild={() => setWizard({ cardId: activeCard?.id })}
              onOpen={(item) => void openItem(item)}
              onFind={(slot) => slot.missingSlot && findByType(slot.missingSlot.type)}
              onReplace={(item) => findByType(item.productType)}
              onFixAllergy={() => navigate('/profile', { state: { edit: 'allergies' } })}
              onEditDay={(idx, kind) => setDayEdit(idx, { eveningKind: kind })}
              initialPhase={time === 'am' || time === 'pm' ? time : undefined}
            >
              {pairing}
            </CareToday>
          ))}

        {view === 'shelf' && (
          <CareShelf
            items={cosmeticBag}
            onAdd={() => openAdd('shelf')}
            onClear={() =>
              setConfirmState({
                title: String(t('cosmeticBag.clearBag')),
                message: String(t('cosmeticBag.clearBagConfirm')),
                onConfirm: () => clearCosmeticBag(),
              })
            }
            onOpen={(item) => void openItem(item)}
            onEdit={setEditingItem}
            onArchive={archiveCosmeticBagItem}
            onUnarchive={unarchiveCosmeticBagItem}
            onMove={moveItemTimeOfDay}
            onDelete={(id) => askDelete({ id })}
          />
        )}

        {view === 'wishlist' && (
          <SteamWishlistView
            entries={wishlistEntries}
            cosmeticBag={cosmeticBag}
            lang={language}
            t={t}
            onAddToBag={addToCosmeticBag}
            onRemove={removeFromWishlist}
            onSetNote={setWishlistNote}
            onMoveItem={moveWishlistItem}
            onToast={addToast}
          />
        )}

        {view === 'tune' && (
          <div className="space-y-7" data-testid="bag-customize-tab">
            <section className="space-y-3">
              <SectionTitle hint={t('care.cardsHint')}>{t('care.cards')}</SectionTitle>
              <ScenarioSwitcher language={language} />
            </section>
            <RowGroup>
              <Row
                icon={Target}
                title={t('cosmeticBag.cards.setGoals')}
                value={cardGoals.map((goal) => translateGoal(t, goal)).join(', ')}
                testId="bag-customize-wizard"
                onClick={() => setWizard({ cardId: activeCard?.id })}
              />
              <Row
                icon={ClipboardCheck}
                title={t('cosmeticBag.today.reviewChanges')}
                testId="cosmetic-bag-audit"
                onClick={() => setShowAudit(true)}
              />
            </RowGroup>
            {hasGoals && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
                {renderPhaseBoard('am')}
                {renderPhaseBoard('pm')}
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
      </div>

      {/* Modals */}
      {showAddModal && (
        <AddProductModalComponent
          initialTimeOfDay={addDest}
          onClose={() => setShowAddModal(false)}
          onFindInCatalog={() => navigate('/match')}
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
