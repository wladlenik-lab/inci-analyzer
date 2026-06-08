import React from "react";
import { clsx } from "clsx";
import { BarChart3, TrendingUp, TrendingDown, Minus, Weight } from "lucide-react";
import { useTranslation } from "../../i18n";
import { useAppStore } from "../../store";

const scoreImpactConfig: Record<string, { bar: string; text: string; icon: typeof TrendingUp }> = {
  positive: { bar: "bg-emerald-500", text: "text-emerald-600", icon: TrendingUp },
  mixed: { bar: "bg-amber-500", text: "text-amber-600", icon: Minus },
  negative: { bar: "bg-rose-500", text: "text-rose-600", icon: TrendingDown },
};

export function ScoreBreakdownSection() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis?.scoreBreakdown || currentAnalysis.scoreBreakdown.length === 0) {
    return null;
  }

  // Separate overall from dimensions
  const overallItem = currentAnalysis.scoreBreakdown.find((item) => item.id === "overall");
  const dimensionItems = currentAnalysis.scoreBreakdown
    .filter((item) => item.id !== "overall")
    .sort((a, b) => b.score - a.score);

  if (dimensionItems.length === 0 && !overallItem) return null;

  return (
    <div className="px-4 pt-4">
      <div className="bg-surface border border-border-main rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-border-light flex items-center gap-2">
          <BarChart3 size={18} className="text-primary" />
          <span className="text-sm font-semibold text-text-primary">
            {t("result.whyScore") || "Разбор оценки"}
          </span>
        </div>

        {/* Overall summary (if present) */}
        {overallItem && (
          <div className="px-4 py-2.5 bg-primary/5 border-b border-border-light">
            <p className="font-sans text-[12px] text-text-secondary leading-snug">
              {overallItem.summary}
            </p>
          </div>
        )}

        <div className="p-4 space-y-4">
          {dimensionItems.map((item) => {
            const config = scoreImpactConfig[item.impact] || scoreImpactConfig.mixed;
            const Icon = config.icon;
            const percentage = Math.round((item.score / 10) * 100);
            const hasWeight = item.weight !== undefined && item.weight > 0;

            return (
              <div key={item.id} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Icon size={12} className={config.text} />
                    <span className="font-sans font-medium text-[13px] text-text-primary">
                      {item.title}
                    </span>
                    {hasWeight && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] text-text-tertiary bg-gray-100 px-1.5 py-0.5 rounded">
                        <Weight size={9} />
                        {Math.round(item.weight! * 100)}%
                      </span>
                    )}
                  </div>
                  <span className={clsx("font-sans font-semibold text-[13px]", config.text)}>
                    {item.score}/10
                  </span>
                </div>

                {/* Progress bar */}
                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className={clsx("h-full rounded-full transition-all duration-700", config.bar)}
                    style={{ width: `${percentage}%` }}
                  />
                </div>

                <p className="font-sans text-[12px] text-text-secondary leading-snug">
                  {item.summary}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
