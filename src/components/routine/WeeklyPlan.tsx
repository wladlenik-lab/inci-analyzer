import React, { useState, useMemo } from "react";
import { Sun, Moon, Calendar, ChevronDown, ChevronUp, ChevronLeft, ChevronRight } from "lucide-react";
import type { CosmeticBagItem } from "../../types";
import type { RoutinePlan, WeeklyDayPlan } from "../../services/routine";
import { useTranslation } from "../../i18n";
import { resolvePlanText } from "./planUtils";

interface WeeklyPlanProps {
  plan: RoutinePlan;
  /** Средства карточки — для подстановки имён по id из weekly. */
  bag: CosmeticBagItem[];
  language: "ru" | "en";
  /** Выбранный день (Пн=0..Вс=6); без него показывается «сегодня». */
  selectedDayIdx?: number;
  /** Клик по ячейке дня. Без пропа ячейки некликабельны по смыслу. */
  onSelectDay?: (idx: number) => void;
  /** Смещение отображаемой недели (0 = текущая). Чисто UI-состояние:
   *  ротация движка одинакова для любой недели, пересчёт плана не нужен. */
  weekOffset?: number;
  onWeekOffsetChange?: (offset: number) => void;
}

const EVENING_STYLES: Record<WeeklyDayPlan["eveningKind"], { chip: string; dot: string; labelKey: string }> = {
  retinoid:  { chip: "bg-violet-50 text-violet-700", dot: "bg-violet-400",  labelKey: "cosmeticBag.cards.eveningKind.retinoid" },
  exfoliant: { chip: "bg-orange-50 text-orange-700", dot: "bg-orange-400",  labelKey: "cosmeticBag.cards.eveningKind.exfoliant" },
  support:   { chip: "bg-green-50 text-green-700",   dot: "bg-green-400",   labelKey: "cosmeticBag.cards.eveningKind.support" },
  rest:      { chip: "bg-gray-100 text-gray-600",     dot: "bg-gray-300",    labelKey: "cosmeticBag.cards.eveningKind.rest" },
};

/**
 * «План на неделю» из результата buildRoutinePlan: 7 дней, тип вечера
 * (retinoid/exfoliant/support/rest) и заметка наставника на день.
 */
export function WeeklyPlan({ plan, bag, language, selectedDayIdx, onSelectDay, weekOffset, onWeekOffsetChange }: WeeklyPlanProps) {
  const { t } = useTranslation(language);
  const [open, setOpen] = useState(false);

  const schedule = plan.weekly;
  if (!schedule || schedule.length === 0) return null;

  const namesById = new Map(bag.map((i) => [i.id, i.name]));
  const typesById = useMemo(() => new Map(bag.map((i) => [i.id, i.productType])), [bag]);
  const nameOf = (id: string) => namesById.get(id) ?? "";

  const offset = weekOffset ?? 0;
  const todayIdx = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1; // Mon=0, Sun=6
  const showToday = offset === 0;
  const displayIdx = selectedDayIdx ?? todayIdx;
  const displayDay = schedule[displayIdx] ?? schedule[0];
  const displayStyle = EVENING_STYLES[displayDay.eveningKind] ?? EVENING_STYLES.rest;

  const restDayCount = schedule.filter((d) => d.restDay).length;

  const locale = language === "en" ? "en-GB" : "ru-RU";
  /* Календарная дата ячейки: соответствующий день текущей недели + 7·offset. */
  const dateFor = (idx: number) => {
    const d = new Date();
    d.setDate(d.getDate() + (idx - todayIdx) + 7 * offset);
    return d;
  };

  const subtitleKey = selectedDayIdx != null ? "cosmeticBag.weeklyPlanSelected" : "cosmeticBag.weeklyPlanToday";

  /* AM/PM detail with product type badge for each product. */
  const renderPhaseDetail = (ids: string[], phase: "am" | "pm") => {
    const icon = phase === "am"
      ? <Sun size={14} className="text-amber-500" />
      : <Moon size={14} className="text-indigo-500" />;
    const label = phase === "am" ? t("cosmeticBag.weeklyPlanAm") : t("cosmeticBag.weeklyPlanPm");
    const pillCls = phase === "am"
      ? "bg-amber-50 text-amber-700 border border-amber-100"
      : "bg-indigo-50 text-indigo-700 border border-indigo-100";
    const stepCount = String(t("cosmeticBag.weeklyStepCount")).replace("{{count}}", String(ids.length));

    if (ids.length === 0) {
      return (
        <div>
          <div className="flex items-center gap-2 mb-2">
            {icon}
            <span className="text-[13px] font-semibold text-text-primary">{label}</span>
            <span className="text-[10px] text-text-tertiary">· {stepCount}</span>
          </div>
          <p className="text-[12px] text-text-tertiary italic">{t("cosmeticBag.weeklyPlanNoProducts")}</p>
        </div>
      );
    }
    return (
      <div>
        <div className="flex items-center gap-2 mb-2">
          {icon}
          <span className="text-[13px] font-semibold text-text-primary">{label}</span>
          <span className="text-[10px] text-text-tertiary">· {stepCount}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ids.map((id, i) => {
            const pType = typesById.get(id);
            return (
              <span key={`${id}-${i}`} className={`inline-flex items-center gap-1 text-[12px] px-2 py-1 rounded-lg ${pillCls}`}>
                {pType && <span className="text-[9px] font-bold uppercase opacity-60">{pType.slice(0, 3)}</span>}
                {nameOf(id)}
              </span>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-4 mt-3 rounded-xl border border-border-main bg-surface overflow-hidden" data-testid="weekly-plan">
      {/* ── Collapsed header ── */}
      <div className="flex items-center gap-1 pr-2">
        <button
          onClick={() => setOpen(!open)}
          className="flex-1 min-w-0 px-4 py-3 flex items-center gap-3 hover:bg-surface-secondary transition-colors"
        >
          <Calendar size={18} className="text-primary shrink-0" />
          <div className="flex-1 text-left min-w-0">
            <p className="text-[14px] font-semibold text-text-primary">{t("cosmeticBag.cards.weekTitle")}</p>
            <div className="flex items-center gap-2 mt-0.5">
              <p className="text-[12px] text-text-secondary">
                {String(t(subtitleKey)).replace("{{day}}", String(t(displayDay.dayKey)))}
              </p>
              {restDayCount > 0 && (
                <span className="text-[10px] font-medium text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-full">
                  {String(t("cosmeticBag.weeklyRestDays")).replace("{{count}}", String(restDayCount))}
                </span>
              )}
            </div>
          </div>
          {open ? <ChevronUp size={16} className="text-text-tertiary shrink-0" /> : <ChevronDown size={16} className="text-text-tertiary shrink-0" />}
        </button>
      </div>

      {/* ── Compact 7-day strip (always visible) ── */}
      <div className="px-4 pb-3">
        <div className="flex items-center gap-1.5">
          {schedule.map((day, idx) => {
            const style = EVENING_STYLES[day.eveningKind] ?? EVENING_STYLES.rest;
            const isToday = showToday && idx === todayIdx;
            const isSelected = selectedDayIdx === idx;
            return (
              <button
                key={day.dayKey}
                type="button"
                onClick={onSelectDay ? () => onSelectDay(idx) : open ? undefined : () => setOpen(true)}
                className={`flex flex-col items-center gap-0.5 flex-1 py-1.5 rounded-lg text-[10px] font-medium transition-all ${
                  isSelected
                    ? "bg-primary text-white"
                    : isToday
                      ? "bg-primary/10 text-primary ring-1 ring-primary/30"
                      : day.restDay
                        ? "bg-background text-text-tertiary"
                        : "bg-surface-secondary text-text-secondary"
                } ${onSelectDay ? "hover:ring-1 hover:ring-primary/30 cursor-pointer" : "cursor-pointer"}`}
                title={day.note ? resolvePlanText(t, day.note) : String(t(style.labelKey))}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? "bg-white" : style.dot}`} />
                <span>{String(t(day.dayKey))}</span>
              </button>
            );
          })}
        </div>

        {/* Week navigation — shown below the strip so the user can page without expanding. */}
        {onWeekOffsetChange && (
          <div className="flex items-center justify-center gap-2 mt-2">
            <button
              type="button"
              data-testid="weekly-prev"
              aria-label={t("cosmeticBag.weekPrev")}
              onClick={() => onWeekOffsetChange(offset - 1)}
              className="p-1 rounded-md text-text-tertiary hover:text-primary hover:bg-surface-secondary transition-colors"
            >
              <ChevronLeft size={14} />
            </button>
            {offset !== 0 && (
              <button
                type="button"
                onClick={() => onWeekOffsetChange(0)}
                className="text-[10px] font-medium text-primary hover:underline"
              >
                {t("cosmeticBag.weeklyPlanToday")}
              </button>
            )}
            <button
              type="button"
              data-testid="weekly-next"
              aria-label={t("cosmeticBag.weekNext")}
              onClick={() => onWeekOffsetChange(offset + 1)}
              className="p-1 rounded-md text-text-tertiary hover:text-primary hover:bg-surface-secondary transition-colors"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        )}

        {offset !== 0 && (
          <p className="text-center text-[11px] text-text-tertiary italic mt-1" data-testid="weekly-preliminary">
            {t("cosmeticBag.weeklyPreliminary")}
          </p>
        )}
      </div>

      {/* ── Expanded detail ── */}
      {open && (
        <div className="px-4 pb-4 border-t border-border-main">
          {/* Detail for the displayed day (today, or the selected day) */}
          <div className="pt-3 space-y-3">
            <div className="flex items-center gap-2 mb-1">
              <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${displayStyle.chip}`}>
                {t(displayStyle.labelKey)}
              </span>
            </div>

            {renderPhaseDetail(displayDay.am, "am")}
            {renderPhaseDetail(displayDay.pm, "pm")}

            {displayDay.note && (
              <p className="text-[12px] text-text-secondary bg-surface-secondary rounded-lg p-2.5 leading-relaxed">
                {resolvePlanText(t, displayDay.note)}
              </p>
            )}
          </div>

          {/* Weekly grid — full-size with dates */}
          <div className="mt-4 pt-3 border-t border-border-light">
            <p className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wide mb-2">{t("cosmeticBag.weeklyPlanWeek")}</p>
            <div className="grid grid-cols-7 gap-1">
              {schedule.map((day, idx) => {
                const isSelected = selectedDayIdx === idx;
                const isToday = showToday && idx === todayIdx && !isSelected;
                const style = EVENING_STYLES[day.eveningKind] ?? EVENING_STYLES.rest;
                const date = dateFor(idx);
                const ariaLabel = `${String(t(day.dayKey))} ${date.toLocaleDateString(locale, { day: "numeric", month: "long" })}`;
                return (
                  <button
                    key={day.dayKey}
                    type="button"
                    data-testid={`weekly-day-${idx}`}
                    aria-label={ariaLabel}
                    aria-pressed={onSelectDay ? isSelected : undefined}
                    onClick={onSelectDay ? () => onSelectDay(idx) : undefined}
                    className={`text-center py-2 rounded-lg text-[11px] font-medium transition-colors ${
                      isSelected
                        ? "bg-primary text-white"
                        : isToday
                          ? onSelectDay
                            ? "bg-primary/10 text-primary ring-1 ring-primary/40"
                            : "bg-primary text-white"
                          : day.restDay
                            ? "bg-background text-text-tertiary"
                            : "bg-surface-secondary text-text-secondary"
                    } ${onSelectDay ? "hover:ring-1 hover:ring-primary/40" : "cursor-default"}`}
                    title={day.note ? resolvePlanText(t, day.note) : String(t(style.labelKey))}
                  >
                    {String(t(day.dayKey))}
                    {weekOffset !== undefined && (
                      <span className="block text-[9px] font-normal opacity-70 leading-tight">{date.getDate()}</span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {(Object.keys(EVENING_STYLES) as WeeklyDayPlan["eveningKind"][]).map((kind) => (
                <span key={kind} className={`text-[10px] px-2 py-0.5 rounded-full ${EVENING_STYLES[kind].chip}`}>
                  {t(EVENING_STYLES[kind].labelKey)}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
