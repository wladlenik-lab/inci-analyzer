import React, { useMemo, useState } from "react";
import { ArrowRight, Lightbulb, Flower2, Wind, Search } from "lucide-react";
import { useAppStore } from "../store";
import { useTranslation } from "../i18n";
import { useNavigate } from "react-router-dom";

export function HomeScreen() {
  const { selectCategory, selectSubcategory, profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const [activeTipIndex, setActiveTipIndex] = useState(0);

  // Shuffle array using Fisher-Yates algorithm with seed
  const shuffleArray = (array: string[], seed: number) => {
    const shuffled = [...array];
    let currentIndex = shuffled.length;

    const seededRandom = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };

    while (currentIndex > 0) {
      const randomIndex = Math.floor(seededRandom() * currentIndex);
      currentIndex--;
      [shuffled[currentIndex], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[currentIndex]];
    }

    return shuffled;
  };

  const visibleTips = useMemo(() => {
    const allTips = t("tips") as string[];
    if (!Array.isArray(allTips) || allTips.length <= 8) return allTips || [];

    const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 1000 / 60 / 60 / 24);
    const shuffled = shuffleArray(allTips, dayOfYear);
    return shuffled.slice(0, 8);
  }, [t]);

  const personalizedNotes = useMemo(() => {
    const notes: { type: "good" | "warning"; text: string }[] = [];

    if (profile.skinType && profile.skinType !== "normal") {
      const text = t(`home.notes.${profile.skinType}` as any);
      if (text && text !== `home.notes.${profile.skinType}`) {
        notes.push({ type: "good", text });
      }
    }

    if ((profile.concerns?.length ?? 0) > 0) {
      notes.push({
        type: "good",
        text: (t("home.notes.concerns") as string).replace(
          "{{concerns}}",
          profile.concerns.slice(0, 3).join(", ")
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
        <button
          onClick={() => navigate("/search")}
          className="w-10 h-10 rounded-xl bg-surface-secondary border border-border-main flex items-center justify-center text-text-secondary active:opacity-70"
          aria-label={(t("common.search") as string) || "Поиск"}
        >
          <Search size={20} />
        </button>
      </div>

      {/* Categories — Two big cards */}
      <div className="mt-8 px-5 flex space-x-4">
        {/* Peach card — Face care */}
        <button
          onClick={() => { selectCategory("face"); navigate("/subcategory"); }}
          className="flex-1 rounded-[20px] p-4 bg-surface-peach shadow-sm flex flex-col items-start active:scale-95 transition-transform"
        >
          <div className="mb-3">
            <Flower2 size={32} className="text-text-peach" strokeWidth={1.5} />
          </div>
          <h2 className="font-sans font-semibold text-[17px] text-text-primary leading-tight text-left">
            {t("home.faceCare")}
          </h2>
          <p className="font-sans text-[13px] text-text-secondary mt-2 leading-[1.3] text-left">
            {t("home.faceCareSub")}
          </p>
        </button>

        {/* Blue card — Hair care */}
        <button
          onClick={() => { selectCategory("hair"); navigate("/subcategory"); }}
          className="flex-1 rounded-[20px] p-4 bg-surface-blue shadow-sm flex flex-col items-start active:scale-95 transition-transform"
        >
          <div className="mb-3">
            <Wind size={32} className="text-text-blue" strokeWidth={1.5} />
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
            className="w-full h-[56px] bg-surface border border-border-main rounded-2xl px-5 flex items-center justify-between shadow-[0_2px_8px_rgba(0,0,0,0.04)] active:scale-95 transition-transform"
          >
            <span className="font-sans font-medium text-[16px] text-text-primary">{t("home.universalAnalysis")}</span>
            <ArrowRight size={20} className="text-text-tertiary" />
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
                  <article className="bg-[#EAF4FC] rounded-2xl p-5 flex items-start space-x-4 border border-[#D8EAF9]">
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

