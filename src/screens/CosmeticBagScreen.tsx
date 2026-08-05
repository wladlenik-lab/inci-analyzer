import React, { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useShallow } from "zustand/react/shallow";
import { useAppStore } from "../store";
import { useTranslation, Language } from "../i18n";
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
} from "lucide-react";
import type { CosmeticBagItem } from "../types";
import { RoutineBoard, AddProductModal as AddProductModalComponent, EditProductModal, RoutineWizard, WeeklyPlan, ScenarioSwitcher, PlanMessages } from "../components/routine";
import type { SlotActions } from "../components/routine";
import { GuestPrompt } from '../components/auth/GuestPrompt';
import { getProductTypeLabel } from '../utils/translationUtils';
import { useRoutinePlan } from "../hooks/useRoutinePlan";

type TabId = "am" | "pm" | "products";

/* ── Empty-state helpers for the AM/PM tabs ── */
function EmptyAM({ onAdd, onWizard, lang }: { onAdd: () => void; onWizard: () => void; lang: Language }) {
  const { t } = useTranslation(lang);
  return (
    <div className="flex flex-col items-center justify-center px-5 py-8" data-testid="bag-empty-am">
      <div className="w-16 h-16 rounded-2xl bg-amber-50 flex items-center justify-center mb-4">
        <Sun size={28} className="text-amber-400" />
      </div>
      <h3 className="font-sans font-bold text-[18px] text-text-primary">{t("cosmeticBag.emptyAmTitle")}</h3>
      <p className="text-[13px] text-text-secondary text-center mt-2 max-w-[280px] leading-relaxed">
        {t("cosmeticBag.emptyAmDesc")}
      </p>
      <p className="text-[12px] text-text-tertiary text-center mt-4 max-w-[280px]">
        {t("cosmeticBag.emptyAmSpfNote")}
      </p>
      <button onClick={onAdd} className="mt-6 px-6 py-3 rounded-xl bg-primary text-white font-medium flex items-center gap-2 hover:bg-primary-dark transition-colors">
        <Plus size={18} /> {t("cosmeticBag.addProductBtn")}
      </button>
      <button onClick={onWizard} className="mt-2 px-6 py-2.5 rounded-xl border border-border-main text-text-secondary text-[13px] font-medium flex items-center gap-2 hover:bg-surface-secondary transition-colors">
        <Sparkles size={14} /> {t("cosmeticBag.pickRoutine")}
      </button>
    </div>
  );
}

function EmptyPM({ onAdd, onWizard, lang }: { onAdd: () => void; onWizard: () => void; lang: Language }) {
  const { t } = useTranslation(lang);
  return (
    <div className="flex flex-col items-center justify-center px-5 py-8" data-testid="bag-empty-pm">
      <div className="w-16 h-16 rounded-2xl bg-indigo-50 flex items-center justify-center mb-4">
        <Moon size={28} className="text-indigo-400" />
      </div>
      <h3 className="font-sans font-bold text-[18px] text-text-primary">{t("cosmeticBag.emptyPmTitle")}</h3>
      <p className="text-[13px] text-text-secondary text-center mt-2 max-w-[280px] leading-relaxed">
        {t("cosmeticBag.emptyPmDesc")}
      </p>
      <p className="text-[12px] text-text-tertiary text-center mt-4 max-w-[280px]">
        {t("cosmeticBag.emptyPmNote")}
      </p>
      <button onClick={onAdd} className="mt-6 px-6 py-3 rounded-xl bg-primary text-white font-medium flex items-center gap-2 hover:bg-primary-dark transition-colors">
        <Plus size={18} /> {t("cosmeticBag.addProductBtn")}
      </button>
      <button onClick={onWizard} className="mt-2 px-6 py-2.5 rounded-xl border border-border-main text-text-secondary text-[13px] font-medium flex items-center gap-2 hover:bg-surface-secondary transition-colors">
        <Sparkles size={14} /> {t("cosmeticBag.pickRoutine")}
      </button>
    </div>
  );
}

/* ── Single product row for "All products" tab ── */
function ProductRow({ item, onEdit, onArchive, onUnarchive, onMove, lang }: {
  item: CosmeticBagItem;
  onEdit: (i: CosmeticBagItem) => void;
  onArchive: (id: string) => void;
  onUnarchive: (id: string) => void;
  onMove: (id: string, to: "am" | "pm" | "both") => void;
  lang: Language;
}) {
  const { t } = useTranslation(lang);
  const locale = lang === "en" ? "en-GB" : "ru-RU";
  const [menuOpen, setMenuOpen] = useState(false);
  const badge = {
    am: { label: t("cosmeticBag.badgeAm"), cls: "bg-amber-50 text-amber-700" },
    pm: { label: t("cosmeticBag.badgePm"), cls: "bg-indigo-50 text-indigo-700" },
    both: { label: t("cosmeticBag.badgeBoth"), cls: "bg-green-50 text-green-700" },
    shelf: { label: t("cosmeticBag.badgeShelf"), cls: "bg-gray-50 text-gray-500" },
  }[item.timeOfDay];

  const dotColor = item.timeOfDay === "am" ? "bg-amber-400" : item.timeOfDay === "pm" ? "bg-indigo-400" : item.timeOfDay === "both" ? "bg-green-400" : "bg-gray-300";

  const addedAtText = item.addedAt
    ? new Date(item.addedAt).toLocaleDateString(locale, { day: 'numeric', month: 'short' })
    : '';
  const expiryDateFormatted = item.expiryDate
    ? new Date(item.expiryDate).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: '2-digit' })
    : '';
  const expiryText = expiryDateFormatted
    ? String(t("cosmeticBag.expiryDate")).replace("{{date}}", expiryDateFormatted)
    : '';
  const isExpired = item.expiryDate ? new Date(item.expiryDate) < new Date() : false;

  return (
    <div className="relative" data-testid="item-row">
      <div className={`flex items-center gap-3 bg-surface rounded-xl border p-3 hover:border-primary/40 transition-colors ${item.archived ? 'opacity-60 border-border-light' : 'border-border-main'}`}>
        <div className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
        <div className="flex-1 min-w-0">
          <p className="font-medium text-[14px] text-text-primary truncate">{item.name}</p>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            <span className="text-[11px] text-text-tertiary">{getProductTypeLabel(t, item.productType)}</span>
            <span className={`text-[11px] font-medium px-1.5 py-0.5 rounded-full ${badge.cls}`}>{badge.label}</span>
            {item.isPlaceholder && <span className="text-[11px] text-text-tertiary italic">{t("cosmeticBag.badgePlaceholder")}</span>}
            {item.archived && <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-500">{t("cosmeticBag.badgeArchive")}</span>}
            {isExpired && <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-red-50 text-status-danger">{t("cosmeticBag.badgeExpired")}</span>}
          </div>
          {(addedAtText || expiryText) && (
            <div className="flex items-center gap-2 mt-1">
              {addedAtText && <span className="text-[10px] text-text-tertiary">{String(t("cosmeticBag.addedAt")).replace("{{date}}", addedAtText)}</span>}
              {expiryText && <span className={`text-[10px] ${isExpired ? 'text-status-danger' : 'text-text-tertiary'}`}>{expiryText}</span>}
            </div>
          )}
        </div>
        <button onClick={() => setMenuOpen(!menuOpen)} className="p-2 text-text-tertiary hover:text-text-secondary rounded-full hover:bg-surface-secondary">
          <MoreHorizontal size={18} />
        </button>
      </div>
      {menuOpen && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setMenuOpen(false)} />
          <div className="absolute right-0 top-full mt-1 w-48 bg-surface rounded-xl border border-border-main shadow-xl z-30 py-1">
            <button onClick={() => { onEdit(item); setMenuOpen(false); }} className="w-full text-left px-4 py-2.5 text-[14px] text-text-secondary hover:bg-surface-secondary flex items-center gap-2">
              <Edit3 size={14} /> {t("cosmeticBag.menuEdit")}
            </button>
            <div className="px-3 py-1"><p className="text-[11px] text-text-tertiary uppercase tracking-wide">{t("cosmeticBag.menuMoveTo")}</p></div>
            {item.timeOfDay !== "am" && <button onClick={() => { onMove(item.id, "am"); setMenuOpen(false); }} className="w-full text-left px-4 py-2 text-[14px] text-text-secondary hover:bg-surface-secondary flex items-center gap-2"><Sun size={14} /> {t("cosmeticBag.menuMoveAm")}</button>}
            {item.timeOfDay !== "pm" && <button onClick={() => { onMove(item.id, "pm"); setMenuOpen(false); }} className="w-full text-left px-4 py-2 text-[14px] text-text-secondary hover:bg-surface-secondary flex items-center gap-2"><Moon size={14} /> {t("cosmeticBag.menuMovePm")}</button>}
            {item.timeOfDay !== "both" && <button onClick={() => { onMove(item.id, "both"); setMenuOpen(false); }} className="w-full text-left px-4 py-2 text-[14px] text-text-secondary hover:bg-surface-secondary flex items-center gap-2"><Clock size={14} /> {t("cosmeticBag.menuMoveBoth")}</button>}
            <div className="border-t border-border-light my-1" />
            {item.archived ? (
              <button onClick={() => { onUnarchive(item.id); setMenuOpen(false); }} className="w-full text-left px-4 py-2.5 text-[14px] text-text-secondary hover:bg-surface-secondary flex items-center gap-2">
                <ArchiveRestore size={14} /> {t("cosmeticBag.menuUnarchive")}
              </button>
            ) : (
              <button onClick={() => { onArchive(item.id); setMenuOpen(false); }} className="w-full text-left px-4 py-2.5 text-[14px] text-text-tertiary hover:bg-surface-secondary flex items-center gap-2">
                <Archive size={14} /> {t("cosmeticBag.menuArchive")}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function CosmeticBagScreen() {
  const { cosmeticBag, archiveCosmeticBagItem, unarchiveCosmeticBagItem, moveItemTimeOfDay, clearCosmeticBag, removeFromCosmeticBag, reorderCosmeticBagItem, addToast, language, activeCard, subscriptionTier } = useAppStore(
    useShallow((s) => ({
      cosmeticBag: s.cosmeticBag,
      archiveCosmeticBagItem: s.archiveCosmeticBagItem,
      unarchiveCosmeticBagItem: s.unarchiveCosmeticBagItem,
      moveItemTimeOfDay: s.moveItemTimeOfDay,
      clearCosmeticBag: s.clearCosmeticBag,
      removeFromCosmeticBag: s.removeFromCosmeticBag,
      reorderCosmeticBagItem: s.reorderCosmeticBagItem,
      addToast: s.addToast,
      language: s.profile.language,
      activeCard: s.scenarios.find((sc) => sc.id === s.activeScenarioId) ?? null,
      subscriptionTier: s.subscriptionTier,
    })),
  );
  const { t } = useTranslation(language);
  const { plan, uvLoading } = useRoutinePlan();
  const navigate = useNavigate();

  /* Канонический признак платной подписки — читаем из `subscriptionTier`,
     чтобы оверлей «Глубокий анализ» корректно скрывался сразу после
     выбора тарифа в модальном окне, не дожидаясь синхронизации с Supabase. */
  const isPremium = subscriptionTier === "pro" || subscriptionTier === "premium";

  /* Inline-действия редактирования шаблона (редактировать / удалить /
     переставить). Передаются в RoutineBoard, который рендерит кнопки
     на каждом слоте. Удаление — с подтверждением через confirm(), чтобы
     исключить случайный клик. */
  const slotActions: SlotActions = useMemo(
    () => ({
      onEdit: (item: CosmeticBagItem) => setEditingItem(item),
      onRemove: (item: CosmeticBagItem) => {
        const message = String(t("cosmeticBag.slotRemoveConfirm")).replace("{{name}}", item.name);
        if (window.confirm(message)) {
          removeFromCosmeticBag(item.id);
          addToast(
            String(t("cosmeticBag.slotRemovedToast")).replace("{{name}}", item.name),
            "success",
          );
        }
      },
      onReorder: (item: CosmeticBagItem, direction: "up" | "down") => {
        reorderCosmeticBagItem(item.id, direction);
      },
    }),
    [removeFromCosmeticBag, reorderCosmeticBagItem, addToast, t],
  );

  /* Средства «на полке» без назначенного времени — подсказываем их в недостающих слотах. */
  const shelfItems = useMemo(
    () => cosmeticBag.filter((i) => i.timeOfDay === "shelf" && !i.archived),
    [cosmeticBag],
  );

  const [activeTab, setActiveTab] = useState<TabId>("am");
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingItem, setEditingItem] = useState<CosmeticBagItem | null>(null);
  const [wizard, setWizard] = useState<null | { cardId?: string }>(null);
  const [showArchived, setShowArchived] = useState(false);
  /* UI-состояние календаря: движок детерминирован по дням недели, поэтому
   * листание недель/выбор дня не требуют пересчёта плана (useRoutinePlan не трогаем). */
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | undefined>(undefined);
  const [weekOffset, setWeekOffset] = useState(0);

  const cardGoals = activeCard?.goals ?? [];
  const hasGoals = cardGoals.length > 0;

  const visibleBag = useMemo(() => {
    if (showArchived) return cosmeticBag;
    return cosmeticBag.filter(i => !i.archived);
  }, [cosmeticBag, showArchived]);

  const counts = useMemo(() => ({
    am: cosmeticBag.filter(i => i.timeOfDay === "am" || i.timeOfDay === "both").length,
    pm: cosmeticBag.filter(i => i.timeOfDay === "pm" || i.timeOfDay === "both").length,
    products: cosmeticBag.length,
  }), [cosmeticBag]);

  /* Список продуктов активной фазы (am→am|both, pm→pm|both). */
  const phaseItems = useMemo(() => {
    if (activeTab === "am") return visibleBag.filter(i => i.timeOfDay === "am" || i.timeOfDay === "both");
    if (activeTab === "pm") return visibleBag.filter(i => i.timeOfDay === "pm" || i.timeOfDay === "both");
    return visibleBag;
  }, [visibleBag, activeTab]);

  /* Пустой экран встречает пользователя интро-блоком: он стоит СВЕРХУ и
   * исчезает, как только пользователь добавил шаблон (цели) или свои средства. */
  const showIntro = phaseItems.length === 0 && !hasGoals;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-background relative">
      {/* Header */}
      <div className="px-5 pt-5 pb-3 bg-surface">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-serif font-bold text-[24px] text-text-primary">{t("tabs.bag")}</h1>
          <div className="flex items-center gap-2">
            {cosmeticBag.length > 0 && (
              <button
                data-testid="cosmetic-bag-clear"
                onClick={() => {
                  if (window.confirm(String(t("cosmeticBag.clearBagConfirm")))) {
                    clearCosmeticBag();
                  }
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-text-tertiary hover:text-status-danger hover:bg-red-50 text-[12px] font-medium transition-colors"
                aria-label={String(t("cosmeticBag.clearBag"))}
                title={String(t("cosmeticBag.clearBag"))}
              >
                <Trash2 size={14} />
                <span className="hidden sm:inline">{t("cosmeticBag.clearBag")}</span>
              </button>
            )}
            <button
              data-testid="cosmetic-bag-wizard"
              onClick={() => setWizard({ cardId: activeCard?.id })}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-[13px] font-medium hover:bg-primary/20 transition-colors"
            >
              <Sparkles size={14} /> {t("cosmeticBag.pickRoutine")}
            </button>
          </div>
        </div>
        <ScenarioSwitcher language={language} />
      </div>

      <GuestPrompt context="cosmeticbag" dismissible={false} />

      {/* Tabs */}
      <div className="px-4 py-3 bg-surface border-b border-border-main/50">
        <div className="flex gap-1.5 bg-surface-secondary rounded-2xl p-1.5 shadow-inner">
          {(["am", "pm", "products"] as TabId[]).map(tabId => {
            const Icon = tabId === "am" ? Sun : tabId === "pm" ? Moon : Package;
            const label = tabId === "am" ? t("cosmeticBag.tabAm") : tabId === "pm" ? t("cosmeticBag.tabPm") : t("cosmeticBag.tabAll");
            const count = counts[tabId];
            const isActive = activeTab === tabId;
            const activeCls = tabId === "am"
              ? "bg-amber-50 text-amber-700 shadow-sm scale-[1.02]"
              : tabId === "pm"
                ? "bg-indigo-50 text-indigo-700 shadow-sm scale-[1.02]"
                : "bg-surface text-primary shadow-sm scale-[1.02]";
            return (
              <button
                key={tabId}
                data-testid={`bag-tab-${tabId}`}
                onClick={() => setActiveTab(tabId)}
                className={`flex-1 flex flex-col items-center justify-center gap-1 py-2 rounded-xl text-[11px] font-bold transition-all ${
                  isActive ? activeCls : "text-text-tertiary hover:text-text-secondary"
                }`}
              >
                <Icon size={16} className={isActive ? (tabId === "am" ? "text-amber-500" : tabId === "pm" ? "text-indigo-500" : "text-primary") : "text-text-tertiary"} />
                <span className="flex items-center gap-1">
                  {label}
                  {count > 0 && (
                    <span className={`min-w-[16px] px-1 h-4 inline-flex items-center justify-center rounded-full text-[10px] leading-none ${isActive ? "bg-surface/80" : "bg-surface text-text-tertiary"}`}>
                      {count}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
        {activeTab === "products" && (
          <div className="flex justify-between items-center mt-3 px-1">
            <span className="text-[11px] font-bold text-text-tertiary uppercase tracking-widest">
              {t("cosmeticBag.allProducts")}
            </span>
            <button
              onClick={() => setShowArchived(!showArchived)}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-bold transition-all ${showArchived ? 'bg-primary/10 text-primary' : 'text-text-tertiary hover:text-text-secondary'}`}
            >
              <Archive size={12} />
              {showArchived ? t("cosmeticBag.hideArchive") : t("cosmeticBag.showArchive")}
            </button>
          </div>
        )}
      </div>

      {/* Content */}
      {activeTab === "products" ? (
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-2 pb-24">
          {visibleBag.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full px-5">
              <div className="w-16 h-16 rounded-2xl bg-surface-secondary flex items-center justify-center mb-4">
                <Package size={28} className="text-slate-400" />
              </div>
              <h3 className="font-sans font-bold text-[18px] text-text-primary">{t("cosmeticBag.emptyProductsTitle")}</h3>
              <p className="text-[13px] text-text-secondary text-center mt-2 max-w-[280px]">
                {t("cosmeticBag.emptyProductsDesc")}
              </p>
              <button
                onClick={() => setShowAddModal(true)}
                className="mt-5 px-6 py-3 rounded-xl bg-primary text-white font-medium flex items-center gap-2 hover:bg-primary-dark transition-colors"
              >
                <Plus size={18} /> {t("cosmeticBag.addProductBtn")}
              </button>
              <button
                onClick={() => setWizard({})}
                className="mt-2 px-6 py-2.5 rounded-xl border border-border-main text-text-secondary text-[13px] font-medium flex items-center gap-2 hover:bg-surface-secondary transition-colors"
              >
                <Sparkles size={14} /> {t("cosmeticBag.pickRoutine")}
              </button>
            </div>
          ) : (
            visibleBag.map(item => (
              <ProductRow
                key={item.id}
                item={item}
                onEdit={setEditingItem}
                onArchive={archiveCosmeticBagItem}
                onUnarchive={unarchiveCosmeticBagItem}
                onMove={moveItemTimeOfDay}
                lang={language}
              />
            ))
          )}
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3 pb-24" data-testid={`bag-${activeTab}-tab`}>
          {/* Intro встречает пользователя первым и пропадает после шаблона/средств */}
          {showIntro &&
            (activeTab === "am"
              ? <EmptyAM onAdd={() => setShowAddModal(true)} onWizard={() => setWizard({})} lang={language} />
              : <EmptyPM onAdd={() => setShowAddModal(true)} onWizard={() => setWizard({})} lang={language} />)}

          {/* Mentor subtitle + UV loading hint */}
          {!showIntro && (
            <div className="px-1">
              <p className="text-[12px] text-text-secondary">{t("cosmeticBag.mentor.subtitle")}</p>
              {uvLoading && <p className="text-[11px] text-text-tertiary mt-0.5">{t("cosmeticBag.cards.uvLoading")}</p>}
            </div>
          )}

          {/* Engine warnings (critical/warning/info) — replaces the old health bar.
              На пустом экране их прячем: интро уже рассказывает про SPF и базу. */}
          {!showIntro && <PlanMessages messages={plan.warnings} lang={language} />}

          {/* Premium upsell — вернули оверлей «Глубокий анализ», который исчез вместе с HealthBar */}
          {!isPremium && (
            <div
              data-testid="bag-premium-upsell"
              className="rounded-2xl border border-amber-200 bg-linear-to-br from-amber-50 to-white p-4 flex items-start gap-3"
            >
              <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                <Crown size={18} className="text-amber-500" />
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="text-[13px] font-bold text-text-primary">{t("cosmeticBag.premiumDeepTitle")}</h4>
                <p className="text-[11px] text-text-secondary mt-0.5 leading-relaxed">{t("cosmeticBag.premiumDeepDesc")}</p>
                <button
                  data-testid="bag-premium-cta"
                  onClick={() => navigate("/profile", { state: { openPlans: true } })}
                  className="mt-2 px-3.5 py-1.5 rounded-lg bg-amber-500 text-white text-[12px] font-bold shadow-sm hover:bg-amber-600 active:scale-95 transition-all"
                >
                  {t("cosmeticBag.premiumDeepCta")}
                </button>
              </div>
            </div>
          )}

          {/* Card without goals but with own products → CTA to pick goals */}
          {!hasGoals && !showIntro && (
            <div className="rounded-2xl border border-border-main bg-surface p-4 text-center" data-testid="bag-no-goals">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-3">
                <Target size={22} className="text-primary" />
              </div>
              <h3 className="font-serif font-bold text-[16px] text-text-primary">{t("cosmeticBag.cards.noGoalsTitle")}</h3>
              <p className="text-[12px] text-text-secondary mt-1.5 leading-relaxed">{t("cosmeticBag.cards.noGoalsDesc")}</p>
              <button
                onClick={() => setWizard({ cardId: activeCard?.id })}
                className="mt-3 px-5 py-2.5 rounded-xl bg-primary text-white text-[13px] font-medium hover:bg-primary-dark transition-colors"
              >
                {t("cosmeticBag.cards.setGoals")}
              </button>
            </div>
          )}

          {/* Weekly plan from the engine — clickable calendar */}
          {hasGoals && (
            <WeeklyPlan
              plan={plan}
              bag={cosmeticBag}
              language={language}
              selectedDayIdx={selectedDayIdx}
              onSelectDay={setSelectedDayIdx}
              weekOffset={weekOffset}
              onWeekOffsetChange={setWeekOffset}
            />
          )}

          {/* Day plan: the phase of the active tab from the engine */}
          {hasGoals && (
            <RoutineBoard
              phase={activeTab}
              slots={activeTab === "am" ? plan.am : plan.pm}
              lang={language}
              onAddProduct={() => setShowAddModal(true)}
              shelfItems={shelfItems}
              slotActions={slotActions}
            />
          )}

          {/* Mentor tips */}
          {hasGoals && plan.tips.length > 0 && (
            <PlanMessages messages={plan.tips} lang={language} titleKey="cosmeticBag.cards.tipsTitle" />
          )}

          {/* Products of the active phase (am→am|both, pm→pm|both) */}
          {phaseItems.length > 0 && (
            <div className="space-y-2">
              <div className="flex justify-between items-center px-1">
                <span className="text-[11px] font-bold text-text-tertiary uppercase tracking-widest">
                  {t("cosmeticBag.routineMine")} · {phaseItems.length}
                </span>
                <button
                  onClick={() => setShowArchived(!showArchived)}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-bold transition-all ${showArchived ? 'bg-primary/10 text-primary' : 'text-text-tertiary hover:text-text-secondary'}`}
                >
                  <Archive size={12} />
                  {showArchived ? t("cosmeticBag.hideArchive") : t("cosmeticBag.showArchive")}
                </button>
              </div>
              {phaseItems.map(item => (
                <ProductRow
                  key={item.id}
                  item={item}
                  onEdit={setEditingItem}
                  onArchive={archiveCosmeticBagItem}
                  onUnarchive={unarchiveCosmeticBagItem}
                  onMove={moveItemTimeOfDay}
                  lang={language}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* FAB — hidden when empty */}
      {cosmeticBag.length > 0 && (
        <button
          onClick={() => setShowAddModal(true)}
          className="fixed bottom-20 right-5 w-14 h-14 rounded-full bg-primary text-white shadow-xl shadow-primary/30 flex items-center justify-center hover:scale-105 active:scale-95 transition-all z-30"
          aria-label={t("cosmeticBag.addProductAriaLabel")}
        >
          <Plus size={24} />
        </button>
      )}

      {/* Modals */}
      {showAddModal && (
        <AddProductModalComponent onClose={() => setShowAddModal(false)} />
      )}
      {editingItem && (
        <EditProductModal product={editingItem} onClose={() => setEditingItem(null)} />
      )}
      {wizard && (
        <RoutineWizard cardId={wizard.cardId} onClose={() => setWizard(null)} />
      )}
    </div>
  );
}
