import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAppStore } from "../store";
import { useTranslation } from "../i18n";
import { analyzeCosmeticBag } from "../services";
import { RoutineIntelligenceCard } from "../components/routine";
import {
  ArrowLeft,
  AlertTriangle,
  Sparkles,
  CheckCircle,
  AlertCircle,
  Clock,
  Calendar,
  Target,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Shield,
  Droplets,
  Sun,
  Moon,
} from "lucide-react";
import type {
  CosmeticBagAnalysis,
  RoutineConflict,
  RoutineSynergy,
  MissingStep,
  WeeklyScheduleEntry,
} from "../types";

// Score ring component
function ScoreRing({
  score,
  label,
  color,
}: {
  score: number;
  label: string;
  color: string;
}) {
  const circumference = 2 * Math.PI * 40;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-24 h-24">
        <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
          <circle
            cx="50"
            cy="50"
            r="40"
            fill="none"
            stroke="#E8E8E4"
            strokeWidth="8"
          />
          <circle
            cx="50"
            cy="50"
            r="40"
            fill="none"
            stroke={color}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-all duration-1000"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-2xl font-bold text-primary">{score}</span>
        </div>
      </div>
      <span className="text-xs text-secondary mt-2 text-center">{label}</span>
    </div>
  );
}

// Conflict card
function ConflictCard({
  conflict,
}: {
  conflict: RoutineConflict;
  key?: React.Key;
}) {
  const icons = {
    critical: <AlertTriangle className="w-5 h-5 text-red-500" />,
    warning: <AlertCircle className="w-5 h-5 text-orange-500" />,
    info: <AlertCircle className="w-5 h-5 text-blue-500" />,
  };

  const colors = {
    critical: "border-red-200 bg-red-50",
    warning: "border-orange-200 bg-orange-50",
    info: "border-blue-200 bg-blue-50",
  };

  return (
    <div className={`rounded-xl p-4 border ${colors[conflict.severity]}`}>
      <div className="flex items-start gap-3">
        {icons[conflict.severity]}
        <div className="flex-1">
          <p className="font-medium text-primary">
            {conflict.products.join(" + ")}
          </p>
          <p className="text-sm text-secondary mt-1">{conflict.reason}</p>
          <div className="mt-2 flex items-start gap-2 text-sm">
            <CheckCircle className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
            <span className="text-secondary">{conflict.recommendation}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// Synergy card
function SynergyCard({
  synergy,
}: {
  synergy: RoutineSynergy;
  key?: React.Key;
}) {
  return (
    <div className="rounded-xl p-4 border border-green-200 bg-green-50">
      <div className="flex items-start gap-3">
        <Sparkles className="w-5 h-5 text-green-600" />
        <div className="flex-1">
          <p className="font-medium text-primary">
            {synergy.products.join(" + ")}
          </p>
          <p className="text-sm text-green-700 font-medium mt-1">
            {synergy.benefit}
          </p>
          <p className="text-sm text-secondary mt-1">{synergy.mechanism}</p>
        </div>
      </div>
    </div>
  );
}

// Missing step card
function MissingStepCard({
  step,
  labels,
}: {
  step: MissingStep;
  key?: React.Key;
  labels?: { critical: string; recommended: string; suggested: string };
}) {
  const defaultLabels = {
    critical: "Важно",
    recommended: "Рекомендуется",
    suggested: "Рекомендуем",
  };
  const l = labels || defaultLabels;
  return (
    <div
      className={`rounded-xl p-4 border ${step.importance === "critical" ? "border-red-200 bg-red-50" : "border-yellow-200 bg-yellow-50"}`}
    >
      <div className="flex items-start gap-3">
        {step.importance === "critical" ? (
          <AlertTriangle className="w-5 h-5 text-red-500" />
        ) : (
          <Target className="w-5 h-5 text-yellow-600" />
        )}
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className="font-medium text-primary">{step.step}</span>
            <span
              className={`text-xs px-2 py-0.5 rounded-full ${step.importance === "critical" ? "bg-red-200 text-red-700" : "bg-yellow-200 text-yellow-700"}`}
            >
              {step.importance === "critical" ? l.critical : l.recommended}
            </span>
          </div>
          <p className="text-sm text-secondary mt-1">{step.reason}</p>
          {step.suggestedProducts.length > 0 && (
            <p className="text-xs text-secondary mt-2">
              💡 {l.suggested}: {step.suggestedProducts.join(", ")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// Routine step with wait time
function RoutineStep({
  step,
  productName,
  productType,
  waitTime,
  isLast,
  waitLabel,
}: {
  step: number;
  productName: string;
  productType: string;
  waitTime?: number;
  isLast: boolean;
  key?: React.Key;
  waitLabel?: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="flex flex-col items-center">
        <div className="w-8 h-8 rounded-full bg-[#C8A882] text-white flex items-center justify-center font-bold text-sm">
          {step}
        </div>
        {!isLast && <div className="w-0.5 h-full bg-[#E8E8E4] my-1" />}
      </div>
      <div className="flex-1 pb-6">
        <p className="font-medium text-primary">{productName}</p>
        <p className="text-xs text-secondary">{productType}</p>
        {waitTime && !isLast && (
          <div className="flex items-center gap-1 mt-2 text-xs text-[#C8A882]">
            <Clock className="w-3 h-3" />
            <span>
              {waitLabel || "Подождите"} {waitTime} сек
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

// Weekly schedule day
function ScheduleDay({
  schedule,
  labels,
}: {
  schedule: WeeklyScheduleEntry;
  key?: React.Key;
  labels?: { am: string; pm: string; noProducts: string };
}) {
  const [expanded, setExpanded] = useState(false);
  const defaultLabels = {
    am: "Утро",
    pm: "Вечер",
    noProducts: "Нет продуктов",
  };
  const l = labels || defaultLabels;

  return (
    <div className="border-b border-[#E8E8E4] last:border-0">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full py-3 flex items-center justify-between"
      >
        <span className="font-medium text-primary">{schedule.day}</span>
        {expanded ? (
          <ChevronUp className="w-5 h-5 text-secondary" />
        ) : (
          <ChevronDown className="w-5 h-5 text-secondary" />
        )}
      </button>
      {expanded && (
        <div className="pb-3 space-y-2">
          <div className="flex items-start gap-2">
            <Sun className="w-4 h-4 text-[#C8A882] mt-0.5" />
            <div>
              <span className="text-xs text-secondary">{l.am}:</span>
              <p className="text-sm text-primary">
                {schedule.am.length > 0
                  ? schedule.am.join(" → ")
                  : l.noProducts}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Moon className="w-4 h-4 text-[#8B7355] mt-0.5" />
            <div>
              <span className="text-xs text-secondary">{l.pm}:</span>
              <p className="text-sm text-primary">
                {schedule.pm.length > 0
                  ? schedule.pm.join(" → ")
                  : l.noProducts}
              </p>
            </div>
          </div>
          {schedule.notes && (
            <p className="text-xs text-[#C8A882] mt-1">{schedule.notes}</p>
          )}
        </div>
      )}
    </div>
  );
}

export function CosmeticBagResultScreen() {
  const navigate = useNavigate();
  const { cosmeticBag, profile, cosmeticBagAnalysis, setCosmeticBagAnalysis } =
    useAppStore();
  const { t } = useTranslation(profile.language);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<
    "overview" | "routine" | "schedule"
  >("overview");

  const askSpiritAboutBag = () => {
    navigate("/spirit", {
      state: {
        context: "cosmetic_bag_analysis",
        prefillQuestion: "Что можно улучшить в моей рутине?",
      },
    });
  };

  useEffect(() => {
    const analyze = async () => {
      if (cosmeticBag.length === 0) {
        navigate("/cosmeticbag");
        return;
      }

      // Use cached analysis if available and items match
      if (cosmeticBagAnalysis) {
        const cachedIds = cosmeticBagAnalysis.items.map((i) => i.id).sort();
        const currentIds = cosmeticBag.map((i) => i.id).sort();
        if (JSON.stringify(cachedIds) === JSON.stringify(currentIds)) {
          setLoading(false);
          return;
        }
      }

      try {
        setLoading(true);
        const result = await analyzeCosmeticBag({
          items: cosmeticBag.map((item) => ({
            id: item.id,
            name: item.name,
            product_type: item.productType,
            ingredients: item.ingredients,
            time_of_day: item.timeOfDay,
          })),
          skin_type: profile.skinType,
          concerns: profile.concerns,
          is_pregnant: profile.pregnancy,
          strict_mode: profile.strictMode,
        });

        // Convert API response to our type (snake_case to camelCase)
        const analysis: CosmeticBagAnalysis = {
          overallScore: result.overall_score,
          compatibilityScore: result.compatibility_score,
          goalCoverage: result.goal_coverage,
          conflicts: result.conflicts,
          synergies: result.synergies,
          missingSteps: result.missing_steps.map((s) => ({
            step: s.step,
            importance: s.importance,
            reason: s.reason,
            suggestedProducts: s.suggested_products,
          })),
          routineOrder: {
            am: result.routine_order.am.map((r) => ({
              productId: r.product_id,
              step: r.step,
              waitTime: r.wait_time,
            })),
            pm: result.routine_order.pm.map((r) => ({
              productId: r.product_id,
              step: r.step,
              waitTime: r.wait_time,
            })),
          },
          weeklySchedule: result.weekly_schedule,
          skinTypeMatch: result.skin_type_match,
          concernsAddressed: result.concerns_addressed,
          concernsMissed: result.concerns_missed,
          // v2: Routine intelligence overlay (overlap / layering /
          // photostability / seasonal). Optional — backend may omit on
          // legacy responses.
          intelligence: result.intelligence
            ? {
                overlaps: (result.intelligence.overlaps || []).map((o: any) => ({
                  activeClass: o.active_class,
                  labelRu: o.label_ru,
                  products: o.products || [],
                  severity: o.severity,
                  adviceRu: o.advice_ru || "",
                })),
                amLayering: (result.intelligence.am_layering || []).map((s: any) => ({
                  order: s.order,
                  productName: s.product_name,
                  layerLabelRu: s.layer_label_ru,
                  waitSeconds: s.wait_seconds,
                  noteRu: s.note_ru,
                })),
                pmLayering: (result.intelligence.pm_layering || []).map((s: any) => ({
                  order: s.order,
                  productName: s.product_name,
                  layerLabelRu: s.layer_label_ru,
                  waitSeconds: s.wait_seconds,
                  noteRu: s.note_ru,
                })),
                photostabilityWarnings: (
                  result.intelligence.photostability_warnings || []
                ).map((w: any) => ({
                  productName: w.product_name,
                  issueRu: w.issue_ru,
                  severity: w.severity,
                })),
                seasonal: result.intelligence.seasonal
                  ? {
                      season: result.intelligence.seasonal.season,
                      notes: result.intelligence.seasonal.notes || [],
                    }
                  : null,
              }
            : undefined,
          // Legacy fields
          items: cosmeticBag,
          selectedGoal: "hydration",
          goalLabel: "Увлажнение",
          missingActives: [],
          duplicateActives: [],
          recommendations: result.recommendations,
          aiConclusion: result.ai_conclusion,
        };

        setCosmeticBagAnalysis(analysis);
      } catch (err: any) {
        setError(err.message || "Ошибка анализа");
      } finally {
        setLoading(false);
      }
    };

    analyze();
  }, [cosmeticBag, profile]);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-background">
        <div className="w-16 h-16 border-4 border-[#C8A882] border-t-transparent rounded-full animate-spin" />
        <p className="mt-4 text-secondary font-medium">
          {t("cosmeticBag.analyzing")}
        </p>
        <p className="mt-2 text-xs text-[#999999]">
          {t("cosmeticBag.checkingCompatibility")}
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-background px-4">
        <AlertTriangle className="w-12 h-12 text-red-500 mb-4" />
        <p className="text-primary font-medium text-center">{error}</p>
        <button
          onClick={() => navigate("/cosmeticbag")}
          className="mt-4 px-6 py-3 rounded-xl bg-[#C8A882] text-white font-medium"
        >
          {t("common.back")}
        </button>
      </div>
    );
  }

  if (!cosmeticBagAnalysis) return null;

  const analysis = cosmeticBagAnalysis;

  return (
    <div className="flex-1 flex flex-col bg-background">
      {/* Header */}
      <div className="px-4 py-4 bg-surface border-b border-[#E8E8E4]">
        <button
          onClick={() => navigate("/cosmeticbag")}
          className="flex items-center gap-2 text-secondary mb-2"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>{t("common.back")}</span>
        </button>
        <h1 className="text-xl font-bold text-primary">
          {t("cosmeticBag.analysisTitle")}
        </h1>
        <p className="text-sm text-secondary">
          {t("cosmeticBag.productsCount", { count: cosmeticBag.length })}
        </p>
      </div>

      {/* Tabs */}
      <div className="flex bg-surface border-b border-[#E8E8E4]">
        {[
          { id: "overview", label: t("cosmeticBag.tabOverview"), icon: Target },
          { id: "routine", label: t("cosmeticBag.tabRoutine"), icon: Clock },
          {
            id: "schedule",
            label: t("cosmeticBag.tabSchedule"),
            icon: Calendar,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex-1 py-3 flex items-center justify-center gap-2 transition-colors ${
              activeTab === tab.id
                ? "text-[#C8A882] border-b-2 border-[#C8A882] bg-[#FAF8F5]"
                : "text-[#999999] hover:bg-[#FAF8F5]"
            }`}
          >
            <tab.icon className="w-4 h-4" />
            <span className="font-medium text-sm">{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* Score Cards */}
            <div className="flex justify-around">
              <ScoreRing
                score={analysis.overallScore}
                label={t("cosmeticBag.overallScore")}
                color="#C8A882"
              />
              <ScoreRing
                score={analysis.compatibilityScore}
                label={t("cosmeticBag.compatibility")}
                color={
                  analysis.compatibilityScore > 70
                    ? "#22c55e"
                    : analysis.compatibilityScore > 40
                      ? "#f59e0b"
                      : "#ef4444"
                }
              />
              <ScoreRing
                score={analysis.skinTypeMatch}
                label={t("cosmeticBag.skinMatch")}
                color="#8B7355"
              />
            </div>

            {/* Skin Type Match */}
            <div className="bg-surface rounded-xl p-4 border border-[#E8E8E4]">
              <div className="flex items-center gap-2 mb-3">
                <Droplets className="w-5 h-5 text-[#C8A882]" />
                <span className="font-medium text-primary">
                  {t("cosmeticBag.skinMatch")}
                </span>
              </div>
              <div className="space-y-2">
                {analysis.concernsAddressed.length > 0 && (
                  <div>
                    <span className="text-sm text-secondary">
                      {t("cosmeticBag.concernsAddressed")}:
                    </span>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {analysis.concernsAddressed.map((c) => (
                        <span
                          key={c}
                          className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded-full"
                        >
                          ✓ {c}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {analysis.concernsMissed.length > 0 && (
                  <div>
                    <span className="text-sm text-secondary">
                      {t("cosmeticBag.concernsMissed")}:
                    </span>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {analysis.concernsMissed.map((c) => (
                        <span
                          key={c}
                          className="text-xs bg-yellow-100 text-yellow-700 px-2 py-1 rounded-full"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Conflicts */}
            {analysis.conflicts.length > 0 && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <Shield className="w-5 h-5 text-red-500" />
                  <span className="font-medium text-primary">
                    {t("cosmeticBag.conflicts")} ({analysis.conflicts.length})
                  </span>
                </div>
                <div className="space-y-3">
                  {analysis.conflicts.map((conflict, idx) => (
                    <ConflictCard key={idx} conflict={conflict} />
                  ))}
                </div>
              </div>
            )}

            {/* Synergies */}
            {analysis.synergies.length > 0 && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <Sparkles className="w-5 h-5 text-green-600" />
                  <span className="font-medium text-primary">
                    {t("cosmeticBag.synergies")} ({analysis.synergies.length})
                  </span>
                </div>
                <div className="space-y-3">
                  {analysis.synergies.map((synergy, idx) => (
                    <SynergyCard key={idx} synergy={synergy} />
                  ))}
                </div>
              </div>
            )}

            {/* Missing Steps */}
            {analysis.missingSteps.length > 0 && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <AlertCircle className="w-5 h-5 text-orange-500" />
                  <span className="font-medium text-primary">
                    {t("cosmeticBag.missingSteps")} (
                    {analysis.missingSteps.length})
                  </span>
                </div>
                <div className="space-y-3">
                  {analysis.missingSteps.map((step, idx) => (
                    <MissingStepCard
                      key={idx}
                      step={step}
                      labels={{
                        critical: t("cosmeticBag.critical"),
                        recommended: t("cosmeticBag.recommended"),
                        suggested: t("cosmeticBag.recommendations"),
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Recommendations */}
            {analysis.recommendations.length > 0 && (
              <div className="bg-surface rounded-xl p-4 border border-[#E8E8E4]">
                <h3 className="font-medium text-primary mb-3">
                  {t("cosmeticBag.recommendations")}
                </h3>
                <ul className="space-y-2">
                  {analysis.recommendations.map((rec, idx) => (
                    <li
                      key={idx}
                      className="text-sm text-secondary flex items-start gap-2"
                    >
                      <ChevronRight className="w-4 h-4 text-[#C8A882] mt-0.5 flex-shrink-0" />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* v2: Routine intelligence overlay (overlap / layering /
                photostability / seasonal). Renders nothing if backend
                didn't include intelligence data, e.g. legacy responses. */}
            <RoutineIntelligenceCard intelligence={analysis.intelligence} />
          </div>
        )}

        {activeTab === "routine" && (
          <div className="space-y-6">
            {/* AM Routine */}
            <div className="bg-surface rounded-xl p-4 border border-[#E8E8E4]">
              <div className="flex items-center gap-2 mb-4">
                <Sun className="w-5 h-5 text-[#C8A882]" />
                <span className="font-medium text-primary">
                  {t("cosmeticBag.amRoutine")}
                </span>
              </div>
              {analysis.routineOrder.am.length > 0 ? (
                <div>
                  {analysis.routineOrder.am.map((step, idx) => {
                    const product = cosmeticBag.find(
                      (i) => i.id === step.productId,
                    );
                    if (!product) return null;
                    return (
                      <RoutineStep
                        step={step.step}
                        productName={product.name}
                        productType={product.productType as string}
                        waitTime={step.waitTime}
                        isLast={idx === analysis.routineOrder.am.length - 1}
                        waitLabel={t("cosmeticBag.waitTime", { seconds: "" })
                          .replace("0", "")
                          .replace("сек", "")
                          .trim()}
                      />
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-secondary text-center py-4">
                  {t("cosmeticBag.noProducts")}
                </p>
              )}
            </div>

            {/* PM Routine */}
            <div className="bg-surface rounded-xl p-4 border border-[#E8E8E4]">
              <div className="flex items-center gap-2 mb-4">
                <Moon className="w-5 h-5 text-[#8B7355]" />
                <span className="font-medium text-primary">
                  {t("cosmeticBag.pmRoutine")}
                </span>
              </div>
              {analysis.routineOrder.pm.length > 0 ? (
                <div>
                  {analysis.routineOrder.pm.map((step, idx) => {
                    const product = cosmeticBag.find(
                      (i) => i.id === step.productId,
                    );
                    if (!product) return null;
                    return (
                      <RoutineStep
                        step={step.step}
                        productName={product.name}
                        productType={product.productType as string}
                        waitTime={step.waitTime}
                        isLast={idx === analysis.routineOrder.pm.length - 1}
                        waitLabel={t("cosmeticBag.waitTime", { seconds: "" })
                          .replace("0", "")
                          .replace("сек", "")
                          .trim()}
                      />
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-secondary text-center py-4">
                  {t("cosmeticBag.noProducts")}
                </p>
              )}
            </div>
          </div>
        )}

        {activeTab === "schedule" && (
          <div className="bg-surface rounded-xl border border-[#E8E8E4]">
            <div className="p-4 border-b border-[#E8E8E4]">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-[#C8A882]" />
                <span className="font-medium text-primary">
                  {t("cosmeticBag.weeklySchedule")}
                </span>
              </div>
              <p className="text-xs text-secondary mt-1">
                {t("cosmeticBag.scheduleNote")}
              </p>
            </div>
            <div className="p-4">
              {analysis.weeklySchedule.map((schedule, idx) => (
                <ScheduleDay
                  key={idx}
                  schedule={schedule}
                  labels={{
                    am: t("cosmeticBag.am"),
                    pm: t("cosmeticBag.pm"),
                    noProducts: t("cosmeticBag.noProducts"),
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Spirit AI Float Button */}
      <div className="fixed bottom-24 right-4 z-30">
        <button
          onClick={askSpiritAboutBag}
          className="flex items-center gap-2 bg-primary text-white px-4 py-3 rounded-full shadow-lg active:opacity-80 transition-opacity"
        >
          <Sparkles size={18} />
          <span className="text-sm font-medium">Спросить Спирита</span>
        </button>
      </div>
    </div>
  );
}
