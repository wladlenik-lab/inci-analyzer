import React from "react";
import { clsx } from "clsx";
import { Sparkles, CheckCircle2, AlertTriangle, XCircle, Lightbulb, Trophy, Star, Frown } from "lucide-react";
import { useTranslation } from "../../i18n";
import { useAppStore } from "../../store";
import { MetricConfidenceBadge } from "./MetricConfidenceBadge";

/**
 * Enhanced expert conclusion card — shows the conclusion text plus a compact
 * summary of the top findings from the structured report so the user
 * immediately understands WHY the product received this score.
 * Changes appearance based on product's overall score.
 */
export function ExpertConclusionCard() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis) return null;

  const rawConclusion = currentAnalysis.structuredReport?.conclusion || currentAnalysis.aiConclusion || null;
  const isFallback = !rawConclusion;
  const score = currentAnalysis.overallScore || 0;

  // Determine score category for styling
  const getScoreCategory = () => {
    if (score >= 8) return "excellent";
    if (score >= 6) return "good";
    if (score >= 4) return "average";
    return "poor";
  };

  const category = getScoreCategory();

  // Config for each score category
  const categoryConfig = {
    excellent: {
      bg: "bg-emerald-50",
      border: "border-emerald-200",
      accent: "text-emerald-600",
      accentBg: "bg-emerald-400",
      icon: Trophy,
      borderT: "border-emerald-200"
    },
    good: {
      bg: "bg-sky-50",
      border: "border-sky-200",
      accent: "text-sky-600",
      accentBg: "bg-sky-400",
      icon: Star,
      borderT: "border-sky-200"
    },
    average: {
      bg: "bg-amber-50",
      border: "border-amber-200",
      accent: "text-amber-600",
      accentBg: "bg-amber-400",
      icon: AlertTriangle,
      borderT: "border-amber-200"
    },
    poor: {
      bg: "bg-rose-50",
      border: "border-rose-200",
      accent: "text-rose-600",
      accentBg: "bg-rose-400",
      icon: Frown,
      borderT: "border-rose-200"
    }
  };

  const config = categoryConfig[category];
  const HeaderIcon = config.icon;

  // Resolve i18n keys in conclusion (e.g. "cosmeticBag.reportConclusionBad:3")
  const resolveConclusion = (text: string | null): string | null => {
    if (!text) return text;
    if (!text.startsWith("cosmeticBag.")) return text;
    const colonIdx = text.indexOf(":", "cosmeticBag.".length);
    if (colonIdx === -1) {
      const resolved = t(text);
      return typeof resolved === "string" && resolved !== text ? resolved : text;
    }
    const key = text.slice(0, colonIdx);
    const param = text.slice(colonIdx + 1);
    const template = t(key);
    if (typeof template !== "string" || template === key) return text;
    return template
      .replace("{{count}}", param)
      .replace("{{productType}}", param);
  };

  const resolveKey = (key: string): string => {
    if (!key) return key;
    const result = t(key);
    return typeof result === "string" && result !== key ? result : key;
  };

  const aiText = resolveConclusion(rawConclusion);

  // Pick top findings from structured report (max 4)
  const findings = (currentAnalysis.structuredReport?.findings || []).slice(0, 4);
  const strengthItems = (currentAnalysis.scoreBreakdown || [])
    .filter((item) => item.id !== "overall" && item.impact === "positive")
    .sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0) || b.score - a.score)
    .slice(0, 2);
  const limitationItems = (currentAnalysis.scoreBreakdown || [])
    .filter((item) => item.id !== "overall" && item.impact !== "positive")
    .sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0) || a.score - b.score)
    .slice(0, 2);

  const findingIcon = (icon: string) => {
    switch (icon) {
      case "✅": return <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />;
      case "⚠️": return <AlertTriangle size={14} className="text-amber-600 shrink-0" />;
      case "❌": return <XCircle size={14} className="text-rose-600 shrink-0" />;
      case "💡": return <Lightbulb size={14} className="text-sky-600 shrink-0" />;
      default: return <Sparkles size={14} className={clsx(config.accent, "shrink-0")} />;
    }
  };

  return (
    <div className="mx-4 mt-3">
      {/* Main conclusion card */}
      <div className={clsx(config.bg, config.border, "rounded-2xl overflow-hidden shadow-sm relative")}>
        <div className={clsx("absolute top-0 left-0 w-1 h-full", config.accentBg)} />
        <div className="p-5">
          <div className="flex justify-between items-center mb-3">
            <div className="flex items-center gap-2">
              <HeaderIcon size={16} className={clsx(config.accent, "animate-pulse")} />
              <h3 className={clsx("font-sans font-bold text-[11px] uppercase tracking-wider", config.accent)}>
                {t("result.expertAnalysis") || "Экспертный анализ"}
              </h3>
            </div>
            {/* Ф1: числовая оценка показывается ровно один раз (в ResultHeroCard).
                Здесь остаётся только категориальная стилистика цветом/иконкой. */}
            {isFallback && (
              <span
                className="font-sans font-semibold text-[10px] px-2 py-0.5 rounded-md bg-border-main text-text-secondary">
                {t("result.basicAnalysis")}
              </span>
            )}
          </div>

          {currentAnalysis.analysisConfidence && (
            <div className="mb-3">
              <MetricConfidenceBadge confidence={currentAnalysis.analysisConfidence} />
            </div>
          )}

          {/* Conclusion text — italic + pre-line preserves the author's
              line breaks in multi-paragraph conclusions */}
          <div
            className={clsx(
              "text-[14px] font-semibold text-text-primary leading-relaxed mb-1",
              aiText && "italic whitespace-pre-line",
            )}
          >
            {aiText ? aiText : t("result.basicAnalysisDesc") || "Анализ состава завершен. Проверьте список ингредиентов ниже."}
          </div>

          {(strengthItems.length > 0 || limitationItems.length > 0) && (
            <div className={clsx("mt-3 pt-3 border-t", config.borderT, "space-y-2.5")}>
              {strengthItems.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-text-tertiary mb-1.5">
                    {t("result.mainStrengths") || "Что тянет оценку вверх"}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {strengthItems.map((item) => (
                      <span
                        key={item.id}
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-1 text-[11px] border border-emerald-200"
                      >
                        <CheckCircle2 size={11} />
                        {item.title}: {item.score}/10
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {limitationItems.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-text-tertiary mb-1.5">
                    {t("result.mainLimitations") || "Что ограничивает оценку"}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {limitationItems.map((item) => (
                      <span
                        key={item.id}
                        className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 px-2.5 py-1 text-[11px] border border-amber-200"
                      >
                        <AlertTriangle size={11} />
                        {item.title}: {item.score}/10
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Key findings — compact rows */}
          {findings.length > 0 && (
            <div className={clsx("mt-3 pt-3 border-t", config.borderT, "space-y-2")}>
              {findings.map((finding, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  {findingIcon(finding.icon)}
                  <div className="flex-1 min-w-0">
                    <span className="text-[12px] font-semibold text-text-primary">
                      {resolveKey(finding.name)}
                    </span>
                    {finding.note && (
                      <span className="text-[12px] text-text-secondary ml-1">
                        — {resolveKey(finding.note)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Keep the old name for backward compatibility
export { ExpertConclusionCard as AIConclusionCard };
