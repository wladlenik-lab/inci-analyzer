import React, { useState } from "react";
import { useAppStore } from "../../store";
import { CosmeticBagItem, CosmeticGoal, ProductType } from "../../types";
import { GOAL_PLANS } from "../../data/wizardData";
import { useTranslation } from "../../i18n";
import { getProductTypeLabel } from "../../utils/translationUtils";
import {
  X,
  Sun,
  Moon,
  Sparkles,
  ChevronRight,
  Plus,
  CheckCircle,
  AlertTriangle,
  Droplets,
  Shield,
  Zap,
  RefreshCw,
  Heart,
  Target,
  SunDim,
} from "lucide-react";

const GOAL_META: { goal: CosmeticGoal; icon: React.ReactNode; color: string }[] = [
  { goal: "antiaging", icon: <RefreshCw size={20} />, color: "bg-rose-50 text-rose-600" },
  { goal: "hydration", icon: <Droplets size={20} />, color: "bg-blue-50 text-blue-600" },
  { goal: "acne", icon: <Target size={20} />, color: "bg-teal-50 text-teal-600" },
  { goal: "brightening", icon: <SunDim size={20} />, color: "bg-amber-50 text-amber-600" },
  { goal: "pore_minimizing", icon: <Sparkles size={20} />, color: "bg-purple-50 text-purple-600" },
  { goal: "barrier_repair", icon: <Shield size={20} />, color: "bg-green-50 text-green-600" },
  { goal: "even_tone", icon: <CheckCircle size={20} />, color: "bg-indigo-50 text-indigo-600" },
  { goal: "soothing", icon: <Heart size={20} />, color: "bg-pink-50 text-pink-600" },
  { goal: "firming", icon: <Zap size={20} />, color: "bg-orange-50 text-orange-600" },
];

interface RoutineWizardProps {
  onClose: () => void;
}

export function RoutineWizard({ onClose }: RoutineWizardProps) {
  const { replaceWizardPlaceholders, profile, scenarios, activeScenarioId, switchScenario } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [selectedGoal, setSelectedGoal] = useState<CosmeticGoal | null>(null);
  const [targetScenarioId, setTargetScenarioId] = useState<string | null>(activeScenarioId);

  const goalLabel = (goal: CosmeticGoal): string => {
    const keyMap: Record<CosmeticGoal, string> = {
      antiaging: 'cosmeticBag.goalAntiaging', hydration: 'cosmeticBag.goalHydration',
      acne: 'cosmeticBag.goalAcne', brightening: 'cosmeticBag.goalBrightening',
      pore_minimizing: 'cosmeticBag.goalPoreMinimizing', barrier_repair: 'cosmeticBag.goalBarrierRepair',
      even_tone: 'cosmeticBag.goalEvenTone', soothing: 'cosmeticBag.goalSoothing',
      firming: 'cosmeticBag.goalFirming',
    };
    const key = keyMap[goal];
    const result = key ? t(key) : goal;
    return typeof result === 'string' ? result : goal;
  };

  const plan = selectedGoal ? GOAL_PLANS[selectedGoal] : null;
  const activeScenario = scenarios.find((s) => s.id === (targetScenarioId || activeScenarioId));

  const isSensitive = profile.sensitivity === "high" || profile.skinType === "sensitive";
  const isPregnant = profile.pregnancy;

  const unsafeForPregnancy = ["retinol", "tretinoin", "adapalene", "salicylic", "benzoyl peroxide", "hydroquinone"];
  const harshForSensitive = ["retinol", "glycolic", "salicylic", "tretinoin", "ascorbic"];

  function stepWarning(actives?: string[]): { text: string; variant: "danger" | "caution" | null } {
    if (!actives) return { text: "", variant: null };
    const raw = actives.join(" ").toLowerCase();
    if (isPregnant && unsafeForPregnancy.some(u => raw.includes(u))) {
      return { text: String(t('cosmeticBag.wizardUnsafePregnancy')), variant: "danger" };
    }
    if (isSensitive && harshForSensitive.some(h => raw.includes(h))) {
      return { text: String(t('cosmeticBag.wizardCautionSensitive')), variant: "caution" };
    }
    return { text: "", variant: null };
  }

  const handleAddPlaceholders = () => {
    if (!plan) return;
    const now = new Date().toISOString();

    const createPlaceholder = (
      type: ProductType,
      note: string,
      timeOfDay: "am" | "pm",
      actives?: string[]
    ): CosmeticBagItem => ({
      id: crypto.randomUUID(),
      name: `${labelForType(type, t)} ${t('cosmeticBag.boardPlaceholderSuffix')}`,
      productType: type,
      ingredients: (actives || []).map((name, idx) => ({
        name,
        rating: "good" as const,
        functions: ["active"],
        concentration: "",
        isMarketing: false,
        position: idx + 1,
      })),
      rawComposition: actives?.join(", ") || "",
      isFromCatalog: false,
      addedAt: now,
      timeOfDay,
      isPlaceholder: true,
    });

    const items: CosmeticBagItem[] = [
      ...plan.am.map((step) => createPlaceholder(step.type, step.note, "am", step.actives)),
      ...plan.pm.map((step) => createPlaceholder(step.type, step.note, "pm", step.actives)),
    ];

    if (targetScenarioId && targetScenarioId !== activeScenarioId) {
      switchScenario(targetScenarioId);
    }
    replaceWizardPlaceholders(items);
    onClose();
  };

  if (!plan) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-60">
        <div className="bg-surface rounded-t-2xl sm:rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl flex flex-col">
          <div className="px-5 py-4 border-b border-border-main flex items-center justify-between sticky top-0 bg-surface z-10">
            <div>
              <h2 className="font-serif font-bold text-[20px] text-text-primary">{t('cosmeticBag.wizardTitle')}</h2>
              <p className="text-xs text-text-tertiary mt-0.5">{t('cosmeticBag.wizardSubtitle')}</p>
            </div>
            <button data-testid="routine-wizard-close" onClick={onClose} className="p-2 text-text-tertiary hover:text-text-secondary transition-colors" aria-label={String(t('cosmeticBag.wizardClose'))}>
              <X size={20} />
            </button>
          </div>

          <div className="p-5 grid grid-cols-2 gap-3">
            {GOAL_META.map((g) => (
              <button
                key={g.goal}
                onClick={() => setSelectedGoal(g.goal)}
                className="flex flex-col items-center gap-2 p-4 rounded-xl border border-border-main bg-surface hover:border-primary/50 hover:shadow-sm transition-all text-left"
              >
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${g.color}`}>
                  {g.icon}
                </div>
                <span className="text-[13px] font-medium text-text-primary text-center">{goalLabel(g.goal)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-60">
      <div className="bg-surface rounded-t-2xl sm:rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl flex flex-col">
        <div className="px-5 py-4 border-b border-border-main flex items-center justify-between sticky top-0 bg-surface z-10">
          <div>
            <h2 className="font-serif font-bold text-[20px] text-text-primary">{plan.label}</h2>
            <p className="text-xs text-text-tertiary mt-0.5">{plan.description}</p>
          </div>
          <button onClick={onClose} className="p-2 text-text-tertiary hover:text-text-secondary transition-colors" aria-label="Закрыть">
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Profile-aware banner */}
          {(isPregnant || isSensitive) && (
            <div className={`flex items-start gap-2 rounded-xl p-3 border ${isPregnant ? "bg-red-50 border-red-100" : "bg-amber-50 border-amber-100"}`}>
              <AlertTriangle size={16} className={`shrink-0 mt-0.5 ${isPregnant ? "text-red-500" : "text-amber-500"}`} />
              <div className="text-[12px] leading-relaxed">
                {isPregnant && (
                  <p className="text-red-700">
                    {String(t('cosmeticBag.wizardPregnancyWarning'))}
                  </p>
                )}
                {isSensitive && (
                  <p className={isPregnant ? "text-amber-700 mt-1" : "text-amber-700"}>
                    {String(t('cosmeticBag.wizardSensitiveWarning'))}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Skin type tip */}
          {profile.skinType === "dry" && (
            <div className="flex items-start gap-2 bg-blue-50 rounded-xl p-3 border border-blue-100">
              <Droplets size={16} className="text-blue-500 shrink-0 mt-0.5" />
              <p className="text-[12px] text-blue-700 leading-relaxed">
                {String(t('cosmeticBag.wizardDryTip'))}
              </p>
            </div>
          )}
          {profile.skinType === "oily" && (
            <div className="flex items-start gap-2 bg-blue-50 rounded-xl p-3 border border-blue-100">
              <Droplets size={16} className="text-blue-500 shrink-0 mt-0.5" />
              <p className="text-[12px] text-blue-700 leading-relaxed">
                {String(t('cosmeticBag.wizardOilyTip'))}
              </p>
            </div>
          )}

          {/* AM */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-full bg-amber-50 flex items-center justify-center">
                <Sun size={16} className="text-amber-500" />
              </div>
              <h3 className="font-semibold text-text-primary">{t('cosmeticBag.wizardAmRoutine')}</h3>
            </div>
            <div className="space-y-2">
              {plan.am.map((step, idx) => {
                const warn = stepWarning(step.actives);
                return (
                  <div key={idx} className={`flex items-start gap-3 rounded-xl p-3 border ${warn.variant === "danger" ? "bg-red-50 border-red-100" : warn.variant === "caution" ? "bg-amber-50 border-amber-100" : "bg-surface-secondary border-border-light"}`}>
                    <span className="text-[11px] font-bold text-primary mt-0.5">{idx + 1}</span>
                    <div className="flex-1">
                      <p className="text-[14px] font-medium text-text-primary">{labelForType(step.type, t)}</p>
                      <p className="text-[12px] text-text-secondary mt-0.5">{step.note}</p>
                      {step.actives && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {step.actives.map((a) => (
                            <span key={a} className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary">{a}</span>
                          ))}
                        </div>
                      )}
                      {warn.variant && (
                        <p className={`text-[11px] mt-1.5 font-medium ${warn.variant === "danger" ? "text-red-600" : "text-amber-600"}`}>
                          {warn.text}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* PM */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-full bg-indigo-50 flex items-center justify-center">
                <Moon size={16} className="text-indigo-500" />
              </div>
              <h3 className="font-semibold text-text-primary">{t('cosmeticBag.wizardPmRoutine')}</h3>
            </div>
            <div className="space-y-2">
              {plan.pm.map((step, idx) => {
                const warn = stepWarning(step.actives);
                return (
                  <div key={idx} className={`flex items-start gap-3 rounded-xl p-3 border ${warn.variant === "danger" ? "bg-red-50 border-red-100" : warn.variant === "caution" ? "bg-amber-50 border-amber-100" : "bg-surface-secondary border-border-light"}`}>
                    <span className="text-[11px] font-bold text-primary mt-0.5">{idx + 1}</span>
                    <div className="flex-1">
                      <p className="text-[14px] font-medium text-text-primary">{labelForType(step.type, t)}</p>
                      <p className="text-[12px] text-text-secondary mt-0.5">{step.note}</p>
                      {step.actives && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {step.actives.map((a) => (
                            <span key={a} className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary">{a}</span>
                          ))}
                        </div>
                      )}
                      {warn.variant && (
                        <p className={`text-[11px] mt-1.5 font-medium ${warn.variant === "danger" ? "text-red-600" : "text-amber-600"}`}>
                          {warn.text}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Important note */}
          <div className="flex items-start gap-2 bg-surface-secondary rounded-xl p-3 border border-border-light">
            <AlertTriangle size={16} className="text-text-tertiary shrink-0 mt-0.5" />
            <p className="text-[12px] text-text-secondary leading-relaxed">
              {t('cosmeticBag.wizardTemplateNote')}
            </p>
          </div>
        </div>

        {scenarios.length > 0 && (
          <div className="px-5 pb-2 space-y-2">
            {scenarios.length > 1 ? (
              <label className="block">
                <span className="text-[12px] text-text-tertiary mb-1 block">
                  {t('cosmeticBag.scenarios.selectRoutine')}
                </span>
                <select
                  value={targetScenarioId || activeScenarioId || ''}
                  onChange={(e) => setTargetScenarioId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border-main bg-surface text-[13px] text-text-primary"
                >
                  {scenarios.map((scenario) => (
                    <option key={scenario.id} value={scenario.id}>
                      {scenario.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : activeScenario ? (
              <p className="text-[12px] text-text-tertiary">
                {String(t('cosmeticBag.scenarios.addTo')).replace('{{name}}', activeScenario.name)}
              </p>
            ) : null}
          </div>
        )}

        {/* Actions */}
        <div className="px-5 py-4 border-t border-border-main sticky bottom-0 bg-surface flex gap-3 pb-safe">
          <button
            onClick={() => setSelectedGoal(null)}
            className="flex-1 py-3 rounded-xl border border-border-main text-text-secondary font-medium hover:bg-surface-secondary transition-colors"
          >
            {t('cosmeticBag.wizardBack')}
          </button>
          <button
            data-testid="routine-wizard-add"
            onClick={handleAddPlaceholders}
            className="flex-1 py-3 rounded-xl bg-primary text-white font-medium flex items-center justify-center gap-2 hover:bg-primary-dark transition-colors"
          >
            <Plus size={18} /> {t('cosmeticBag.wizardAddToBag')}
          </button>
        </div>
      </div>
    </div>
  );
}

function labelForType(type: ProductType, t: (key: any) => any): string {
  return getProductTypeLabel(t, type);
}
