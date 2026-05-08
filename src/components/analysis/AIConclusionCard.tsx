import React from "react";
import { clsx } from "clsx";
import { useTranslation } from "../../i18n";
import { useAppStore } from "../../store/appStore";

export function AIConclusionCard() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis) return null;

  const aiText = currentAnalysis.aiConclusion || null;
  const isFallback = !aiText;
  const isAiLoading = false;

  return (
    <div className="mx-4 mt-3 bg-surface border border-border-main rounded-2xl p-4 shadow-sm">
      <div className="flex justify-between items-center mb-3">
        <h3 className="font-sans font-semibold text-[14px] text-text-primary">
          {t("result.expertAnalysis")}
        </h3>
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
          <div className="h-3.5 bg-gray-200 rounded-full w-full"></div>
          <div className="h-3.5 bg-gray-200 rounded-full w-11/12"></div>
          <div className="h-3.5 bg-gray-200 rounded-full w-4/5"></div>
        </div>
      ) : (
        <div className="font-sans text-[14px] text-[#333333] leading-[22px] whitespace-pre-line">
          {aiText}
        </div>
      )}
    </div>
  );
}