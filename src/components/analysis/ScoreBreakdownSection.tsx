import React from "react";
import { clsx } from "clsx";
import { useTranslation } from "../../i18n";
import { useAppStore } from "../../store/appStore";

const scoreImpactStyles: Record<string, string> = {
  positive: "bg-status-good-light border-status-good",
  mixed: "bg-status-warning-light border-status-warning",
  negative: "bg-status-danger-light border-status-danger",
};

export function ScoreBreakdownSection() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis?.scoreBreakdown || currentAnalysis.scoreBreakdown.length === 0) {
    return null;
  }

  return (
    <div className="mx-4 mt-3 bg-surface border border-border-main rounded-2xl p-4">
      <h3 className="font-sans font-semibold text-[15px] text-text-primary mb-3">
        {t("result.whyScore")}
      </h3>
      <div className="space-y-2.5">
        {currentAnalysis.scoreBreakdown.map((item) => (
          <div
            key={item.id}
            className={clsx(
              "rounded-xl border-l-[3px] p-3",
              scoreImpactStyles[item.impact] || scoreImpactStyles.mixed,
            )}
          >
            <div className="flex items-center justify-between gap-3">
              <span className="font-sans font-semibold text-[14px] text-text-primary">
                {item.title}
              </span>
              <span className="font-sans text-[12px] text-text-secondary">
                {item.score}/10
              </span>
            </div>
            <p className="font-sans text-[13px] text-text-secondary mt-1">
              {item.summary}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
