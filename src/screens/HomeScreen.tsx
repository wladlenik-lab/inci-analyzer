import React, { useMemo, useState } from "react";
import { ArrowRight, Lightbulb, Sprout, Wheat } from "lucide-react";
import { useAppStore } from "../store";
import { concernsToGoals } from "../store/appStore";
import { concernLabel, useTranslation } from "../i18n";
import { buildDailyTips, getDaySeed } from "../utils/tipsRotation";
import { useNavigate } from "react-router-dom";

export function HomeScreen() {
  const { selectCategory, selectSubcategory, profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const [activeTipIndex, setActiveTipIndex] = useState(0);

  const visibleTips = useMemo(() => {
    const allTips = t("tips") as string[];
    if (!Array.isArray(allTips) || allTips.length === 0) return [];

    // Contextual pools from the profile: care goals + skin type.
    const contextPools: string[][] = [];
    for (const goal of concernsToGoals(profile.concerns)) {
      const pool = t(`tipsContext.byGoal.${goal}`);
      if (Array.isArray(pool) && pool.length > 0) contextPools.push(pool as string[]);
    }
    if (profile.skinType) {
      const pool = t(`tipsContext.bySkinType.${profile.skinType}`);
      if (Array.isArray(pool) && pool.length > 0) contextPools.push(pool as string[]);
    }

    return buildDailyTips(allTips, contextPools, getDaySeed());
  }, [t, profile.concerns, profile.skinType]);

  const personalizedNotes = useMemo(() => {
    const notes: { type: "good" | "warning"; text: string }[] = [];

    if (profile.skinType && profile.skinType !== "normal") {
      const text = t(`home.notes.${profile.skinType}`);
      if (text && text !== `home.notes.${profile.skinType}`) {
        notes.push({ type: "good", text });
      }
    }

    if ((profile.concerns?.length ?? 0) > 0) {
      notes.push({
        type: "good",
        text: (t("home.notes.concerns") as string).replace(
          "{{concerns}}",
          profile.concerns.slice(0, 3).map((c) => concernLabel(t, c)).join(", ")
        ),
      });
    }

    if (profile.pregnancy) {
      notes.push({
        type: "warning",
        text: t("home.notes.pregnancy") as string,
      });
    }

    if (profile.sensitivity === "high") {
      notes.push({
        type: "warning",
        text: t("home.notes.sensitivity") as string,
      });
    }

    return notes.slice(0, 3);
  }, [profile.concerns, profile.pregnancy, profile.sensitivity, profile.skinType, t]);

  return (
    <div className="flex-1 overflow-y-auto momentum-scroll bg-background pb-24 min-h-0">
      {/* Header */}
      <div className="pt-safe pt-8 px-5 flex justify-between items-center">
        <div>
          <h1 className="font-serif font-bold text-[28px] text-text-primary leading-tight">INCI Analyzer</h1>
          <p className="font-sans text-[15px] text-text-secondary mt-0.5">{t("home.welcome")}</p>
        </div>
      </div>

      {/* Categories — Two big cards */}
      <div className="mt-8 px-5 flex space-x-4">
        {/* Mint card — Face care */}
        <button
          onClick={() => { selectCategory("face"); navigate("/subcategory"); }}
          className="flex-1 rounded-[20px] p-4 bg-[#E8F4F0] border border-[#D8E9E0] shadow-sm flex flex-col items-start active:scale-95 transition-transform"
        >
          <div className="mb-3">
            <Sprout size={32} className="text-[#2A9D8F]" strokeWidth={1.5} />
          </div>
          <h2 className="font-sans font-semibold text-[17px] text-text-primary leading-tight text-left">
            {t("home.faceCare")}
          </h2>
          <p className="font-sans text-[13px] text-text-secondary mt-2 leading-[1.3] text-left">
            {t("home.faceCareSub")}
          </p>
        </button>

        {/* Peach card — Hair care */}
        <button
          onClick={() => { selectCategory("hair"); navigate("/subcategory"); }}
          className="flex-1 rounded-[20px] p-4 bg-[#FDF6E3] border border-[#F7E8C7] shadow-sm flex flex-col items-start active:scale-95 transition-transform"
        >
          <div className="mb-3">
            <Wheat size={32} className="text-[#E6A723]" strokeWidth={1.5} />
          </div>
          <h2 className="font-sans font-semibold text-[17px] text-text-primary leading-tight text-left">
            {t("home.hairCare")}
          </h2>
          <p className="font-sans text-[13px] text-text-secondary mt-2 leading-[1.3] text-left">
            {t("home.hairCareSub")}
          </p>
        </button>
      </div>

      {/* Quick Start */}
      <div className="mt-10">
        <h3 className="font-sans font-semibold text-[13px] text-text-tertiary tracking-[1px] uppercase px-5 pb-3">{t("home.quickStart")}</h3>
        <div className="px-5">
          <button
            onClick={() => {
              selectSubcategory({ id: "universal", title: t("home.universalAnalysis") as string, description: "", icon: "", type: "face" });
              navigate("/input");
            }}
            className="w-full h-[56px] bg-[#2A9D8F] text-white rounded-2xl px-5 flex items-center justify-between shadow-sm active:scale-95 transition-transform"
          >
            <span className="font-sans font-medium text-[16px]">{t("home.universalAnalysis")}</span>
            <ArrowRight size={20} className="text-white" />
          </button>
        </div>
      </div>

      {personalizedNotes.length > 0 && (
        <div className="mt-8 px-5">
          <h3 className="font-sans font-semibold text-[13px] text-text-tertiary tracking-[1px] uppercase pb-3">
            {t("home.personalizedTips")}
          </h3>
          <div className="space-y-2.5">
            {personalizedNotes.map((note, index) => (
              <article
                key={`${note.type}-${index}`}
                className={`rounded-2xl border p-4 ${
                  note.type === "warning"
                    ? "bg-status-warning-light border-status-warning-border"
                    : "bg-status-good-light border-status-good/40"
                }`}
              >
                <p className="font-sans text-[13px] text-text-primary leading-relaxed">{note.text}</p>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Tip of the day */}
      <div className="mt-10">
        <h3 className="font-sans font-semibold text-[13px] text-text-tertiary tracking-[1px] uppercase px-5 pb-3">{t("home.tipOfDay")}</h3>
        <div className="relative">
          <div className="overflow-hidden">
            <div
              className="flex transition-transform duration-300 ease-out"
              style={{ transform: `translateX(-${activeTipIndex * 100}%)` }}
            >
              {visibleTips.map((tip, index) => (
                <div
                  key={`${index}-${tip.slice(0, 24)}`}
                  className="w-full shrink-0 px-5"
                >
                  <article className="bg-white rounded-2xl p-5 flex items-start space-x-4 border border-[#E8E8E4] shadow-sm">
                    <Lightbulb size={22} className="text-[#2A9D8F] mt-0.5 shrink-0" />
                    <div className="flex-1">
                      <p className="font-sans text-[15px] text-text-primary leading-normal">{tip}</p>
                      <p className="font-sans text-[11px] text-[#6E94B8] mt-3">
                        {index === 0 ? t("home.tipToday") : t("home.tipSwipe")}
                      </p>
                    </div>
                  </article>
                </div>
              ))}
            </div>
          </div>
          {/* Touch areas for swipe */}
          <div
            className="absolute inset-0 flex"
            onTouchStart={(e) => {
              const touch = e.touches[0];
              (e.currentTarget as HTMLElement & { startX?: number }).startX = touch.clientX;
            }}
            onTouchEnd={(e) => {
              const touch = e.changedTouches[0];
              const el = e.currentTarget as HTMLElement & { startX?: number };
              const startX = el.startX ?? 0;
              const diff = startX - touch.clientX;
              if (Math.abs(diff) > 50) {
                if (diff > 0 && activeTipIndex < visibleTips.length - 1) {
                  setActiveTipIndex(activeTipIndex + 1);
                } else if (diff < 0 && activeTipIndex > 0) {
                  setActiveTipIndex(activeTipIndex - 1);
                }
              }
            }}
          >
            <div className="w-1/2 h-full" onClick={() => activeTipIndex > 0 && setActiveTipIndex(activeTipIndex - 1)} />
            <div className="w-1/2 h-full" onClick={() => activeTipIndex < visibleTips.length - 1 && setActiveTipIndex(activeTipIndex + 1)} />
          </div>
        </div>
        <div className="px-5 mt-3 flex space-x-1.5 justify-center">
          {visibleTips.map((_, i) => (
            <button
              key={i}
              onClick={() => setActiveTipIndex(i)}
              className={`h-1.5 rounded-full transition-all duration-300 ${i === activeTipIndex ? "w-5 bg-[#2A9D8F]" : "w-1.5 bg-[#BFD9F0]"}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

