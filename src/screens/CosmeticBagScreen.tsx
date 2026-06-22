import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAppStore } from "../store";
import { useTranslation, Language } from "../i18n";
import {
  Plus,
  Sun,
  Moon,
  Package,
  AlertTriangle,
  AlertCircle,
  CheckCircle,
  ChevronDown,
  MoreHorizontal,
  Edit3,
  Clock,
  Sparkles,
  Archive,
  Zap,
  Wind,
  Crown,
  Trash2,
} from "lucide-react";
import type { CosmeticBagItem, UserProfile } from "../types";
import { analyzeRoutineWithProfile, ProfileAwareAnalysis } from "../services/routineProfileAnalysis";
import { RoutineBoard, AddProductModal as AddProductModalComponent, EditProductModal, RoutineWizard, WeeklyPlan, ScenarioSwitcher } from "../components/routine";
import { GuestPrompt } from '../components/auth/GuestPrompt';
import { getProductTypeLabel, resolveTranslationKey } from '../utils/translationUtils';

type TabId = "am" | "pm" | "products";

/* Map known profile concern keys to localized goal labels */
const CONCERN_LABEL_KEYS: Record<string, string> = {
  acne: "onboarding.goalAcne",
  anti_aging: "onboarding.goalAntiAging",
  hydration: "onboarding.goalHydration",
  brightening: "onboarding.goalBrightening",
  sensitive: "onboarding.goalSoothing",
  barrier: "onboarding.goalBarrier",
};

function concernLabel(t: (k: string) => string, concern: string): string {
  const key = CONCERN_LABEL_KEYS[concern.toLowerCase()];
  if (key) return t(key);
  return concern.charAt(0).toUpperCase() + concern.slice(1);
}

/* ── Smart Health Bar: profile-aware analysis with expandable details ── */
function HealthBar({ items, activeTab, profile, isPremium }: { items: CosmeticBagItem[]; activeTab: TabId; profile: UserProfile; isPremium: boolean }) {
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [analysis, setAnalysis] = useState<ProfileAwareAnalysis | null>(null);

  useEffect(() => {
    let isMounted = true;
    analyzeRoutineWithProfile(items, profile).then(res => {
      if (isMounted) setAnalysis(res);
    });
    return () => { isMounted = false; };
  }, [items, profile]);

  if (items.length === 0 || !analysis) return null;
  const isSparse = activeTab !== "products" && items.length < 2;
  if (isSparse && analysis.health === "green") return null;

  const resolveKey = (key: string) => resolveTranslationKey(t, key);

  const topWarning = analysis.profileWarnings[0] || analysis.conflicts[0];
  const status = analysis.health;

  const healthLabelKey =
    analysis.healthLabelCount != null
      ? `${analysis.healthLabel}:${analysis.healthLabelCount}`
      : analysis.healthLabel;

  const message = topWarning
    ? resolveKey((topWarning as any).title ?? (topWarning as any).reason ?? "")
    : resolveKey(healthLabelKey);

  const rawDetail = topWarning
    ? resolveKey((topWarning as any).detail ?? (topWarning as any).recommendation ?? "")
    : analysis.skinTypeTips[0]
      ? resolveKey(analysis.skinTypeTips[0])
      : t("cosmeticBag.allGoodFallback");

  const styles = {
    green: { bg: "bg-green-50", text: "text-green-800", icon: <CheckCircle size={18} className="text-green-600" /> },
    yellow: { bg: "bg-amber-50", text: "text-amber-800", icon: <AlertCircle size={18} className="text-amber-600" /> },
    red: { bg: "bg-red-50", text: "text-red-800", icon: <AlertTriangle size={18} className="text-red-600" /> },
  }[status];

  const skinTypeLabel = (
    profile.skinType === "oily" ? t("cosmeticBag.skinTypeOily") :
    profile.skinType === "dry" ? t("cosmeticBag.skinTypeDry") :
    profile.skinType === "sensitive" ? t("cosmeticBag.skinTypeSensitive") :
    profile.skinType === "combination" ? t("cosmeticBag.skinTypeCombination") :
    t("cosmeticBag.skinTypeNormal")
  );

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className={`w-full px-4 py-3 flex items-center gap-3 border-b border-border-main ${styles.bg} ${styles.text} active:scale-[0.99] transition-transform`}
      >
        {styles.icon}
        <span className="flex-1 text-sm font-semibold text-left truncate pr-2">{message}</span>
        <ChevronDown size={16} className={`opacity-50 transition-transform shrink-0 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="px-4 py-3 bg-surface-secondary border-b border-border-main space-y-4 relative">
          {!isPremium && (
            <div className="absolute inset-0 z-10 bg-surface-secondary/60 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center">
              <Crown size={32} className="text-amber-500 mb-2" />
              <h4 className="text-[14px] font-bold text-text-primary mb-1">{t("cosmeticBag.premiumDeepTitle")}</h4>
              <p className="text-[11px] text-text-secondary mb-3">{t("cosmeticBag.premiumDeepDesc")}</p>
              <button onClick={() => navigate('/profile', { state: { openPlans: true } })} className="px-4 py-1.5 bg-amber-500 text-white rounded-lg text-[12px] font-bold shadow-sm active:scale-95 transition-transform">
                {t("cosmeticBag.premiumDeepCta")}
              </button>
            </div>
          )}
          
          <p className="text-[13px] text-text-secondary leading-relaxed">{rawDetail}</p>

          {/* Hair Routine Specifics */}
          {analysis.hairRoutine && analysis.hairRoutine.recommendations.length > 0 && (
            <div className="space-y-2 bg-blue-50/50 p-3 rounded-xl border border-blue-100">
              <p className="text-[11px] font-semibold text-blue-800 uppercase tracking-wide flex items-center gap-1.5">
                <Sparkles size={12} /> {t("cosmeticBag.hairRoutineTitle")}
              </p>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-text-secondary flex items-center gap-1.5">
                    <Zap size={12} className="text-amber-500" /> {t("cosmeticBag.hairProteinBalance")}
                  </span>
                  <span className={`font-medium ${analysis.hairRoutine.proteinMoistureBalance.risk === 'high' ? 'text-red-600' : 'text-green-600'}`}>
                    {analysis.hairRoutine.proteinMoistureBalance.explanation}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-text-secondary flex items-center gap-1.5">
                    <Wind size={12} className="text-blue-500" /> {t("cosmeticBag.hairBuildupRisk")}
                  </span>
                  <span className={`font-medium ${analysis.hairRoutine.siliconeBuildupRisk === 'high' ? 'text-red-600' : 'text-green-600'}`}>
                    {analysis.hairRoutine.siliconeBuildupRisk === 'high' ? t("cosmeticBag.severityHigh") : analysis.hairRoutine.siliconeBuildupRisk === 'medium' ? t("cosmeticBag.severityMedium") : t("cosmeticBag.severityLow")}
                  </span>
                </div>
                {analysis.hairRoutine.recommendations.map((rec, idx) => (
                  <p key={idx} className="text-[12px] text-blue-700 bg-blue-100/50 p-2 rounded-lg leading-relaxed">
                    💡 {rec}
                  </p>
                ))}
              </div>
            </div>
          )}

          {analysis.profileWarnings.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wide">{t("cosmeticBag.profileWarningsTitle")}</p>
              {analysis.profileWarnings.map((w, idx) => (
                <div key={idx} className={`p-2.5 rounded-lg text-[12px] leading-relaxed ${w.severity === "critical" ? "bg-red-50 text-red-700" : w.severity === "warning" ? "bg-amber-50 text-amber-700" : "bg-blue-50 text-blue-700"}`}>
                  <span className="font-semibold">{resolveKey(w.title)}</span> — {resolveKey(w.detail)}
                </div>
              ))}
            </div>
          )}

          {analysis.missingSteps.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wide">{t("cosmeticBag.missingStepsTitle")}</p>
              {analysis.missingSteps.slice(0, 5).map((s, idx) => (
                <div key={idx} className="flex items-center gap-2 text-[12px] text-text-secondary">
                  <span className={`w-1.5 h-1.5 rounded-full ${s.importance === "critical" ? "bg-red-400" : "bg-amber-400"}`} />
                  <span className="font-medium">{resolveKey(s.step)}</span> — {resolveKey(s.reason)}
                </div>
              ))}
            </div>
          )}

          {analysis.skinTypeTips.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wide">
                {String(t("cosmeticBag.skinTypeTipTitle")).replace("{{skinType}}", skinTypeLabel)}
              </p>
              {analysis.skinTypeTips.map((tip, idx) => (
                <p key={idx} className="text-[12px] text-text-secondary leading-relaxed">{resolveKey(tip)}</p>
              ))}
            </div>
          )}

          {analysis.concernCoverage.some(c => !c.addressed) && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wide">{t("cosmeticBag.concernsTitle")}</p>
              {analysis.concernCoverage.filter(c => !c.addressed).map((c, idx) => (
                <div key={idx} className="text-[12px] text-text-secondary">
                  <span className="font-medium">{concernLabel(t, c.concern)}</span> — {String(t("cosmeticBag.concernMissing")).replace("{{items}}", c.missing.slice(0, 2).join(", "))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Empty-state helpers ── */
function EmptyAM({ onAdd, onWizard, lang }: { onAdd: () => void; onWizard: () => void; lang: Language }) {
  const { t } = useTranslation(lang);
  return (
    <div className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center px-5 pb-24">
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
    <div className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center px-5 pb-24">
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

/* ── Single product row for "All" tab ── */
function ProductRow({ item, onEdit, onArchive, onMove, lang }: {
  item: CosmeticBagItem;
  onEdit: (i: CosmeticBagItem) => void;
  onArchive: (id: string) => void;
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
    <div className="relative">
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
            <button onClick={() => { onArchive(item.id); setMenuOpen(false); }} className="w-full text-left px-4 py-2.5 text-[14px] text-text-tertiary hover:bg-surface-secondary flex items-center gap-2">
              <Archive size={14} /> {t("cosmeticBag.menuArchive")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function CosmeticBagScreen() {
  const { cosmeticBag, archiveCosmeticBagItem, moveItemTimeOfDay, clearCosmeticBag, profile, account } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [activeTab, setActiveTab] = useState<TabId>("am");
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingItem, setEditingItem] = useState<CosmeticBagItem | null>(null);
  const [showWizard, setShowWizard] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const isPremium = account?.isPremium || false;

  const visibleBag = useMemo(() => {
    if (showArchived) return cosmeticBag;
    return cosmeticBag.filter(i => !i.archived);
  }, [cosmeticBag, showArchived]);

  const tabItems = useMemo(() => {
    switch (activeTab) {
      case "am":
        return visibleBag.filter(i => i.timeOfDay === "am" || i.timeOfDay === "both");
      case "pm":
        return visibleBag.filter(i => i.timeOfDay === "pm" || i.timeOfDay === "both");
      case "products":
        return visibleBag;
    }
  }, [visibleBag, activeTab]);

  const counts = useMemo(() => ({
    am: cosmeticBag.filter(i => i.timeOfDay === "am" || i.timeOfDay === "both").length,
    pm: cosmeticBag.filter(i => i.timeOfDay === "pm" || i.timeOfDay === "both").length,
    products: cosmeticBag.length,
  }), [cosmeticBag]);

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
              onClick={() => setShowWizard(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-[13px] font-medium hover:bg-primary/20 transition-colors"
            >
              <Sparkles size={14} /> {t("cosmeticBag.pickRoutine")}
            </button>
          </div>
        </div>
        <ScenarioSwitcher language={profile.language} />
      </div>

      <GuestPrompt context="cosmeticbag" dismissible={false} />

      {/* Health Bar — contextual to the active tab */}
      {tabItems.length > 0 && <HealthBar items={tabItems} activeTab={activeTab} profile={profile} isPremium={isPremium} />}

      {/* Weekly Plan */}
      {cosmeticBag.length > 0 && <WeeklyPlan items={cosmeticBag} profile={profile} />}

      {/* Tabs */}
      <div className="px-4 py-3 bg-surface border-b border-border-main/50">
        <div className="flex gap-1.5 bg-surface-secondary rounded-2xl p-1.5 shadow-inner">
          {(["am", "pm", "products"] as TabId[]).map(tabId => {
            const Icon = tabId === "am" ? Sun : tabId === "pm" ? Moon : Package;
            const label = tabId === "am" ? t("cosmeticBag.tabAm") : tabId === "pm" ? t("cosmeticBag.tabPm") : t("cosmeticBag.tabAll");
            const count = counts[tabId];
            const isActive = activeTab === tabId;
            return (
              <button
                key={tabId}
                onClick={() => setActiveTab(tabId)}
                className={`flex-1 flex flex-col items-center justify-center gap-1 py-2 rounded-xl text-[11px] font-bold transition-all ${
                  isActive ? "bg-surface text-primary shadow-sm scale-[1.02]" : "text-text-tertiary hover:text-text-secondary"
                }`}
              >
                <Icon size={16} className={isActive ? "text-primary" : "text-text-tertiary"} />
                <span className="flex items-center gap-1">
                  {label}
                  {count > 0 && (
                    <span className={`min-w-[16px] px-1 h-4 inline-flex items-center justify-center rounded-full text-[10px] leading-none ${isActive ? "bg-primary/15 text-primary" : "bg-surface text-text-tertiary"}`}>
                      {count}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex justify-between items-center mt-3 px-1">
          <span className="text-[11px] font-bold text-text-tertiary uppercase tracking-widest">
            {activeTab === 'products' ? t("cosmeticBag.allProducts") : t("cosmeticBag.routineMine")}
          </span>
          <button
            onClick={() => setShowArchived(!showArchived)}
            className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-bold transition-all ${showArchived ? 'bg-primary/10 text-primary' : 'text-text-tertiary hover:text-text-secondary'}`}
          >
            <Archive size={12} />
            {showArchived ? t("cosmeticBag.hideArchive") : t("cosmeticBag.showArchive")}
          </button>
        </div>
      </div>

      {/* Content */}
      {activeTab === "products" ? (
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-2 pb-24">
          {tabItems.length === 0 ? (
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
                onClick={() => setShowWizard(true)}
                className="mt-2 px-6 py-2.5 rounded-xl border border-border-main text-text-secondary text-[13px] font-medium flex items-center gap-2 hover:bg-surface-secondary transition-colors"
              >
                <Sparkles size={14} /> {t("cosmeticBag.pickRoutine")}
              </button>
            </div>
          ) : (
            tabItems.map(item => (
              <ProductRow
                key={item.id}
                item={item}
                onEdit={setEditingItem}
                onArchive={archiveCosmeticBagItem}
                onMove={moveItemTimeOfDay}
                lang={profile.language}
              />
            ))
          )}
        </div>
      ) : tabItems.length === 0 ? (
        activeTab === "am"
          ? <EmptyAM onAdd={() => setShowAddModal(true)} onWizard={() => setShowWizard(true)} lang={profile.language} />
          : <EmptyPM onAdd={() => setShowAddModal(true)} onWizard={() => setShowWizard(true)} lang={profile.language} />
      ) : (
        <RoutineBoard
          routineType={activeTab}
          onAddProduct={() => setShowAddModal(true)}
          lang={profile.language}
        />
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
      {showWizard && (
        <RoutineWizard onClose={() => setShowWizard(false)} />
      )}
    </div>
  );
}
