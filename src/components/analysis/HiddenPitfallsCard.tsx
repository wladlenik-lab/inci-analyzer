import React from "react";
import { AlertTriangle } from "lucide-react";
import { useTranslation } from "../../i18n";
import { useAppStore } from "../../store/appStore";

export function HiddenPitfallsCard() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis) return null;

  const visibleIngredients = profile.showUnknownIngredients
    ? currentAnalysis.ingredients
    : currentAnalysis.ingredients.filter((ing) => ing.rating !== "unknown");

  const redFlags = [
    ...currentAnalysis.conflicts,
    ...currentAnalysis.warnings.filter((w) =>
      /крит|беремен|противоп|опас|risk|conflict|avoid/i.test(w),
    ),
  ].slice(0, 6);

  const unknownInTop = visibleIngredients
    .filter((i) => i.rating === "unknown" && i.position > 0 && i.position <= 6)
    .slice(0, 4);

  const marketingDoseIngredients = visibleIngredients
    .filter((i) => i.isMarketing)
    .slice(0, 6);

  if (redFlags.length === 0 && unknownInTop.length === 0 && marketingDoseIngredients.length === 0) {
    return null;
  }

  return (
    <div className="mx-4 mt-3 bg-surface border border-[#FFCDD2] rounded-2xl p-4">
      <h3 className="font-sans font-semibold text-[15px] text-[#B71C1C] mb-2 flex items-center">
        <AlertTriangle size={16} className="mr-1.5" />{" "}
        {t("result.hiddenPitfalls")}
      </h3>

      {redFlags.length > 0 && (
        <div className="mb-3">
          <div className="font-sans text-[12px] uppercase tracking-[0.6px] text-[#C62828] mb-1.5">
            {t("result.criticalSignals")}
          </div>
          <div className="space-y-1.5">
            {redFlags.map((item, i) => (
              <div
                key={i}
                className="font-sans text-[13px] text-text-primary bg-[#FFEBEE] border border-[#FFCDD2] rounded-lg px-2.5 py-2"
              >
                {item}
              </div>
            ))}
          </div>
        </div>
      )}

      {unknownInTop.length > 0 && (
        <div className="mb-3">
          <div className="font-sans text-[12px] uppercase tracking-[0.6px] text-[#607D8B] mb-1.5">
            {t("result.unknownTop")}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {unknownInTop.map((ing) => (
              <span
                key={`${ing.name}-${ing.position}`}
                className="bg-[#ECEFF1] text-[#455A64] font-sans text-[11px] px-2 py-0.5 rounded-md"
              >
                #{ing.position} {ing.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {marketingDoseIngredients.length > 0 && (
        <div>
          <div className="font-sans text-[12px] uppercase tracking-[0.6px] text-[#E65100] mb-1.5">
            {t("result.likelyMarketing")}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {marketingDoseIngredients.map((ing) => (
              <span
                key={`${ing.name}-${ing.position}`}
                className="bg-[#FFF3E0] text-[#E65100] font-sans text-[11px] px-2 py-0.5 rounded-md"
              >
                {ing.name}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
