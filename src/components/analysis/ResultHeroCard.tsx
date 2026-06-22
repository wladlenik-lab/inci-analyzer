import React from "react";
import { clsx } from "clsx";
import { Camera, Droplets, Shield, Leaf, Heart, Sparkles, Layers, Sun, Zap, Target, Eye, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { useTranslation } from "../../i18n";
import { useAppStore } from "../../store";
import { getDominantAction } from "../../services/productActions";
import type { ProductActionAxis } from "../../types";

const AXIS_ICON: Record<ProductActionAxis, LucideIcon> = {
  hydration: Droplets,
  barrier: Shield,
  antioxidant: Leaf,
  soothing: Heart,
  brightening: Sparkles,
  exfoliation: Layers,
  anti_aging: Zap,
  sebum_control: Target,
  sun_protection: Sun,
  anti_acne: Target,
};

const AXIS_COLOR: Record<ProductActionAxis, string> = {
  hydration: "bg-sky-100 text-sky-700 border-sky-200",
  barrier: "bg-emerald-100 text-emerald-700 border-emerald-200",
  antioxidant: "bg-lime-100 text-lime-700 border-lime-200",
  soothing: "bg-teal-100 text-teal-700 border-teal-200",
  brightening: "bg-amber-100 text-amber-700 border-amber-200",
  exfoliation: "bg-orange-100 text-orange-700 border-orange-200",
  anti_aging: "bg-violet-100 text-violet-700 border-violet-200",
  sebum_control: "bg-rose-100 text-rose-700 border-rose-200",
  sun_protection: "bg-yellow-100 text-yellow-700 border-yellow-200",
  anti_acne: "bg-rose-100 text-rose-700 border-rose-200",
};

/** Map scale id to a relevant icon for inline metrics. */
const SCALE_ICON: Record<string, LucideIcon> = {
  safety: Shield,
  efficacy: Zap,
  quality: Droplets,
  transparency: Eye,
};

function getMetricColor(score: number, max: number) {
  const ratio = score / max;
  if (ratio >= 0.7) return { bar: "bg-emerald-500", text: "text-emerald-600" };
  if (ratio >= 0.4) return { bar: "bg-amber-500", text: "text-amber-600" };
  return { bar: "bg-rose-500", text: "text-rose-600" };
}

export function ResultHeroCard() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis) return null;

  const resolveKey = (key: string): string => {
    if (!key) return key;
    const result = t(key);
    return typeof result === "string" && result !== key ? result : key;
  };

  const getScoreColor = (score: number) => {
    if (score >= 8) return "text-[#2E7D32]";
    if (score >= 6) return "text-[#E65100]";
    return "text-[#C62828]";
  };

  const getScoreGradient = (score: number) => {
    if (score >= 8) return "from-[#E8F5E9] to-[#C8E6C9]";
    if (score >= 6) return "from-[#FFF3E0] to-[#FFE0B2]";
    if (score >= 4) return "from-[#FFF8E1] to-[#FFE082]";
    return "from-[#FFEBEE] to-[#FFCDD2]";
  };

  const getVerdictColor = (score: number) => {
    if (score >= 8) return "text-[#2E7D32]";
    if (score >= 6) return "text-[#E65100]";
    return "text-[#C62828]";
  };

  // Dominant action for goal badge
  const dominant = currentAnalysis.productProfile
    ? getDominantAction(currentAnalysis.productProfile.actions)
    : null;

  const GoalIcon = dominant ? (AXIS_ICON[dominant.axis] || Sparkles) : Sparkles;
  const goalColor = dominant ? (AXIS_COLOR[dominant.axis] || "bg-gray-100 text-gray-700 border-gray-200") : "bg-gray-100 text-gray-700 border-gray-200";

  // Archetype + one-liner from productProfile
  const archetypeLabel = currentAnalysis.productProfile?.archetypeLabelRu || null;
  const oneLiner = currentAnalysis.productProfile
    ? resolveKey(currentAnalysis.productProfile.oneLiner)
    : null;

  return (
    <div
      className={clsx(
        "mx-4 mt-4 rounded-[20px] bg-linear-to-b relative overflow-hidden",
        getScoreGradient(currentAnalysis.overallScore)
      )}
    >
      {/* Photo badge */}
      {currentAnalysis.isFromPhoto && (
        <div className="absolute top-3 right-4 flex items-center space-x-1 opacity-60 z-10">
          <Camera size={10} className="text-text-secondary" />
          <span className="font-sans text-[10px] text-text-secondary">
            {t("result.fromPhoto")}
          </span>
        </div>
      )}

      <div className="p-5">
        {/* Top row: goal badge + score label */}
        <div className="flex items-center justify-between mb-2">
          {dominant ? (
            <div
              className={clsx(
                "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[12px] font-semibold shadow-sm",
                goalColor
              )}
            >
              <GoalIcon size={13} />
              <span>{dominant.labelRu}</span>
            </div>
          ) : (
            <div className="w-1" />
          )}
          <h2 className="font-sans font-semibold text-[11px] text-text-secondary tracking-[1.2px] uppercase">
            {t("result.overallScore")}
          </h2>
        </div>

        {/* Score */}
        <div className="flex items-end justify-center mt-1">
          <span
            className={clsx(
              "font-serif font-bold text-[60px] leading-none",
              getScoreColor(currentAnalysis.overallScore)
            )}
          >
            {currentAnalysis.overallScore}
          </span>
          <span className="font-sans text-[20px] text-text-tertiary mb-2 ml-1">
            /10
          </span>
        </div>

        {/* Progress bar */}
        <div className="w-full h-2.5 bg-black/10 rounded-full mt-3 overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${(currentAnalysis.overallScore / 10) * 100}%` }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className={clsx(
              "h-full rounded-full",
              currentAnalysis.overallScore >= 8
                ? "bg-[#2E7D32]"
                : currentAnalysis.overallScore >= 6
                ? "bg-[#E65100]"
                : "bg-[#C62828]"
            )}
          />
        </div>

        {/* Verdict */}
        <div
          className={clsx(
            "font-sans font-bold text-[16px] uppercase tracking-[0.5px] text-center mt-3",
            getVerdictColor(currentAnalysis.overallScore)
          )}
        >
          {resolveKey(currentAnalysis.algorithmVerdict)}
        </div>

        {/* Smart explanation */}
        {currentAnalysis.scoreExplanation && (
          <p className="text-[13px] text-text-secondary text-center mt-2 leading-snug">
            {currentAnalysis.scoreExplanation}
          </p>
        )}

        {/* Archetype + one-liner */}
        {archetypeLabel && (
          <div className="mt-4 pt-3 border-t border-black/10 text-center">
            <h3 className="font-serif text-[18px] font-semibold text-text-primary leading-tight">
              {archetypeLabel}
            </h3>
            {oneLiner && (
              <p className="text-[13px] text-text-secondary mt-1 leading-snug">
                {oneLiner}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
