import React from "react";
import { ChevronLeft } from "lucide-react";
import { useAppStore } from "../store";
import { useTranslation } from "../i18n";
import { useNavigate } from "react-router-dom";

import {
  OverallScoreCard,
  AIConclusionCard,
  IngredientsList,
  SafetyStatsGrid,
  HiddenPitfallsCard,
  ProductProfileCard,
  ScoreBreakdownSection,
  SynergiesConflictsSection,
  ComedogenicSection,
} from "../components/analysis";

export function ResultScreen() {
  const { currentAnalysis, saveAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();

  if (!currentAnalysis) return null;

  return (
    <div className="flex-1 flex flex-col bg-background relative overflow-y-auto pb-24 min-h-0">
      {/* Sticky Header */}
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-sm pt-4 px-2 flex items-center h-14 border-b border-border-main/50 shrink-0">
        <button
          onClick={() => navigate("/")}
          className="w-11 h-11 flex items-center justify-center active:opacity-50 absolute left-2"
        >
          <ChevronLeft size={24} className="text-text-primary" />
        </button>
        <div className="flex-1 text-center">
          <h1 className="font-sans font-semibold text-[16px] text-text-primary">
            {t(`categories.${currentAnalysis.productType}.title`)}
          </h1>
          <p className="font-sans text-[13px] text-text-secondary">
            {t("result.analysis")}
          </p>
        </div>
        <button
          onClick={() => saveAnalysis(currentAnalysis)}
          className="absolute right-4 font-sans font-medium text-[14px] text-primary active:opacity-50"
        >
          {t("result.save")}
        </button>
      </div>

      <OverallScoreCard />

      {currentAnalysis.productProfile && (
        <div className="px-4 pt-3">
          <ProductProfileCard profile={currentAnalysis.productProfile} />
        </div>
      )}

      <AIConclusionCard />

      <SafetyStatsGrid />

      <HiddenPitfallsCard />

      <ScoreBreakdownSection />

      <IngredientsList />

      <SynergiesConflictsSection />

      <ComedogenicSection />
    </div>
  );
}