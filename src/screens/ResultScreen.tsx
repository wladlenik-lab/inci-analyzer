import React, { useEffect, useState } from "react";
import { ChevronLeft, Share2, Info, Scale, Zap, Sparkles, Plus } from "lucide-react";
import { useAppStore } from "../store";
import { useTranslation } from "../i18n";
import { useNavigate, useParams } from "react-router-dom";
import { saveSharedAnalysis } from "../services";
import { hashProduct } from "../services/ratingService";
import type { CosmeticBagItem } from "../types";

import {
  OverallScoreCard,
  IngredientsList,
  ProductProfileCard,
  GoalBadge,
  ScoreBreakdownSection,
  // Analyzer Suite v2 components
  SkinTypeFitCard,
  ComedogenicCard,
  UVFilterCard,
  FungalAcneCard,
  EndocrineCard,
  ConcentrationCard,
  ProductFitCard,
  RoutineCard,
  SafetySummaryCard,
  PHConflictsCard,
  DewPointCard,
  ProteinMoistureCard,
  CurlCompatibilityCard,
  HairPorosityMatchCard,
  HiddenPitfallsCard,
  ProductRatingSection,
  AIConclusionCard,
  ExpertTipCard,
} from "../components/analysis";

export function ResultScreen() {
  const { currentAnalysis, saveAnalysis, loadAnalysis, profile, addToast, addToCosmeticBag } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const { id: routeId } = useParams();
  const [isLoading, setIsLoading] = useState(false);
  const [showFullInci, setShowFullInci] = useState(false);
  const [expertMode, setExpertMode] = useState(false);
  const [productHash, setProductHash] = useState<string>('');

  // Compute deterministic product hash for community ratings
  useEffect(() => {
    if (currentAnalysis) {
      hashProduct(currentAnalysis.rawComposition, currentAnalysis.productType)
        .then(setProductHash);
    }
  }, [currentAnalysis]);

  // Load analysis from IndexedDB when navigating via /result/:id
  useEffect(() => {
    if (routeId && (!currentAnalysis || currentAnalysis.id !== routeId)) {
      setIsLoading(true);
      loadAnalysis(routeId).finally(() => setIsLoading(false));
    }
  }, [routeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCompare = () => {
    if (currentAnalysis) {
      navigate('/history?mode=compare&source=' + currentAnalysis.id);
    }
  };

  const normalizeBagProductType = (value: string): CosmeticBagItem["productType"] => {
    switch (value) {
      // Direct matches — already valid ProductType values
      case "cleanser":
      case "toner":
      case "serum":
      case "cream":
      case "mask":
      case "spf":
      case "essence":
      case "ampoule":
      case "eye_cream":
      case "shampoo":
      case "conditioner":
      case "hair_mask":
      case "hair_oil":
      case "hair_serum":
      case "leave_in":
      case "scalp_care":
      case "hair_spf":
      case "styling":
      case "scalp_scrub":
      case "other":
        return value;
      // Aliases → nearest semantic ProductType
      case "eye-cream":
        return "eye_cream";
      case "face-wash":
        return "cleanser";
      case "moisturizer":
        return "cream";
      case "retinol":
      case "spot_treatment":
        return "serum";
      case "exfoliant":
        return "toner";
      case "face_oil":
        return "other";
      default:
        return "other";
    }
  };

  // Auto-save analysis so user never loses it when navigating back
  useEffect(() => {
    if (currentAnalysis) {
      saveAnalysis(currentAnalysis);
    }
  }, [currentAnalysis, saveAnalysis]);

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-background">
        <div className="animate-pulse text-primary">Загрузка…</div>
      </div>
    );
  }

  if (!currentAnalysis) return null;

  const hairProductTypes = [
    "shampoo", "conditioner", "hair_mask", "hair_oil", "hair_serum",
    "leave_in", "scalp_care", "hair_spf", "styling", "scalp_scrub",
  ];
  const isHairProduct = hairProductTypes.includes(currentAnalysis.productType);

  const handleAddToBag = (timeOfDay: "am" | "pm") => {
    const bagItem: CosmeticBagItem = {
      id:
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : Math.random().toString(36).substring(2, 11),
      name: t(`categories.${currentAnalysis.productType}.title`) as string,
      productType: normalizeBagProductType(currentAnalysis.productType),
      ingredients: currentAnalysis.ingredients,
      rawComposition: currentAnalysis.rawComposition,
      addedAt: new Date().toISOString(),
      timeOfDay,
    };

    addToCosmeticBag(bagItem);
    addToast(
      timeOfDay === "am"
        ? t("result.addedToAM")
        : t("result.addedToPM"),
      "success",
    );
  };

  const handleShare = async () => {
    // Build a lightweight preview payload so recipients without local history
    // can still see basic analysis info (score, title, date).
    const previewPayload = {
      id: currentAnalysis.id,
      title: t(`categories.${currentAnalysis.productType}.title`) as string,
      score: currentAnalysis.overallScore,
      date: currentAnalysis.date,
    };

    const previewParam = btoa(unescape(encodeURIComponent(JSON.stringify(previewPayload))));
    const sharedSaved = await saveSharedAnalysis(currentAnalysis.id, currentAnalysis);
    const shareUrl = sharedSaved
      ? `${window.location.origin}/analysis/${currentAnalysis.id}`
      : `${window.location.origin}/analysis/${currentAnalysis.id}?p=${previewParam}`;
    const shareText = `INCI Analyzer: ${previewPayload.title} — ${previewPayload.score}/10`;

    const setMetaContent = (selector: string, content: string) => {
      const tag = document.head.querySelector(selector);
      if (tag) {
        tag.setAttribute("content", content);
      }
    };

    setMetaContent('meta[property="og:title"]', `INCI Analyzer: ${previewPayload.title}`);
    setMetaContent('meta[property="og:description"]', t('result.shareOgDescription').replace('{{score}}', String(previewPayload.score)));
    setMetaContent('meta[property="og:url"]', shareUrl);
    setMetaContent('meta[name="twitter:title"]', `INCI Analyzer: ${previewPayload.title}`);
    setMetaContent('meta[name="twitter:description"]', t('result.shareOgDescription').replace('{{score}}', String(previewPayload.score)));

    if (navigator.share) {
      try {
        await navigator.share({
          title: "INCI Analyzer",
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled share or browser blocked, fallback below
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
      addToast(
        sharedSaved
          ? t("result.linkCopied")
          : t("result.linkCopiedPreview"),
        "success",
      );
    } catch {
      addToast(t("result.shareError"), "error");
    }
  };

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
        <div className="absolute right-3 flex items-center gap-2">
          <button
            onClick={handleCompare}
            className="w-9 h-9 rounded-lg bg-surface-secondary flex items-center justify-center text-text-secondary active:opacity-70"
            aria-label={t("result.compare")}
          >
            <Scale size={16} />
          </button>
          <button
            onClick={handleShare}
            className="w-9 h-9 rounded-lg bg-surface-secondary flex items-center justify-center text-text-secondary active:opacity-70"
            aria-label={t("result.shareAriaLabel")}
          >
            <Share2 size={16} />
          </button>
          <button
            onClick={() => saveAnalysis(currentAnalysis)}
            className="font-sans font-medium text-[14px] text-primary active:opacity-50"
          >
            {t("result.save")}
          </button>
        </div>
      </div>

      <OverallScoreCard />

      <ProductRatingSection productId={productHash} />

      <AIConclusionCard />

      <ExpertTipCard analysis={currentAnalysis} />

      <GoalBadge />

      <div className="px-4 pt-2">
        <div className="flex items-start gap-2 p-3 rounded-xl bg-primary/5 border border-primary/10">
          <Info size={14} className="text-primary shrink-0 mt-0.5" />
          <p className="text-[11px] text-text-secondary leading-relaxed">
            <span className="font-semibold text-text-primary">{t("result.scoreExplanation")}</span>{' '}
            {t("result.scoreExplanationText")}
          </p>
        </div>
      </div>

      <ScoreBreakdownSection />

      {/* Expert Mode Toggle */}
      <div className="px-4 pt-4">
        <button 
          onClick={() => setExpertMode(!expertMode)}
          className={`w-full py-3 px-4 rounded-2xl border flex items-center justify-between transition-all ${expertMode ? 'bg-primary/10 border-primary/20 text-primary' : 'bg-surface border-border-main text-text-secondary'}`}
        >
          <div className="flex items-center gap-2">
            <Zap size={18} className={expertMode ? 'text-primary' : 'text-text-tertiary'} />
            <span className="text-[13px] font-semibold">
              {expertMode ? t('result.expertModeOn') : t('result.expertModeOff')}
            </span>
          </div>
          <div className={`w-8 h-4 rounded-full relative transition-colors ${expertMode ? 'bg-primary' : 'bg-text-tertiary/30'}`}>
            <div className={`absolute top-0.5 w-3 h-3 bg-white rounded-full transition-all ${expertMode ? 'right-0.5' : 'left-0.5'}`} />
          </div>
        </button>
      </div>

      {/* Expert Only: Archetype Profile */}
      {expertMode && (
        <div className="px-4 pt-4">
          <div className="bg-surface rounded-2xl border border-border-main overflow-hidden">
            <div className="p-4 border-b border-border-light flex items-center gap-2 bg-primary/5">
              <Sparkles size={16} className="text-primary" />
              <span className="text-[13px] font-bold text-primary uppercase tracking-wider">Профиль архетипа</span>
            </div>
            <div className="p-4">
              <p className="text-[14px] font-bold text-text-primary mb-1">
                {(currentAnalysis as any).archetype?.name || 'Универсальное средство'}
              </p>
              <p className="text-[12px] text-text-secondary leading-relaxed">
                {(currentAnalysis as any).archetype?.description || 'Базовое средство для ежедневного ухода.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {currentAnalysis.productProfile && (
        <div className="px-4 pt-3">
          <ProductProfileCard profile={currentAnalysis.productProfile} />
        </div>
      )}

      {/* Analyzer Suite v2 — Rich Report Sections */}
      {/* Safety Summary — Overall safety rating from P1.9 report */}
      <SafetySummaryCard
        overallRating={currentAnalysis.structuredReport ? 
          (currentAnalysis.overallScore >= 8 ? 'excellent' : 
           currentAnalysis.overallScore >= 6 ? 'good' : 
           currentAnalysis.overallScore >= 4 ? 'moderate' : 'poor') : undefined}
        pregnancySafe={currentAnalysis.warnings.some(w => w.includes('беременности')) ? false : undefined}
        endocrine={currentAnalysis.endocrine}
        warnings={currentAnalysis.warnings}
      />

      {/* Product Type Fit — P1.8 */}
      <ProductFitCard productFit={currentAnalysis.productFit} />

      {!isHairProduct && (
        <>
          <SkinTypeFitCard skinTypeFit={currentAnalysis.skinTypeFit} />
          <UVFilterCard
            uvAnalysis={currentAnalysis.uvProtection}
            isSPF={
              currentAnalysis.productType === "spf" ||
              currentAnalysis.productTypeRu?.toLowerCase().includes("spf") ||
              currentAnalysis.productTypeRu?.toLowerCase().includes("солнц")
            }
          />
          <ComedogenicCard comedogenicAnalysis={currentAnalysis.comedogenicAnalysis} />
          <FungalAcneCard fungalAcne={currentAnalysis.fungalAcne} />
          <EndocrineCard endocrine={currentAnalysis.endocrine} />
          <ConcentrationCard concentrationAnalysis={currentAnalysis.concentrationAnalysis} />
          <PHConflictsCard />
          <RoutineCard routineAnalysis={currentAnalysis.routineAnalysis} />
        </>
      )}

      {/* Phase 5 + H3: Professional hair analysis */}
      <HairPorosityMatchCard
        porosityMatch={currentAnalysis.hairPorosityMatch}
        productType={currentAnalysis.productType}
      />
      <ProteinMoistureCard
        analysis={currentAnalysis.proteinMoistureAnalysis}
        productType={currentAnalysis.productType}
      />
      <CurlCompatibilityCard
        curlCompatibility={currentAnalysis.curlCompatibility}
        productType={currentAnalysis.productType}
      />
      <DewPointCard
        weatherContext={currentAnalysis.weatherContext}
        productType={currentAnalysis.productType}
      />

      <HiddenPitfallsCard />

      {/* Ingredients list — collapsible */}
      <div className="px-4 mt-4">
        <button
          onClick={() => setShowFullInci(!showFullInci)}
          className="w-full py-4 bg-surface rounded-2xl border border-border-main flex items-center justify-center gap-2 text-[14px] font-semibold text-text-primary"
        >
          {showFullInci ? t('result.hideIngredients') : t('result.showIngredients').replace('{{count}}', String(currentAnalysis.ingredients.length))}
        </button>
        
        {showFullInci && (
          <div className="mt-4 animate-in fade-in slide-in-from-top-2 duration-300">
            <IngredientsList />
          </div>
        )}
      </div>

      <div className="px-4 mt-6 mb-8 grid grid-cols-2 gap-3">
        <button
          onClick={() => handleAddToBag("am")}
          className="flex flex-col items-center justify-center p-4 bg-amber-50 rounded-2xl border border-amber-100 active:scale-95 transition-transform"
        >
          <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center mb-2 shadow-sm">
            <Plus size={20} className="text-amber-600" />
          </div>
          <span className="text-[12px] font-bold text-amber-900">{t('result.addToAM')}</span>
        </button>
        <button
          onClick={() => handleAddToBag("pm")}
          className="flex flex-col items-center justify-center p-4 bg-indigo-50 rounded-2xl border border-indigo-100 active:scale-95 transition-transform"
        >
          <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center mb-2 shadow-sm">
            <Plus size={20} className="text-indigo-600" />
          </div>
          <span className="text-[12px] font-bold text-indigo-900">{t('result.addToPM')}</span>
        </button>
      </div>
    </div>
  );
}