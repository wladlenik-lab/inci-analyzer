import React, { useMemo, useState } from "react";
import { ScanLine, Sparkles, Droplets, Wind, Flower2, Zap, ChevronRight, History } from "lucide-react";
import { useAppStore } from "../store";
import { useTranslation } from "../i18n";
import { useNavigate } from "react-router-dom";
import type { AnalysisResult } from "../types";

const CATEGORIES = [
  { id: "face", label: "Лицо", icon: Droplets, color: "bg-status-info-light text-status-info border-status-info" },
  { id: "hair", label: "Волосы", icon: Wind, color: "bg-status-good-light text-status-good border-status-good" },
  { id: "body", label: "Тело", icon: Flower2, color: "bg-status-warning-light text-status-warning border-status-warning" },
  { id: "universal", label: "Универсальный", icon: Zap, color: "bg-primary-light text-primary border-primary" },
];

export function HomeScreen() {
  const { selectCategory, selectSubcategory, profile, history } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const [activeTipIndex, setActiveTipIndex] = useState(0);

  const visibleTips = useMemo(() => {
    const allTips = t("tips") as string[];
    if (!Array.isArray(allTips) || allTips.length <= 3) return allTips || [];
    const dayOfYear = Math.floor(
      (Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 1000 / 60 / 60 / 24,
    );
    const start = dayOfYear % allTips.length;
    return [...allTips.slice(start), ...allTips.slice(0, start)].slice(0, 3);
  }, [t]);

  const recentAnalyses: AnalysisResult[] = useMemo(() => {
    return (history || []).slice(0, 3);
  }, [history]);

  const handleCategory = (id: string) => {
    if (id === "universal") {
      selectSubcategory({
        id: "universal",
        title: t("home.universalAnalysis"),
        description: "",
        icon: "",
        type: "face",
      });
      navigate("/input");
    } else {
      selectCategory(id as "face" | "hair");
      navigate("/subcategory");
    }
  };

  const handleRecentClick = (item: AnalysisResult) => {
    selectSubcategory({
      id: item.productType,
      title: item.productTypeRu,
      description: "",
      icon: "",
      type: "face",
    });
    // Pre-fill would require additional store method; for now just navigate to result
    navigate("/result");
  };

  return (
    <div className="flex-1 overflow-y-auto momentum-scroll bg-background pb-24 min-h-0">
      {/* Header */}
      <div className="pt-safe pt-6 px-5">
        <h1 className="font-serif font-bold text-[26px] text-text-primary leading-tight">INCI Analyzer</h1>
        <p className="font-sans text-[14px] text-text-secondary mt-1">{t("home.welcome")}</p>
      </div>

      {/* Main Scan Button */}
      <div className="mt-6 px-5">
        <button
          onClick={() => handleCategory("universal")}
          className="w-full h-[140px] bg-primary rounded-[28px] flex flex-col items-center justify-center active:scale-[0.97] transition-transform shadow-lg shadow-primary/20"
        >
          <div className="w-14 h-14 bg-white/20 rounded-2xl flex items-center justify-center mb-3 backdrop-blur-sm">
            <ScanLine size={28} className="text-white" />
          </div>
          <span className="font-sans font-semibold text-[18px] text-white">{t("home.scanComposition")}</span>
          <span className="font-sans text-[13px] text-white/80 mt-0.5">Вставьте или сфотографируйте состав</span>
        </button>
      </div>

      {/* Category Chips */}
      <div className="mt-6 px-5">
        <div className="flex space-x-2 overflow-x-auto no-scrollbar pb-1">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            return (
              <button
                key={cat.id}
                onClick={() => handleCategory(cat.id)}
                className={`flex items-center space-x-2 px-4 py-2.5 rounded-full border active:scale-95 transition-transform shrink-0 ${cat.color}`}
              >
                <Icon size={16} />
                <span className="font-sans font-medium text-[14px]">{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Recent Analyses */}
      {recentAnalyses.length > 0 && (
        <div className="mt-8 px-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-sans font-semibold text-[13px] text-text-tertiary tracking-wide uppercase">
              {t("home.recent")}
            </h3>
            <button
              onClick={() => navigate("/history")}
              className="flex items-center space-x-1 text-primary"
            >
              <History size={14} />
              <span className="font-sans text-[13px] font-medium">{t("home.allHistory")}</span>
            </button>
          </div>
          <div className="space-y-2">
            {recentAnalyses.map((item) => (
              <button
                key={item.id}
                onClick={() => handleRecentClick(item)}
                className="w-full bg-surface border border-border-main rounded-2xl p-4 flex items-center justify-between text-left active:scale-[0.98] transition-transform"
              >
                <div>
                  <p className="font-sans font-medium text-[15px] text-text-primary">{item.productTypeRu}</p>
                  <p className="font-sans text-[12px] text-text-secondary mt-0.5">
                    {new Date(item.date).toLocaleDateString("ru-RU")} · {item.ingredients.length} компонентов
                  </p>
                </div>
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center font-sans font-bold text-[13px] ${
                    item.overallScore >= 70
                      ? "bg-status-good-light text-status-good"
                      : item.overallScore >= 40
                        ? "bg-status-warning-light text-status-warning"
                        : "bg-status-danger-light text-status-danger"
                  }`}
                >
                  {item.overallScore}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Daily Tip */}
      {visibleTips.length > 0 && (
        <div className="mt-8 px-5">
          <h3 className="font-sans font-semibold text-[13px] text-text-tertiary tracking-wide uppercase mb-3">
            {t("home.tipOfDay")}
          </h3>
          <div className="bg-surface-secondary border border-border-main rounded-2xl p-4 flex items-start space-x-3">
            <div className="w-10 h-10 bg-primary-light rounded-xl flex items-center justify-center shrink-0">
              <Sparkles size={18} className="text-primary" />
            </div>
            <div className="flex-1">
              <p className="font-sans text-[14px] text-text-primary leading-relaxed">
                {visibleTips[activeTipIndex]}
              </p>
              {visibleTips.length > 1 && (
                <div className="flex items-center space-x-2 mt-2">
                  {visibleTips.map((_, i) => (
                    <button
                      key={i}
                      onClick={() => setActiveTipIndex(i)}
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        i === activeTipIndex ? "w-4 bg-primary" : "w-1.5 bg-border-main"
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
