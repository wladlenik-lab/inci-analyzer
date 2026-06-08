import React, { useState, useEffect } from "react";
import { Sun, Moon, Calendar, ChevronDown, ChevronUp } from "lucide-react";
import type { CosmeticBagItem, UserProfile } from "../../types";
import { analyzeRoutineWithProfile, ProfileAwareAnalysis } from "../../services/routineProfileAnalysis";
import { useTranslation } from "../../i18n";
import { formatWeeklyPlanProductName } from "../../utils/translationUtils";

interface WeeklyPlanProps {
  items: CosmeticBagItem[];
  profile: UserProfile;
}

export function WeeklyPlan({ items, profile }: WeeklyPlanProps) {
  const { t } = useTranslation(profile.language);
  const [open, setOpen] = useState(false);
  const [analysis, setAnalysis] = useState<ProfileAwareAnalysis | null>(null);

  useEffect(() => {
    let isMounted = true;
    analyzeRoutineWithProfile(items, profile).then(res => {
      if (isMounted) setAnalysis(res);
    });
    return () => { isMounted = false; };
  }, [items, profile]);

  if (items.length === 0 || !analysis) return null;

  const resolveKey = (key: string): string => {
    if (!key) return "";
    
    // Обычный ключ
    const translated = t(key as any);
    if (translated !== key) return String(translated);

    // Попробуем с префиксом cosmeticBag.
    if (!key.startsWith("cosmeticBag.")) {
      const withPrefix = t(`cosmeticBag.${key}` as any);
      if (withPrefix !== `cosmeticBag.${key}`) return String(withPrefix);
    }

    return key;
  };
  const schedule = analysis.weeklySchedule || [];
  const todayIdx = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1; // Mon=0, Sun=6
  const today = schedule[todayIdx];

  if (items.length === 0 || !today) return null;

  const placeholderSuffix = String(t("cosmeticBag.boardPlaceholderSuffix"));
  const formatName = (name: string) => formatWeeklyPlanProductName(name, placeholderSuffix);

  return (
    <div className="mx-4 mt-3 rounded-xl border border-border-main bg-surface overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full px-4 py-3 flex items-center gap-3 hover:bg-surface-secondary transition-colors"
      >
        <Calendar size={18} className="text-primary" />
        <div className="flex-1 text-left">
          <p className="text-[14px] font-semibold text-text-primary">
            {String(t("cosmeticBag.weeklyPlanToday")).replace("{{day}}", resolveKey(today.day))}
          </p>
          <p className="text-[12px] text-text-secondary mt-0.5">
            {String(t("cosmeticBag.weeklyPlanAmSteps")).replace("{{count}}", String(today.am.length))} · {String(t("cosmeticBag.weeklyPlanPmSteps")).replace("{{count}}", String(today.pm.length))}
          </p>
        </div>
        {today.notes && (
          <span className="text-[11px] px-2 py-1 rounded-full bg-primary/10 text-primary font-medium">
            {resolveKey(today.notes)}
          </span>
        )}
        {open ? <ChevronUp size={16} className="text-text-tertiary" /> : <ChevronDown size={16} className="text-text-tertiary" />}
      </button>

      {open && (
        <div className="px-4 pb-4 border-t border-border-main">
          {/* Today's detail */}
          <div className="pt-3 space-y-3">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Sun size={14} className="text-amber-500" />
                <span className="text-[13px] font-semibold text-text-primary">{t("cosmeticBag.weeklyPlanAm")}</span>
              </div>
              {today.am.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {today.am.map((name, i) => (
                    <span key={i} className="text-[12px] px-2 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-100">{formatName(name)}</span>
                  ))}
                </div>
              ) : (
                <p className="text-[12px] text-text-tertiary italic">{t("cosmeticBag.weeklyPlanNoProducts")}</p>
              )}
            </div>

            <div>
              <div className="flex items-center gap-2 mb-2">
                <Moon size={14} className="text-indigo-500" />
                <span className="text-[13px] font-semibold text-text-primary">{t("cosmeticBag.weeklyPlanPm")}</span>
              </div>
              {today.pm.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {today.pm.map((name, i) => (
                    <span key={i} className="text-[12px] px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100">{formatName(name)}</span>
                  ))}
                </div>
              ) : (
                <p className="text-[12px] text-text-tertiary italic">{t("cosmeticBag.weeklyPlanNoProducts")}</p>
              )}
            </div>
          </div>

          {/* Weekly grid */}
          <div className="mt-4 pt-3 border-t border-border-light">
            <p className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wide mb-2">{t("cosmeticBag.weeklyPlanWeek")}</p>
            <div className="grid grid-cols-7 gap-1">
              {schedule.map((d, idx) => {
                const isToday = idx === todayIdx;
                return (
                  <div
                    key={d.day}
                    className={`text-center py-2 rounded-lg text-[11px] font-medium ${
                      isToday
                        ? "bg-primary text-white"
                        : d.notes
                        ? "bg-surface-secondary text-text-secondary"
                        : "bg-background text-text-tertiary"
                    }`}
                    title={d.notes ? resolveKey(d.notes) : ""}
                  >
                    {resolveKey(d.day)}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
