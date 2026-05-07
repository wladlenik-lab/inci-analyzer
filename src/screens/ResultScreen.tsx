import React, { useState } from "react";
import {
  ChevronLeft,
  Save,
  Share,
  ChevronDown,
  ChevronUp,
  Info,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Camera,
  Sparkles,
} from "lucide-react";
import { useAppStore } from "../store/appStore";
import { clsx } from "clsx";
import { motion, AnimatePresence } from "motion/react";
import { useTranslation } from "../i18n";
import { useNavigate } from "react-router-dom";

export function ResultScreen() {
  const { currentAnalysis, saveAnalysis, profile, addToast } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();

  const [showIngredients, setShowIngredients] = useState(false);
  const [filter, setFilter] = useState<
    "all" | "good" | "warning" | "bad" | "unknown"
  >("all");

  // Using the new directly provided backend analysis, it always comes with AI conclusion
  const aiText = currentAnalysis?.aiConclusion || null;
  const isFallback = !aiText; // Or some proper indicator from backend
  const isAiLoading = false;

  if (!currentAnalysis) return null;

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

  const visibleIngredients = profile.showUnknownIngredients
    ? currentAnalysis.ingredients
    : currentAnalysis.ingredients.filter((ing) => ing.rating !== "unknown");
  const filteredIngredients = visibleIngredients.filter(
    (ing) => filter === "all" || ing.rating === filter,
  );

  const stats = {
    good: visibleIngredients.filter((i) => i.rating === "good").length,
    warning: visibleIngredients.filter((i) => i.rating === "warning").length,
    bad: visibleIngredients.filter((i) => i.rating === "bad").length,
    unknown: visibleIngredients.filter((i) => i.rating === "unknown").length,
  };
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

  const scoreImpactStyles: Record<string, string> = {
    positive: "bg-status-good-light border-status-good",
    mixed: "bg-status-warning-light border-status-warning",
    negative: "bg-status-danger-light border-status-danger",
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
        <button
          onClick={() => saveAnalysis(currentAnalysis)}
          className="absolute right-4 font-sans font-medium text-[14px] text-primary active:opacity-50"
        >
          {t("result.save")}
        </button>
      </div>

      {/* Block 1: Score */}
      <div
        className={clsx(
          "mx-4 mt-4 rounded-[20px] p-5 bg-gradient-to-b relative",
          getScoreGradient(currentAnalysis.overallScore),
        )}
      >
        {currentAnalysis.isFromPhoto && (
          <div className="absolute top-3 right-4 flex items-center space-x-1 opacity-60">
            <Camera size={10} className="text-text-secondary" />
            <span className="font-sans text-[10px] text-text-secondary">
              {t("result.fromPhoto")}
            </span>
          </div>
        )}
        <h2 className="font-sans font-semibold text-[11px] text-[#666666] tracking-[1.2px] uppercase">
          {t("result.overallScore")}
        </h2>
        <div className="flex items-end justify-center mt-2">
          <span
            className={clsx(
              "font-serif font-bold text-[56px] leading-none",
              getScoreColor(currentAnalysis.overallScore),
            )}
          >
            {currentAnalysis.overallScore}
          </span>
          <span className="font-sans text-[20px] text-[#999999] mb-2 ml-1">
            /10
          </span>
        </div>
        <div className="w-full h-2 bg-black/10 rounded-full mt-4 overflow-hidden">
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
                  : "bg-[#C62828]",
            )}
          />
        </div>
        <div
          className={clsx(
            "font-sans font-bold text-[14px] uppercase tracking-[0.5px] text-center mt-3",
            getScoreColor(currentAnalysis.overallScore),
          )}
        >
          {currentAnalysis.algorithmVerdict}
        </div>
      </div>

      {/* Block 2: AI Conclusion */}
      <div className="mx-4 mt-3 bg-surface border border-border-main rounded-2xl p-4 shadow-sm">
        <div className="flex justify-between items-center mb-3">
          <h3 className="font-sans font-semibold text-[14px] text-text-primary">
            {t("result.expertAnalysis")}
          </h3>
          <span
            className={clsx(
              "font-sans font-semibold text-[10px] px-2 py-0.5 rounded-md",
              isFallback
                ? "bg-border-main text-text-secondary"
                : "bg-primary text-white",
            )}
          >
            {isFallback ? t("result.basicAnalysis") : "AI"}
          </span>
        </div>
        {isAiLoading ? (
          <div className="space-y-2 animate-pulse">
            <div className="h-3.5 bg-gray-200 rounded-full w-full"></div>
            <div className="h-3.5 bg-gray-200 rounded-full w-11/12"></div>
            <div className="h-3.5 bg-gray-200 rounded-full w-4/5"></div>
          </div>
        ) : (
          <div className="font-sans text-[14px] text-[#333333] leading-[22px] whitespace-pre-line">
            {aiText}
          </div>
        )}
      </div>

      {/* Block 3: Scales */}
      <div className="mx-4 mt-3 bg-surface border border-border-main rounded-2xl overflow-hidden">
        <div className="p-4 flex justify-between items-center border-b border-border-light">
          <h3 className="font-sans font-semibold text-[15px] text-text-primary">
            {t("result.metrics")}
          </h3>
        </div>
        <div>
          {currentAnalysis.scales.map((scale) => (
            <div
              key={scale.id}
              className="px-4 py-3 border-b border-border-light last:border-0"
            >
              <div className="flex justify-between items-center">
                <span className="font-sans font-medium text-[14px] text-text-primary flex items-center">
                  {scale.name}
                  {scale.inverted && (
                    <Info size={14} className="ml-1 text-text-tertiary" />
                  )}
                </span>
                <span
                  className={clsx(
                    "font-sans font-semibold text-[14px]",
                    (!scale.inverted && scale.score >= 7) ||
                      (scale.inverted && scale.score <= 3)
                      ? "text-status-good"
                      : (!scale.inverted && scale.score >= 4) ||
                          (scale.inverted && scale.score <= 6)
                        ? "text-status-warning"
                        : "text-status-danger",
                  )}
                >
                  {scale.score}/{scale.maxScore}
                </span>
              </div>
              <div className="w-full h-1.5 bg-[#F0F0F0] rounded-full mt-1.5 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{
                    width: `${(scale.score / scale.maxScore) * 100}%`,
                  }}
                  className={clsx(
                    "h-full rounded-full",
                    (!scale.inverted && scale.score >= 7) ||
                      (scale.inverted && scale.score <= 3)
                      ? "bg-status-good"
                      : (!scale.inverted && scale.score >= 4) ||
                          (scale.inverted && scale.score <= 6)
                        ? "bg-status-warning"
                        : "bg-status-danger",
                  )}
                />
              </div>
              <p className="font-sans text-[12px] text-[#888888] italic mt-1">
                {scale.description}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Block 3.5: Quick Safety Snapshot */}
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

      {/* Block 3.6: Hidden Pitfalls */}
      {(redFlags.length > 0 ||
        unknownInTop.length > 0 ||
        marketingDoseIngredients.length > 0) && (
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
      )}

      {currentAnalysis.scoreBreakdown &&
        currentAnalysis.scoreBreakdown.length > 0 && (
          <div className="mx-4 mt-3 bg-surface border border-border-main rounded-2xl p-4">
            <h3 className="font-sans font-semibold text-[15px] text-text-primary mb-3">
              {t("result.whyScore")}
            </h3>
            <div className="space-y-2.5">
              {currentAnalysis.scoreBreakdown.map((item) => (
                <div
                  key={item.id}
                  className={clsx(
                    "rounded-xl border-l-[3px] p-3",
                    scoreImpactStyles[item.impact] || scoreImpactStyles.mixed,
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-sans font-semibold text-[14px] text-text-primary">
                      {item.title}
                    </span>
                    <span className="font-sans text-[12px] text-text-secondary">
                      {item.score}/10
                    </span>
                  </div>
                  <p className="font-sans text-[13px] text-text-secondary mt-1">
                    {item.summary}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

      {/* Block 4: Ingredients */}
      <div className="mx-4 mt-3">
        <button
          onClick={() => setShowIngredients(!showIngredients)}
          className="w-full bg-surface border border-border-main rounded-2xl p-4 flex justify-between items-center active:scale-[0.98] transition-transform"
        >
          <span className="font-sans font-medium text-[15px] text-text-primary">
            {showIngredients
              ? t("result.hideIngredients")
              : t("result.showIngredients").replace(
                  "{count}",
                  visibleIngredients.length.toString(),
                )}
          </span>
        </button>

        <AnimatePresence>
          {showIngredients && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-3"
            >
              <div className="flex flex-wrap gap-2 mb-3">
                <div className="bg-status-good-light text-[#2E7D32] px-2 py-1 rounded-md font-sans text-[12px] flex items-center">
                  <CheckCircle2 size={12} className="mr-1" /> {stats.good}{" "}
                  {t("result.good")}
                </div>
                <div className="bg-status-warning-light text-[#E65100] px-2 py-1 rounded-md font-sans text-[12px] flex items-center">
                  <AlertTriangle size={12} className="mr-1" /> {stats.warning}{" "}
                  {t("result.warning")}
                </div>
                <div className="bg-status-danger-light text-[#C62828] px-2 py-1 rounded-md font-sans text-[12px] flex items-center">
                  <XCircle size={12} className="mr-1" /> {stats.bad}{" "}
                  {t("result.bad")}
                </div>
              </div>

              <div className="flex overflow-x-auto no-scrollbar space-x-2 mb-3 pb-1">
                {["all", "good", "warning", "bad", "unknown"].map((f) => (
                  <button
                    key={f}
                    onClick={() => setFilter(f as any)}
                    className={clsx(
                      "h-8 px-3.5 rounded-full font-sans text-[13px] whitespace-nowrap transition-colors",
                      filter === f
                        ? "bg-primary text-white"
                        : "bg-surface-secondary text-text-secondary",
                    )}
                  >
                    {f === "all"
                      ? t("result.filterAll")
                      : f === "good"
                        ? t("result.filterGood")
                        : f === "warning"
                          ? t("result.filterWarning")
                          : f === "bad"
                            ? t("result.filterBad")
                            : t("result.filterUnknown")}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                {filteredIngredients.map((ing, idx) => (
                  <div
                    key={idx}
                    className={clsx(
                      "rounded-xl p-3 border-l-[3px] flex flex-col",
                      ing.rating === "good"
                        ? "bg-status-good-light border-status-good"
                        : ing.rating === "warning"
                          ? "bg-status-warning-light border-status-warning"
                          : ing.rating === "bad"
                            ? "bg-status-danger-light border-status-danger"
                            : "bg-status-unknown-light border-status-unknown",
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center flex-1">
                        <div
                          className={clsx(
                            "w-2 h-2 rounded-full mr-2",
                            ing.rating === "good"
                              ? "bg-status-good"
                              : ing.rating === "warning"
                                ? "bg-status-warning"
                                : ing.rating === "bad"
                                  ? "bg-status-danger"
                                  : "bg-status-unknown",
                          )}
                        />
                        <span className="font-sans font-semibold text-[14px] text-text-primary truncate">
                          {ing.name}
                        </span>
                      </div>
                      <span className="font-sans text-[12px] text-[#999999] ml-2">
                        #{ing.position}
                      </span>
                    </div>
                    {profile.language === "ru"
                      ? ing.russianName && (
                          <div className="font-sans text-[12px] text-text-secondary mt-0.5 ml-4">
                            {ing.russianName}
                          </div>
                        )
                      : ing.englishName && (
                          <div className="font-sans text-[12px] text-text-secondary mt-0.5 ml-4">
                            {ing.englishName}
                          </div>
                        )}
                    <div className="flex flex-wrap gap-1.5 mt-2 ml-4">
                      {ing.functions.map((f) => (
                        <span
                          key={f}
                          className="bg-primary/10 text-primary font-sans text-[11px] px-2 py-0.5 rounded-md"
                        >
                          {f}
                        </span>
                      ))}
                      <span className="bg-surface text-text-secondary font-sans text-[11px] px-2 py-0.5 rounded-md border border-border-main">
                        {ing.concentration}
                      </span>
                      {ing.isMarketing && (
                        <span className="bg-status-danger-light text-status-danger font-sans text-[11px] px-2 py-0.5 rounded-md">
                          {t("result.marketingDose")}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Block 5: Synergies and Conflicts */}
      {(currentAnalysis.synergies?.length > 0 ||
        (profile.showConflicts && currentAnalysis.conflicts?.length > 0)) && (
        <div className="mx-4 mt-3 space-y-3">
          {currentAnalysis.synergies?.length > 0 && (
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
          {profile.showConflicts && currentAnalysis.conflicts?.length > 0 && (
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
      )}

      {/* Block 6: Comedogenic */}
      {currentAnalysis.comedogenic.length > 0 && (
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
      )}

      {/* Block 6: Warnings */}
      {currentAnalysis.warnings.length > 0 && (
        <div className="mx-4 mt-3 bg-surface border border-[#FFCDD2] rounded-2xl p-4">
          <h3 className="font-sans font-semibold text-[15px] text-[#C62828] mb-2 flex items-center">
            <AlertTriangle size={16} className="mr-1.5" />{" "}
            {t("result.warnings")}
          </h3>
          <ul className="list-disc pl-4 space-y-1">
            {currentAnalysis.warnings.map((w, i) => (
              <li key={i} className="font-sans text-[13px] text-text-primary">
                {w}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Block 7: Actions */}
      {currentAnalysis.nextSteps && currentAnalysis.nextSteps.length > 0 && (
        <div className="mx-4 mt-3 bg-surface border border-border-main rounded-2xl p-4">
          <h3 className="font-sans font-semibold text-[15px] text-text-primary mb-2">
            Что делать дальше
          </h3>
          <ul className="list-disc pl-4 space-y-1.5">
            {currentAnalysis.nextSteps.map((step, index) => (
              <li
                key={index}
                className="font-sans text-[13px] text-text-primary"
              >
                {step}
              </li>
            ))}
          </ul>
        </div>
      )}

      {currentAnalysis.alternativeBlueprints &&
        currentAnalysis.alternativeBlueprints.length > 0 && (
          <div className="mx-4 mt-3 bg-surface border border-border-main rounded-2xl p-4">
            <h3 className="font-sans font-semibold text-[15px] text-text-primary mb-3">
              Какие альтернативы искать
            </h3>
            <div className="space-y-3">
              {currentAnalysis.alternativeBlueprints.map((item, index) => (
                <div
                  key={`${item.title}-${index}`}
                  className="rounded-xl bg-surface-secondary p-3"
                >
                  <div className="font-sans font-semibold text-[14px] text-text-primary">
                    {item.title}
                  </div>
                  <div className="font-sans text-[13px] text-text-secondary mt-1">
                    {item.why}
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {item.traits.map((trait) => (
                      <span
                        key={trait}
                        className="bg-primary/10 text-primary font-sans text-[11px] px-2 py-0.5 rounded-md"
                      >
                        {trait}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      <div className="mx-4 mt-4 mb-8 flex flex-col space-y-2">
        <div className="flex space-x-2">
          <button
            onClick={() => saveAnalysis(currentAnalysis)}
            className="flex-1 h-12 bg-primary text-white rounded-xl font-sans font-semibold text-[15px] flex items-center justify-center space-x-2 active:scale-95 transition-transform"
          >
            <Save size={18} /> <span>{t("result.save")}</span>
          </button>
          <button
            onClick={async () => {
              if (navigator.share) {
                try {
                  const productTitle = t(
                    `categories.${currentAnalysis.productType}.title`,
                  );
                  await navigator.share({
                    title: `INCI Analyzer: ${productTitle}`,
                    text: `${t("result.shareScore")}: ${currentAnalysis.overallScore}/10 (${currentAnalysis.algorithmVerdict})\n\n${aiText ? aiText : t("result.shareText")}`,
                    url: window.location.href,
                  });
                } catch (err) {
                  console.error("Share failed:", err);
                }
              } else {
                addToast(t("result.shareNotSupported"), "error");
              }
            }}
            className="flex-1 h-12 bg-surface text-primary border-[1.5px] border-primary rounded-xl font-sans font-semibold text-[15px] flex items-center justify-center space-x-2 active:scale-95 transition-transform"
          >
            <Share size={18} /> <span>{t("result.share")}</span>
          </button>
        </div>
        <button
          onClick={() => navigate("/")}
          className="w-full h-11 bg-transparent text-text-tertiary font-sans font-medium text-[14px] flex items-center justify-center space-x-2 active:opacity-50"
        >
          <RefreshCw size={16} /> <span>{t("result.newAnalysis")}</span>
        </button>
      </div>

      <div className="text-center pb-4 px-4">
        <p className="font-sans text-[11px] text-[#888888] leading-tight">
          <span className="font-semibold">{t("result.important")}:</span>{" "}
          {t("result.disclaimer")}
        </p>
      </div>

      {/* Spirit AI Float Button */}
      <div className="fixed bottom-24 right-4 z-30">
        <button
          onClick={() =>
            navigate("/spirit", {
              state: {
                context: "ingredient_analysis",
                analysisId: currentAnalysis?.id,
                prefillQuestion: `Расскажи подробнее об анализе этого продукта`,
              },
            })
          }
          className="flex items-center gap-2 bg-primary text-white px-4 py-3 rounded-full shadow-lg active:opacity-80 transition-opacity"
        >
          <Sparkles size={18} />
          <span className="text-sm font-medium">Спросить Спирита</span>
        </button>
      </div>
    </div>
  );
}
