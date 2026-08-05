import React, { useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useAppStore } from "../../store";
import type { CosmeticGoal } from "../../types";
import { buildRoutinePlan, tagForActiveName } from "../../services/routine";
import type { RoutinePlan, ActiveTag } from "../../services/routine";
import {
  validateGoalCombo,
  RECOMMENDED_COMBOS,
  GOAL_INFO,
  ALL_GOALS,
  MAX_GOALS_PER_CARD,
  getGoalSlots,
  getGoalCompatibility,
} from "../../data/goalSynergy";
import { useTranslation } from "../../i18n";
import {
  X,
  Sparkles,
  CheckCircle,
  AlertTriangle,
  Droplets,
  Shield,
  Zap,
  RefreshCw,
  Heart,
  Target,
  SunDim,
  ArrowLeft,
  ArrowRight,
  ShoppingBag,
  Layers,
  SunMoon,
} from "lucide-react";
import { PlanMessages, PlanSlotList } from "./RoutineBoard";
import { translateActiveTag, GOAL_LABEL_KEYS } from "./planUtils";
import { getProductTypeLabel } from "../../utils/translationUtils";

const GOAL_META: Record<CosmeticGoal, { icon: React.ReactNode; color: string }> = {
  antiaging: { icon: <RefreshCw size={20} />, color: "bg-rose-50 text-rose-600" },
  hydration: { icon: <Droplets size={20} />, color: "bg-blue-50 text-blue-600" },
  acne: { icon: <Target size={20} />, color: "bg-teal-50 text-teal-600" },
  brightening: { icon: <SunDim size={20} />, color: "bg-amber-50 text-amber-600" },
  pore_minimizing: { icon: <Sparkles size={20} />, color: "bg-purple-50 text-purple-600" },
  barrier_repair: { icon: <Shield size={20} />, color: "bg-green-50 text-green-600" },
  even_tone: { icon: <CheckCircle size={20} />, color: "bg-indigo-50 text-indigo-600" },
  soothing: { icon: <Heart size={20} />, color: "bg-pink-50 text-pink-600" },
  firming: { icon: <Zap size={20} />, color: "bg-orange-50 text-orange-600" },
};

interface RoutineWizardProps {
  onClose: () => void;
  /** cardId задан → редактирование существующей карточки, иначе создание новой. */
  cardId?: string;
}

/** Теги активов цели для fallback-экскурса (словарь GOAL_PLANS → теги движка). */
function goalActiveTags(goal: CosmeticGoal): ActiveTag[] {
  const tags: ActiveTag[] = [];
  for (const active of GOAL_INFO[goal].actives) {
    const tag = tagForActiveName(active);
    if (tag && !tags.includes(tag)) tags.push(tag);
  }
  return tags;
}

/**
 * Мастер создания/редактирования карточки рутины.
 * Шаг 1 — имя + цели (1–2) с гейтингом совместимости.
 * Шаг 2 — мини-экскурс: что искать при покупке, как сочетать, утро/вечер.
 * Шаг 3 — шаблон сборки из своих средств (buildRoutinePlan).
 *
 * Старая заглушечная логика мастером больше не вызывается, но
 * store.replaceWizardPlaceholders сохранён и идемпотентен (используется E2E).
 */
export function RoutineWizard({ onClose, cardId }: RoutineWizardProps) {
  const {
    profile,
    scenarios,
    cosmeticBag,
    createScenario,
    setCardGoals,
    updateScenario,
    markCardAssembled,
  } = useAppStore(
    useShallow((s) => ({
      profile: s.profile,
      scenarios: s.scenarios,
      cosmeticBag: s.cosmeticBag,
      createScenario: s.createScenario,
      setCardGoals: s.setCardGoals,
      updateScenario: s.updateScenario,
      markCardAssembled: s.markCardAssembled,
    })),
  );
  const { t } = useTranslation(profile.language);

  const mode: "create" | "edit" = cardId ? "edit" : "create";
  const card = cardId ? scenarios.find((s) => s.id === cardId) ?? null : null;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState(card?.name ?? "");
  const [goals, setGoals] = useState<CosmeticGoal[]>(card?.goals ?? []);

  const validation = validateGoalCombo(goals);
  const canProceed = validation.valid;

  /* Выбранные цели точно совпадают с рекомендательной карточкой → экскурс из неё. */
  const matchedCombo = useMemo(
    () =>
      RECOMMENDED_COMBOS.find(
        (c) => c.goals.length === goals.length && c.goals.every((g) => goals.includes(g)),
      ) ?? null,
    [goals],
  );
  const guideBase = matchedCombo ? matchedCombo.titleKey.slice(0, -".title".length) : null;
  /* Fallback-экскурс для произвольных целей: слоты утро/вечер из GOAL_PLANS. */
  const guideSlots = useMemo(
    () => (matchedCombo ? null : getGoalSlots(goals)),
    [matchedCombo, goals],
  );

  const isSensitive = profile.sensitivity === "high" || profile.skinType === "sensitive";
  const isPregnant = profile.pregnancy;

  const toggleGoal = (goal: CosmeticGoal) => {
    setGoals((prev) => {
      if (prev.includes(goal)) return prev.filter((g) => g !== goal);
      if (prev.length >= MAX_GOALS_PER_CARD) return prev;
      return [...prev, goal];
    });
  };

  const applyCombo = (comboGoals: CosmeticGoal[]) => {
    setGoals([...comboGoals]);
  };

  /* Предпросмотр: выбранные цели × инвентарь карточки/косметички, без UV (детерминированно). */
  const previewItems = card ? card.items : cosmeticBag;
  const previewPlan: RoutinePlan = useMemo(
    () =>
      buildRoutinePlan({
        goals,
        bag: previewItems,
        profile: {
          pregnancy: profile.pregnancy,
          sensitivity: profile.sensitivity,
          skinType: profile.skinType,
          allergies: profile.allergies,
        },
        uv: null,
        overrides: card?.manualOverrides ?? {},
      }),
    [goals, previewItems, profile, card],
  );

  const handleConfirm = () => {
    if (!canProceed) return;
    if (mode === "create") {
      createScenario(name, goals);
      const newId = useAppStore.getState().activeScenarioId;
      if (newId) markCardAssembled(newId);
    } else if (card) {
      const trimmed = name.trim();
      if (trimmed && trimmed !== card.name) {
        updateScenario(card.id, { name: trimmed });
      }
      setCardGoals(card.id, goals);
      markCardAssembled(card.id);
    }
    onClose();
  };

  const stepLabel =
    step === 1
      ? t("cosmeticBag.cards.stepGoals")
      : step === 2
        ? t("cosmeticBag.cards.stepGuide")
        : t("cosmeticBag.cards.stepPreview");

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-60">
      <div className="bg-surface rounded-t-2xl sm:rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl flex flex-col" data-testid="routine-wizard-dialog">
        {/* Header */}
        <div className="px-5 py-4 border-b border-border-main flex items-center justify-between sticky top-0 bg-surface z-10">
          <div>
            <h2 className="font-serif font-bold text-[20px] text-text-primary">
              {mode === "create" ? t("cosmeticBag.cards.newCardTitle") : t("cosmeticBag.cards.editCardTitle")}
            </h2>
            <p className="text-xs text-text-tertiary mt-0.5">{stepLabel}</p>
          </div>
          <button
            data-testid="routine-wizard-close"
            onClick={onClose}
            className="p-2 text-text-tertiary hover:text-text-secondary transition-colors"
            aria-label={String(t("cosmeticBag.wizardClose"))}
          >
            <X size={20} />
          </button>
        </div>

        {step === 1 ? (
          <>
            <div className="p-5 space-y-5">
              {/* Card name */}
              <label className="block">
                <span className="text-[12px] font-semibold text-text-secondary mb-1 block">{t("cosmeticBag.cards.nameLabel")}</span>
                <input
                  data-testid="routine-wizard-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={String(t("cosmeticBag.cards.namePlaceholder"))}
                  className="w-full px-3 py-2.5 rounded-xl border border-border-main bg-surface text-[14px] text-text-primary outline-none focus:border-primary/50"
                />
              </label>

              {/* Profile-aware banners */}
              {isPregnant && (
                <div className="flex items-start gap-2 rounded-xl p-3 border bg-red-50 border-red-100">
                  <AlertTriangle size={16} className="shrink-0 mt-0.5 text-red-500" />
                  <p className="text-[12px] leading-relaxed text-red-700">{String(t("cosmeticBag.wizardPregnancyWarning"))}</p>
                </div>
              )}
              {isSensitive && (
                <div className="flex items-start gap-2 rounded-xl p-3 border bg-amber-50 border-amber-100">
                  <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-500" />
                  <p className="text-[12px] leading-relaxed text-amber-700">{String(t("cosmeticBag.wizardSensitiveWarning"))}</p>
                </div>
              )}
              {profile.skinType === "dry" && (
                <div className="flex items-start gap-2 bg-blue-50 rounded-xl p-3 border border-blue-100">
                  <Droplets size={16} className="text-blue-500 shrink-0 mt-0.5" />
                  <p className="text-[12px] text-blue-700 leading-relaxed">{String(t("cosmeticBag.wizardDryTip"))}</p>
                </div>
              )}
              {profile.skinType === "oily" && (
                <div className="flex items-start gap-2 bg-blue-50 rounded-xl p-3 border border-blue-100">
                  <Droplets size={16} className="text-blue-500 shrink-0 mt-0.5" />
                  <p className="text-[12px] text-blue-700 leading-relaxed">{String(t("cosmeticBag.wizardOilyTip"))}</p>
                </div>
              )}

              {/* Recommended combos */}
              <div>
                <p className="text-[11px] font-bold text-text-tertiary uppercase tracking-widest mb-2">
                  {t("cosmeticBag.cards.recommendedTitle")}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {RECOMMENDED_COMBOS.map((combo) => (
                    <button
                      key={combo.id}
                      type="button"
                      data-testid={`routine-wizard-combo-${combo.id}`}
                      onClick={() => applyCombo(combo.goals)}
                      className="text-left p-3 rounded-xl border border-border-main bg-surface hover:border-primary/50 hover:shadow-sm transition-all"
                    >
                      <p className="text-[13px] font-semibold text-text-primary">{String(t(combo.titleKey))}</p>
                      <p className="text-[11px] text-text-secondary mt-1 leading-relaxed">{String(t(combo.descriptionKey))}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Goals multi-select */}
              <div>
                <p className="text-[13px] font-semibold text-text-primary mb-1">{t("cosmeticBag.goalCombos.title")}</p>
                <p className="text-[12px] text-text-tertiary mb-3">{t("cosmeticBag.goalCombos.selectHint")}</p>
                <div className="grid grid-cols-3 gap-2">
                  {ALL_GOALS.map((goal) => {
                    const meta = GOAL_META[goal];
                    const selected = goals.includes(goal);
                    return (
                      <button
                        key={goal}
                        type="button"
                        data-testid={`routine-wizard-goal-${goal}`}
                        onClick={() => toggleGoal(goal)}
                        aria-pressed={selected}
                        className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border transition-all text-left ${
                          selected
                            ? "border-primary bg-primary/5 shadow-sm ring-1 ring-primary/30"
                            : "border-border-main bg-surface hover:border-primary/40"
                        }`}
                      >
                        <div className={`w-9 h-9 rounded-full flex items-center justify-center ${meta.color}`}>{meta.icon}</div>
                        <span className="text-[11px] font-medium text-text-primary text-center leading-tight">
                          {String(t(GOAL_LABEL_KEYS[goal]))}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Selected goals: beginner-friendly descriptions */}
                {goals.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {goals.map((goal) => {
                      const info = GOAL_INFO[goal];
                      return (
                        <div key={goal} className="rounded-xl bg-surface-secondary border border-border-light p-3">
                          <p className="text-[12px] font-semibold text-text-primary">{String(t(GOAL_LABEL_KEYS[goal]))}</p>
                          <p className="text-[12px] text-text-secondary mt-1 leading-relaxed">{String(t(info.descriptionKey))}</p>
                          <p className="text-[11px] text-text-tertiary mt-1">{String(t(info.benefitsKey))}</p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Combo validation */}
              {goals.length > 0 && (
                <div
                  data-testid="routine-wizard-combo-status"
                  className={`flex items-start gap-2 rounded-xl p-3 border text-[12px] leading-relaxed ${
                    validation.level === "caution"
                      ? "bg-amber-50 border-amber-100 text-amber-700"
                      : validation.valid
                        ? "bg-green-50 border-green-100 text-green-700"
                        : "bg-red-50 border-red-100 text-red-700"
                  }`}
                >
                  {validation.level === "caution" ? (
                    <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                  ) : validation.valid ? (
                    <CheckCircle size={14} className="shrink-0 mt-0.5" />
                  ) : (
                    <X size={14} className="shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-medium">{String(t(`cosmeticBag.goalCombos.levels.${validation.level}`))}</p>
                    <p className="mt-0.5">{String(t(validation.reasonKey))}</p>
                    {validation.level === "caution" && validation.valid && (
                      <p className="mt-0.5">{String(t("cosmeticBag.cards.cautionAllowed"))}</p>
                    )}
                  </div>
                </div>
              )}
              {goals.length >= MAX_GOALS_PER_CARD && (
                <p className="text-[11px] text-text-tertiary">
                  {String(t("cosmeticBag.goalCombos.maxGoals")).replace("{{count}}", String(MAX_GOALS_PER_CARD))}
                </p>
              )}
            </div>

            {/* Actions */}
            <div className="px-5 py-4 border-t border-border-main sticky bottom-0 bg-surface flex gap-3 pb-safe">
              <button
                onClick={onClose}
                className="flex-1 py-3 rounded-xl border border-border-main text-text-secondary font-medium hover:bg-surface-secondary transition-colors"
              >
                {t("cosmeticBag.wizardClose")}
              </button>
              <button
                data-testid="routine-wizard-next"
                onClick={() => setStep(2)}
                disabled={!canProceed}
                className={`flex-1 py-3 rounded-xl font-medium flex items-center justify-center gap-2 transition-colors ${
                  canProceed ? "bg-primary text-white hover:bg-primary-dark" : "bg-surface-secondary text-text-tertiary cursor-not-allowed"
                }`}
              >
                {t("cosmeticBag.cards.nextStep")} <ArrowRight size={16} />
              </button>
            </div>
          </>
        ) : step === 2 ? (
          <>
            <div className="p-5 space-y-4" data-testid="routine-wizard-guide">
              {/* О вашем выборе */}
              <div className="rounded-2xl bg-primary/5 border border-primary/20 p-4" data-testid="routine-wizard-guide-about">
                <p className="text-[11px] font-bold text-primary uppercase tracking-widest mb-1.5">
                  {t("cosmeticBag.cards.guideAboutTitle")}
                </p>
                {matchedCombo && guideBase ? (
                  <p className="text-[13px] text-text-primary leading-relaxed">
                    {String(t(`${guideBase}.guide.about`))}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {goals.map((goal) => (
                      <div key={goal}>
                        <p className="text-[12px] font-semibold text-text-primary">{String(t(GOAL_LABEL_KEYS[goal]))}</p>
                        <p className="text-[12px] text-text-secondary leading-relaxed mt-0.5">{String(t(GOAL_INFO[goal].descriptionKey))}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Что искать при покупке */}
              <div className="rounded-xl bg-surface-secondary border border-border-light p-4">
                <p className="text-[11px] font-bold text-text-tertiary uppercase tracking-widest mb-2 flex items-center gap-1.5">
                  <ShoppingBag size={13} /> {t("cosmeticBag.cards.guideBuyTitle")}
                </p>
                {matchedCombo && guideBase ? (
                  <p className="text-[12px] text-text-secondary leading-relaxed">{String(t(`${guideBase}.guide.buy`))}</p>
                ) : (
                  <div className="space-y-2">
                    {goals.map((goal) => (
                      <div key={goal}>
                        <p className="text-[11px] font-semibold text-text-primary mb-1">{String(t(GOAL_LABEL_KEYS[goal]))}</p>
                        <div className="flex flex-wrap gap-1">
                          {goalActiveTags(goal).map((tag) => (
                            <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                              {translateActiveTag(t, tag)}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Как сочетать */}
              <div className="rounded-xl bg-surface-secondary border border-border-light p-4">
                <p className="text-[11px] font-bold text-text-tertiary uppercase tracking-widest mb-2 flex items-center gap-1.5">
                  <Layers size={13} /> {t("cosmeticBag.cards.guideCombineTitle")}
                </p>
                {matchedCombo && guideBase ? (
                  <p className="text-[12px] text-text-secondary leading-relaxed">{String(t(`${guideBase}.guide.combine`))}</p>
                ) : goals.length === 2 ? (
                  <p className="text-[12px] text-text-secondary leading-relaxed">
                    {String(t(getGoalCompatibility(goals[0], goals[1]).reasonKey))}
                  </p>
                ) : (
                  <p className="text-[12px] text-text-secondary leading-relaxed">{String(t("cosmeticBag.goalCombos.reasonOk"))}</p>
                )}
                <p className="text-[11px] text-text-tertiary leading-relaxed mt-2">{t("cosmeticBag.cards.guideCombineNote")}</p>
              </div>

              {/* Утро и вечер */}
              <div className="rounded-xl bg-surface-secondary border border-border-light p-4">
                <p className="text-[11px] font-bold text-text-tertiary uppercase tracking-widest mb-2 flex items-center gap-1.5">
                  <SunMoon size={13} /> {t("cosmeticBag.cards.guideAmPmTitle")}
                </p>
                {matchedCombo && guideBase ? (
                  <p className="text-[12px] text-text-secondary leading-relaxed">{String(t(`${guideBase}.guide.amPm`))}</p>
                ) : (
                  <div className="space-y-2.5">
                    {(["am", "pm"] as const).map((phase) => {
                      const phaseSlots = [
                        ...(guideSlots?.required ?? []),
                        ...(guideSlots?.optional ?? []),
                      ].filter((s) => s.timeOfDay === phase);
                      return (
                        <div key={phase}>
                          <p className="text-[11px] font-semibold text-text-primary mb-1">
                            {t(phase === "am" ? "cosmeticBag.wizardAmRoutine" : "cosmeticBag.wizardPmRoutine")}
                          </p>
                          <div className="space-y-1">
                            {phaseSlots.map((slot) => {
                              const activeLabels = Array.from(
                                new Set(
                                  slot.actives
                                    .map((a) => tagForActiveName(a))
                                    .filter((x): x is ActiveTag => Boolean(x)),
                                ),
                              ).map((tag) => translateActiveTag(t, tag));
                              return (
                                <p key={`${slot.timeOfDay}:${slot.productType}`} className="text-[11px] text-text-secondary leading-relaxed">
                                  {getProductTypeLabel(t, slot.productType)}
                                  {activeLabels.length > 0 && (
                                    <span className="text-text-tertiary">{" · "}{activeLabels.join(", ")}</span>
                                  )}
                                </p>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Actions */}
            <div className="px-5 py-4 border-t border-border-main sticky bottom-0 bg-surface flex gap-3 pb-safe">
              <button
                data-testid="routine-wizard-back"
                onClick={() => setStep(1)}
                className="flex-1 py-3 rounded-xl border border-border-main text-text-secondary font-medium hover:bg-surface-secondary transition-colors flex items-center justify-center gap-2"
              >
                <ArrowLeft size={16} /> {t("cosmeticBag.wizardBack")}
              </button>
              <button
                data-testid="routine-wizard-next"
                onClick={() => setStep(3)}
                className="flex-1 py-3 rounded-xl bg-primary text-white font-medium hover:bg-primary-dark transition-colors flex items-center justify-center gap-2"
              >
                {t("cosmeticBag.cards.nextStep")} <ArrowRight size={16} />
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="p-5 space-y-4">
              <div>
                <p className="text-[13px] font-semibold text-text-primary">{t("cosmeticBag.cards.previewTitle")}</p>
                <p className="text-[12px] text-text-tertiary mt-0.5">
                  {String(t("cosmeticBag.mentor.subtitle"))}
                </p>
              </div>

              {previewItems.length === 0 && (
                <div className="flex items-start gap-2 rounded-xl p-3 border bg-blue-50 border-blue-100">
                  <Sparkles size={14} className="shrink-0 mt-0.5 text-blue-500" />
                  <p className="text-[12px] text-blue-700 leading-relaxed">{t("cosmeticBag.cards.previewEmptyBag")}</p>
                </div>
              )}

              <PlanMessages messages={previewPlan.warnings} lang={profile.language} titleKey="cosmeticBag.cards.warningsTitle" />

              <div>
                <p className="text-[11px] font-bold text-text-tertiary uppercase tracking-widest mb-2">{t("cosmeticBag.wizardAmRoutine")}</p>
                <PlanSlotList slots={previewPlan.am} lang={profile.language} />
              </div>
              <div>
                <p className="text-[11px] font-bold text-text-tertiary uppercase tracking-widest mb-2">{t("cosmeticBag.wizardPmRoutine")}</p>
                <PlanSlotList slots={previewPlan.pm} lang={profile.language} />
              </div>

              {previewPlan.tips.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold text-text-tertiary uppercase tracking-widest mb-2">{t("cosmeticBag.cards.tipsTitle")}</p>
                  <PlanMessages messages={previewPlan.tips} lang={profile.language} />
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="px-5 py-4 border-t border-border-main sticky bottom-0 bg-surface flex gap-3 pb-safe">
              <button
                data-testid="routine-wizard-back"
                onClick={() => setStep(2)}
                className="flex-1 py-3 rounded-xl border border-border-main text-text-secondary font-medium hover:bg-surface-secondary transition-colors flex items-center justify-center gap-2"
              >
                <ArrowLeft size={16} /> {t("cosmeticBag.wizardBack")}
              </button>
              <button
                data-testid="routine-wizard-add"
                onClick={handleConfirm}
                className="flex-1 py-3 rounded-xl bg-primary text-white font-medium hover:bg-primary-dark transition-colors"
              >
                {mode === "create" ? t("cosmeticBag.cards.confirmCreate") : t("cosmeticBag.cards.confirmSave")}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* Короткие суффиксы существующих i18n-ключей cosmeticBag.goal* —
 * теперь переиспользуем GOAL_LABEL_KEYS из planUtils. */
