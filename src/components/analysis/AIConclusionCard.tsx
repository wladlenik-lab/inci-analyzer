import React from "react";
import { clsx } from "clsx";
import { Sparkles, CheckCircle2, AlertTriangle, XCircle, Lightbulb } from "lucide-react";
import { useTranslation } from "../../i18n";
import { useAppStore } from "../../store";

/**
 * Enhanced AI verdict card — shows the conclusion text plus a compact
 * summary of the top findings from the structured report so the user
 * immediately understands WHY the product received this score.
 */
export function AIConclusionCard() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis) return null;

  const rawConclusion = currentAnalysis.structuredReport?.conclusion || currentAnalysis.aiConclusion || null;
  const isFallback = !rawConclusion;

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

  const findingIcon = (icon: string) => {
    switch (icon) {
      case "✅": return <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />;
      case "⚠️": return <AlertTriangle size={14} className="text-amber-600 shrink-0" />;
      case "❌": return <XCircle size={14} className="text-rose-600 shrink-0" />;
      case "💡": return <Lightbulb size={14} className="text-sky-600 shrink-0" />;
      default: return <Sparkles size={14} className="text-primary shrink-0" />;
    }
  };

  return (
    <div className="mx-4 mt-3">
      {/* Main conclusion card */}
      <div className="bg-surface-secondary/50 border border-primary/10 rounded-2xl overflow-hidden shadow-sm relative">
        <div className="absolute top-0 left-0 w-1 h-full bg-primary/40" />
        <div className="p-5">
          <div className="flex justify-between items-center mb-3">
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-primary animate-pulse" />
              <h3 className="font-sans font-bold text-[11px] text-primary uppercase tracking-wider">
                {t("result.expertAnalysis") || "Вердикт ИИ"}
              </h3>
            </div>
            <span
              className={clsx(
                "font-sans font-semibold text-[10px] px-2 py-0.5 rounded-md",
                isFallback
                  ? "bg-border-main text-text-secondary"
                  : "bg-primary text-white"
              )}
            >
              {isFallback ? t("result.basicAnalysis") : "AI"}
            </span>
          </div>

          {/* Conclusion text */}
          <div className="font-sans text-[15px] font-medium text-text-primary leading-relaxed italic mb-1">
            {aiText ? `«${aiText}»` : t("result.basicAnalysisDesc") || "Анализ состава завершен. Проверьте список ингредиентов ниже."}
          </div>

          {/* Key findings — compact rows */}
          {findings.length > 0 && (
            <div className="mt-3 pt-3 border-t border-primary/10 space-y-2">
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