import React from "react";
import { CheckCircle, AlertTriangle, XCircle, ChevronRight } from "lucide-react";
import { useAppStore } from "../../store";
import { useTranslation } from "../../i18n";

// A simplified, more readable version of the AIConclusionCard
export const ResultVerdict = () => {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis) return null;

  const { overallScore, skinTypeFit, warnings, structuredReport } = currentAnalysis;
  const aiSummary = structuredReport?.conclusion;

  const getVerdict = () => {
    if (overallScore > 7) {
      return {
        Icon: CheckCircle,
        title: t("verdict.safe.title"),
        description: t("verdict.safe.description"),
        color: "text-success-primary",
        bg: "bg-success-bg",
      };
    } else if (overallScore > 4) {
      return {
        Icon: AlertTriangle,
        title: t("verdict.caution.title"),
        description: t("verdict.caution.description"),
        color: "text-warning-primary",
        bg: "bg-warning-bg",
      };
    } else {
      return {
        Icon: XCircle,
        title: t("verdict.unsafe.title"),
        description: t("verdict.unsafe.description"),
        color: "text-danger-primary",
        bg: "bg-danger-bg",
      };
    }
  };

  const { Icon, title, description, color, bg } = getVerdict();

  return (
    <div className={`p-4 rounded-2xl ${bg} mx-4 mt-4`}>
      <div className="flex items-center">
        <Icon size={24} className={color} />
        <h3 className={`ml-3 font-bold text-lg ${color}`}>{title}</h3>
      </div>
      <p className="mt-2 text-text-secondary">{description}</p>
      {aiSummary && (
        <div className="mt-3 bg-background/50 p-3 rounded-lg">
          <p className="text-sm text-text-primary font-medium">
            {aiSummary}
          </p>
        </div>
      )}
      <button className="mt-3 flex items-center text-primary font-semibold text-sm">
        {t("verdict.learnMore")}
        <ChevronRight size={16} className="ml-1" />
      </button>
    </div>
  );
};