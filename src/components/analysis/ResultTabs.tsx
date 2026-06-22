import React, { useState } from "react";
import { useAppStore } from "../../store";
import { useTranslation } from "../../i18n";
import { IngredientsList } from "./IngredientsList";
import { SafetyCompatGrid } from "./SafetyCompatGrid";
import { SkinTypeFitCard, ComedogenicCard, UVFilterCard, FungalAcneCard } from ".";

export const ResultTabs = () => {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [activeTab, setActiveTab] = useState("overview");

  if (!currentAnalysis) return null;

  const renderTabContent = () => {
    switch (activeTab) {
      case "overview":
        return <IngredientsList defaultExpanded />;
      case "safety":
        return (
          <SafetyCompatGrid
            warnings={currentAnalysis.warnings}
            endocrine={currentAnalysis.endocrine}
            skinTypeFit={currentAnalysis.skinTypeFit}
            uvProtection={currentAnalysis.uvProtection}
            productFit={currentAnalysis.productFit}
            isSPF={currentAnalysis.productType === "spf"}
          />
        );
      case "suitability":
        return (
          <>
            <SkinTypeFitCard skinTypeFit={currentAnalysis.skinTypeFit} />
            <ComedogenicCard comedogenicAnalysis={currentAnalysis.comedogenicAnalysis} />
            <FungalAcneCard fungalAcne={currentAnalysis.fungalAcne} />
            <UVFilterCard uvAnalysis={currentAnalysis.uvProtection} isSPF={currentAnalysis.productType === "spf"} />
          </>
        );
      default:
        return null;
    }
  };

  return (
    <div className="mt-4">
      <div className="flex justify-around bg-surface rounded-t-lg">
        <button onClick={() => setActiveTab("overview")} className={`px-4 py-3 font-semibold ${activeTab === "overview" ? "text-primary border-b-2 border-primary" : "text-text-secondary"}`}>
          {t("tabs.overview")}
        </button>
        <button onClick={() => setActiveTab("safety")} className={`px-4 py-3 font-semibold ${activeTab === "safety" ? "text-primary border-b-2 border-primary" : "text-text-secondary"}`}>
          {t("tabs.safety")}
        </button>
        <button onClick={() => setActiveTab("suitability")} className={`px-4 py-3 font-semibold ${activeTab === "suitability" ? "text-primary border-b-2 border-primary" : "text-text-secondary"}`}>
          {t("tabs.suitability")}
        </button>
      </div>
      <div className="p-4 bg-background">
        {renderTabContent()}
      </div>
    </div>
  );
};