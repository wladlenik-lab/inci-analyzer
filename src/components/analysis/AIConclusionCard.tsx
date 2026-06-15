import React from "react";
import { clsx } from "clsx";
import { Sparkles } from "lucide-react";
import { useTranslation } from "../../i18n";
import { useAppStore } from "../../store";

export function AIConclusionCard() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis) return null;

  const rawConclusion = currentAnalysis.structuredReport?.conclusion || currentAnalysis.aiConclusion || null;
  const isFallback = !rawConclusion;
  const isAiLoading = false;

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

  const aiText = resolveConclusion(rawConclusion);

  return (
    <div className="mx-4 mt-3 bg-surface-secondary/50 border border-primary/10 rounded-2xl p-5 shadow-sm relative overflow-hidden group">
      <div className="absolute top-0 left-0 w-1 h-full bg-primary/40" />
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
      {isAiLoading ? (
        <div className="space-y-2 animate-pulse">
          <div className="h-3.5 bg-primary/10 rounded-full w-full"></div>
          <div className="h-3.5 bg-primary/10 rounded-full w-11/12"></div>
          <div className="h-3.5 bg-primary/10 rounded-full w-4/5"></div>
        </div>
      ) : (
        <div className="font-sans text-[15px] font-medium text-text-primary leading-relaxed italic">
          {aiText ? `«${aiText}»` : t("result.basicAnalysisDesc") || "Анализ состава завершен. Проверьте список ингредиентов ниже."}
        </div>
      )}
    </div>
  );
}