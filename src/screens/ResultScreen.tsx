import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, Share2, Scale, Zap, ChevronDown, Plus, Lightbulb } from "lucide-react";
import { useAppStore } from "../store";
import { useTranslation } from "../i18n";
import { useNavigate, useParams } from "react-router-dom";
import { saveSharedAnalysis } from "../services";
import { getProAnalysis } from "../services/proAnalysisService";
import type { CosmeticBagItem } from "../types";
import { useSubscriptionFeatures } from "../hooks";
import { ErrorBoundary } from "../components/ErrorBoundary";

import {
  IngredientsList,
  // Redesign v2 — consolidated components
  ResultHeroCard,
  ProductIdentityCard,
  ProductSummaryCard,
  SafetyCompatGrid,
  SmartMetricsPanel,
  QuickGlanceStrip,
  // Deep-dive Pro cards (expert mode)
  HairPorosityMatchCard,
  ProteinMoistureCard,
  CurlCompatibilityCard,
  DewPointCard,
  HiddenPitfallsCard,
  ScoreBreakdownSection,
  AIConclusionCard,
  ExpertTipCard,
  ProFeature,
  ProConcentrationAnalysis,
  ProFormulaQuality,
  ProSynergiesConflicts,
} from "../components/analysis";

export function ResultScreen() {
  const { currentAnalysis, saveAnalysis, loadAnalysis, profile, addToast, addToCosmeticBag } = useAppStore();
  const { t } = useTranslation(profile.language);
  const { hasActiveProSubscription } = useSubscriptionFeatures();
  const navigate = useNavigate();
  const { id: routeId } = useParams();
  const [isLoading, setIsLoading] = useState(false);
  const [showFullInci, setShowFullInci] = useState(false);
  const [expertMode, setExpertMode] = useState(false);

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

  const proSummary = useMemo(() => {
    if (!currentAnalysis || !hasActiveProSubscription) return null;

    try {
      const proAnalysis = getProAnalysis(currentAnalysis);
      if (!proAnalysis || !proAnalysis.weakSignals || !proAnalysis.formulaQuality) {
        return null;
      }
      const weakSignals = proAnalysis.weakSignals.slice(0, 2);
      return {
        coverage: proAnalysis.activeCoverage,
        weakSignals,
        formulaQualityTop: [...proAnalysis.formulaQuality].sort((left, right) => right.score - left.score)[0],
        suitability: proAnalysis.suitability,
      };
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error("Failed to compute proSummary:", error);
      }
      return null;
    }
  }, [currentAnalysis, hasActiveProSubscription]);

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-background">
        <div className="animate-pulse text-primary">Загрузка…</div>
      </div>
    );
  }

  if (!currentAnalysis) return null;

  const isSPF =
    currentAnalysis.productType === "spf" ||
    currentAnalysis.productTypeRu?.toLowerCase().includes("spf") ||
    currentAnalysis.productTypeRu?.toLowerCase().includes("солнц");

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

  // Contextual tip of the day: by product type first, then profile analysis focus.
  const FOCUS_TO_GOAL: Record<string, string> = {
    "anti-age": "antiaging",
    "acne-prone": "acne",
    "sensitive-skin": "soothing",
    balanced: "hydration",
  };
  let contextTip: string | null = null;
  const byTypeKey = `tipsContext.byProductType.${currentAnalysis.productType ?? "other"}`;
  const byType = t(byTypeKey);
  if (typeof byType === "string" && byType !== byTypeKey) {
    contextTip = byType;
  } else {
    const goal = profile.analysisFocus ? FOCUS_TO_GOAL[profile.analysisFocus] : undefined;
    if (goal) {
      const pool = t(`tipsContext.byGoal.${goal}`);
      if (Array.isArray(pool) && pool.length > 0) {
        const dayOfYear = Math.floor(
          (Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 1000 / 60 / 60 / 24,
        );
        contextTip = pool[dayOfYear % pool.length];
      }
    }
    if (!contextTip) {
      const otherKey = "tipsContext.byProductType.other";
      const otherTip = t(otherKey);
      if (typeof otherTip === "string" && otherTip !== otherKey) contextTip = otherTip;
    }
  }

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
          {/* Neutral h1: the category title already lives in the hero/summary
              cards — duplicating it here breaks single-source-of-truth. */}
          <h1 className="font-sans font-semibold text-[16px] text-text-primary">
            {t("result.analysis")}
          </h1>
          <p className="font-sans text-[13px] text-text-secondary">
            {(() => {
              const d = new Date(currentAnalysis.date);
              return isNaN(d.getTime())
                ? currentAnalysis.date
                : d.toLocaleDateString(profile.language === 'ru' ? 'ru-RU' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' });
            })()}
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

      {/* ===== Section 0: Quick Glance Strip ===== */}
      <QuickGlanceStrip />

      {/* ===== Section 1: Hero ===== */}
      <ResultHeroCard />

      {/* ===== Section 2: Key Summary (Consolidated) ===== */}
      <ProductSummaryCard />

      {/* ===== Section 3: Verdict — visible by default, no Pro gate ===== */}
      <AIConclusionCard />

      {/* ===== Section 4: Product identity (what it does) ===== */}
      {currentAnalysis.productProfile && (
        <ProductIdentityCard profile={currentAnalysis.productProfile} />
      )}

      {/* ===== Section 5: Safety & compatibility — single source of truth ===== */}
      <SafetyCompatGrid
        warnings={currentAnalysis.warnings}
        endocrine={currentAnalysis.endocrine}
        skinTypeFit={currentAnalysis.skinTypeFit}
        uvProtection={currentAnalysis.uvProtection}
        productFit={currentAnalysis.productFit}
        isSPF={isSPF}
      />

      {/* ===== Section 6: Expert Tip (Contextual) ===== */}
      {!expertMode && <ExpertTipCard analysis={currentAnalysis} />}

      {/* ===== Section 4: Compact PRO teaser ===== */}
      {proSummary?.coverage && !expertMode && (
        <div className="mx-4 mt-3 rounded-2xl border border-primary/15 bg-linear-to-br from-primary/5 to-white p-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary shrink-0">
                {t("result.coverageChip", { score: proSummary.coverage.coverageScore })}
              </span>
              {proSummary.formulaQualityTop && (
                <span className="text-[11px] text-text-secondary truncate">
                  {proSummary.formulaQualityTop.comment}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===== Section 5: Expert Details Toggle ===== */}
      <div className="px-4 pt-4">
        <button
          onClick={() => {
            if (hasActiveProSubscription) {
              setExpertMode(!expertMode);
            } else {
              // Show subscription prompt
              addToast(t('result.proRequired') || 'Эта функция доступна в подписке Pro', 'info');
              // Navigate to profile to show subscription plans
              navigate('/profile');
            }
          }}
          className={`w-full py-3 px-4 rounded-2xl border flex items-center justify-between transition-all ${expertMode ? 'bg-primary/10 border-primary/20 text-primary shadow-sm' : 'bg-surface border-border-main text-text-secondary'}`}
        >
          <div className="flex items-center gap-2">
            <Zap size={18} className={expertMode ? 'text-primary' : 'text-text-tertiary'} />
            <span className="text-[13px] font-semibold">
              {expertMode ? (t('result.expertModeOn') || 'Свернуть подробности') : (t('result.expertModeButton') || 'Экспертный разбор (Pro)')}
            </span>
            {!hasActiveProSubscription && (
              <span className="bg-primary/10 text-primary text-[10px] px-2 py-0.5 rounded-full ml-2">Pro</span>
            )}
          </div>
          <ChevronDown
            size={18}
            className={`transition-transform duration-300 ${expertMode ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {/* Expert mode content with REALLY UNIQUE Pro features */}
      <ErrorBoundary>
        <ProFeature featureType="analysis">
          {expertMode && hasActiveProSubscription && (
            <div className="animate-in fade-in slide-in-from-top-2 duration-300 space-y-0">
              {/* Deep dive metrics moved here to reduce noise from the main screen */}
              <SmartMetricsPanel />

              {/* Unique Pro: Concentration Analysis */}
              <ProConcentrationAnalysis />

              {/* Unique Pro: Formula Quality */}
              <ProFormulaQuality />

              {/* Unique Pro: Synergies & Conflicts */}
              <ProSynergiesConflicts />

              {/* Additional deep dives for Pro */}
              <div className="px-4 pt-4">
                <ScoreBreakdownSection />
              </div>

              {/* Hair analysis cards */}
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
            </div>
          )}
        </ProFeature>
      </ErrorBoundary>

      {/* ===== Section 7: Ingredients + Actions ===== */}
      <div className="px-4 mt-4">
        <button
          onClick={() => setShowFullInci(!showFullInci)}
          className="w-full py-4 bg-surface rounded-2xl border border-border-main flex items-center justify-center gap-2 text-[14px] font-semibold text-text-primary"
        >
          {showFullInci ? t('result.hideIngredients') : t('result.showIngredients').replace('{{count}}', String(currentAnalysis.ingredients.length))}
        </button>

        {showFullInci && (
          <div className="mt-4 animate-in fade-in slide-in-from-top-2 duration-300">
            <IngredientsList defaultExpanded />
          </div>
        )}
      </div>

      {/* ===== Contextual Tip of the Day ===== */}
      {contextTip && (
        <div className="px-4 mt-4">
          <div className="rounded-2xl border border-[#E8E8E4] bg-white p-4 flex items-start gap-3 shadow-sm">
            <Lightbulb size={18} className="text-[#2A9D8F] mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1px] uppercase">
                {t("tipsContext.resultTitle")}
              </p>
              <p className="font-sans text-[13px] text-text-primary leading-relaxed mt-1">
                {contextTip}
              </p>
            </div>
          </div>
        </div>
      )}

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
