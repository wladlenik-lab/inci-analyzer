import React from "react";
import { clsx } from "clsx";
import { Camera, Info } from "lucide-react";
import { motion } from "motion/react";
import { useTranslation } from "../../i18n";
import { useAppStore } from "../../store";

export function OverallScoreCard() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis) return null;

  const resolveKey = (key: string): string => {
    if (!key.startsWith("cosmeticBag.")) return key;
    const subKey = key.slice("cosmeticBag.".length) as any;
    const result = t(subKey);
    return typeof result === "string" ? result : key;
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

  return (
    <>
      <div
        className={clsx(
          "mx-4 mt-4 rounded-[20px] p-5 bg-linear-to-b relative",
          getScoreGradient(currentAnalysis.overallScore)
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
        <h2 className="font-sans font-semibold text-[11px] text-text-secondary tracking-[1.2px] uppercase">
          {t("result.overallScore")}
        </h2>
        <div className="flex items-end justify-center mt-2">
          <span
            className={clsx(
              "font-serif font-bold text-[56px] leading-none",
              getScoreColor(currentAnalysis.overallScore)
            )}
          >
            {currentAnalysis.overallScore}
          </span>
          <span className="font-sans text-[20px] text-text-tertiary mb-2 ml-1">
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
                : "bg-[#C62828]"
            )}
          />
        </div>
        <div
          className={clsx(
            "font-sans font-bold text-[14px] uppercase tracking-[0.5px] text-center mt-3",
            getScoreColor(currentAnalysis.overallScore)
          )}
        >
          {resolveKey(currentAnalysis.algorithmVerdict)}
        </div>
      </div>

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
                      : "text-status-danger"
                  )}
                >
                  {scale.score}/{scale.maxScore}
                </span>
              </div>
              <div className="flex justify-center mt-3 mb-2">
                <div className="relative w-16 h-16">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                    <path
                      className="text-[#F0F0F0] stroke-current"
                      strokeWidth="3"
                      fill="none"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    />
                    <motion.path
                      className={clsx(
                        "stroke-current",
                        (!scale.inverted && scale.score >= 7) ||
                          (scale.inverted && scale.score <= 3)
                          ? "text-status-good"
                          : (!scale.inverted && scale.score >= 4) ||
                            (scale.inverted && scale.score <= 6)
                          ? "text-status-warning"
                          : "text-status-danger"
                      )}
                      strokeWidth="3"
                      strokeDasharray={`${(scale.score / scale.maxScore) * 100}, 100`}
                      strokeLinecap="round"
                      fill="none"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      initial={{ strokeDasharray: "0, 100" }}
                      animate={{ strokeDasharray: `${(scale.score / scale.maxScore) * 100}, 100` }}
                      transition={{ duration: 1, ease: "easeOut" }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center font-sans font-semibold text-[12px] text-text-primary">
                    {scale.score}
                  </div>
                </div>
              </div>
              <p className="font-sans text-[12px] text-[#888888] italic mt-1 text-center">
                {scale.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}