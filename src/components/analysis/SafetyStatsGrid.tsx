import React from "react";
import { useTranslation } from "../../i18n";
import { useAppStore } from "../../store";

export function SafetyStatsGrid() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis) return null;

  const visibleIngredients = profile.showUnknownIngredients
    ? currentAnalysis.ingredients
    : currentAnalysis.ingredients.filter((ing) => ing.rating !== "unknown");

  const stats = {
    good: visibleIngredients.filter((i) => i.rating === "good").length,
    warning: visibleIngredients.filter((i) => i.rating === "warning").length,
    bad: visibleIngredients.filter((i) => i.rating === "bad").length,
    unknown: visibleIngredients.filter((i) => i.rating === "unknown" || i.rating === "neutral").length,
  };

  return (
    <div className="mx-4 mt-3 grid grid-cols-2 gap-2">
      <div className="rounded-2xl p-3 bg-[#E8F5E9] border border-[#C8E6C9]">
        <div className="font-sans text-[12px] text-[#2E7D32]">
          {t("result.greenZone")}
        </div>
        <div className="font-sans font-semibold text-[18px] text-[#1B5E20] mt-0.5">
          {stats.good}
        </div>
        <div className="font-sans text-[11px] text-[#2E7D32]">
          {t("result.safeStrong")}
        </div>
      </div>
      <div className="rounded-2xl p-3 bg-[#ECEFF1] border border-[#CFD8DC]">
        <div className="font-sans text-[12px] text-[#546E7A]">
          {t("result.grayZone")}
        </div>
        <div className="font-sans font-semibold text-[18px] text-[#37474F] mt-0.5">
          {stats.unknown}
        </div>
        <div className="font-sans text-[11px] text-[#546E7A]">
          {t("result.unclearComponents")}
        </div>
      </div>
      <div className="rounded-2xl p-3 bg-[#FFF3E0] border border-[#FFE0B2]">
        <div className="font-sans text-[12px] text-[#E65100]">
          {t("result.yellowZone")}
        </div>
        <div className="font-sans font-semibold text-[18px] text-[#BF360C] mt-0.5">
          {stats.warning}
        </div>
        <div className="font-sans text-[11px] text-[#E65100]">
          {t("result.controversial")}
        </div>
      </div>
      <div className="rounded-2xl p-3 bg-[#FFEBEE] border border-[#FFCDD2]">
        <div className="font-sans text-[12px] text-[#C62828]">
          {t("result.redZone")}
        </div>
        <div className="font-sans font-semibold text-[18px] text-[#B71C1C] mt-0.5">
          {stats.bad}
        </div>
        <div className="font-sans text-[11px] text-[#C62828]">
          {t("result.problemAreas")}
        </div>
      </div>
    </div>
  );
}
