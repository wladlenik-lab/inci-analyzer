import React from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { useTranslation } from "../../i18n";
import { useAppStore } from "../../store/appStore";

export function SynergiesConflictsSection() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis) return null;

  const hasSynergies = currentAnalysis.synergies?.length > 0;
  const hasConflicts = profile.showConflicts && currentAnalysis.conflicts?.length > 0;

  if (!hasSynergies && !hasConflicts) return null;

  return (
    <div className="mx-4 mt-3 space-y-3">
      {hasSynergies && (
        <div className="bg-surface border border-[#C8E6C9] rounded-2xl p-4">
          <h3 className="font-sans font-semibold text-[15px] text-[#2E7D32] mb-2 flex items-center">
            <CheckCircle2 size={16} className="mr-1.5" />{" "}
            {t("result.synergy")}
          </h3>
          {currentAnalysis.synergies.map((syn, i) => (
            <div
              key={i}
              className="font-sans text-[13px] text-text-primary mb-1.5 border-l-2 border-[#2E7D32] pl-2"
            >
              {syn}
            </div>
          ))}
        </div>
      )}

      {hasConflicts && (
        <div className="bg-surface border border-[#FFCDD2] rounded-2xl p-4">
          <h3 className="font-sans font-semibold text-[15px] text-[#C62828] mb-2 flex items-center">
            <XCircle size={16} className="mr-1.5" /> {t("result.conflict")}
          </h3>
          {currentAnalysis.conflicts.map((con, i) => (
            <div
              key={i}
              className="font-sans text-[13px] text-text-primary mb-1.5 border-l-2 border-[#C62828] pl-2"
            >
              {con}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
