import React from "react";
import { AlertTriangle } from "lucide-react";
import { useTranslation } from "../../i18n";
import { useAppStore } from "../../store/appStore";

export function ComedogenicSection() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis?.comedogenic || currentAnalysis.comedogenic.length === 0) {
    return null;
  }

  return (
    <div className="mx-4 mt-3 bg-surface border border-[#FFCDD2] rounded-2xl p-4">
      <h3 className="font-sans font-semibold text-[15px] text-[#C62828] mb-2 flex items-center">
        <AlertTriangle size={16} className="mr-1.5" />{" "}
        {t("result.comedogenic")}
      </h3>
      {currentAnalysis.comedogenic.map((c, i) => (
        <div key={i} className="mb-2 last:mb-0">
          <div className="font-sans font-medium text-[14px] text-text-primary">
            {c.name}
          </div>
          <div className="font-sans text-[12px] text-text-secondary">
            {c.description}
          </div>
        </div>
      ))}
    </div>
  );
}
