import React, { useState, useMemo } from 'react';
import { Sun, Moon, Calendar, ChevronDown, ChevronUp, AlertCircle } from 'lucide-react';
import type { CosmeticBagItem } from '../../types';
import type { RoutinePlan, WeeklyDayPlan } from '../../services/routine';
import { useTranslation } from '../../i18n';
import { getProductTypeLabel } from '../../utils/translationUtils';
import { ruCountForm } from '../../utils/ruCount';
import { resolvePlanText } from './planUtils';

interface WeeklyPlanProps {
  plan: RoutinePlan;
  /** Средства карточки — для подстановки имён по id из weekly. */
  bag: CosmeticBagItem[];
  language: 'ru' | 'en';
  /** Выбранный день (Пн=0..Вс=6); без него показывается «сегодня». */
  selectedDayIdx?: number;
  /** Клик по ячейке дня. Без пропа ячейки некликабельны по смыслу. */
  onSelectDay?: (idx: number) => void;
  /** Цели активной карточки — подписи вечеров становятся goal-aware. */
  goals?: string[];
  /** Пока «Разобрать косметичку» не нажат — календарь не выдумывает неделю. */
  locked?: boolean;
  /** Ручная правка вечера дня: генератор это не затирает. */
  onEditDay?: (idx: number, kind: WeeklyDayPlan['eveningKind']) => void;
}

const EVENING_STYLES: Record<
  WeeklyDayPlan['eveningKind'],
  { chip: string; dot: string; labelKey: string }
> = {
  retinoid: {
    chip: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
    dot: 'bg-violet-400',
    labelKey: 'cosmeticBag.cards.eveningKind.retinoid',
  },
  exfoliant: {
    chip: 'bg-orange-50 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300',
    dot: 'bg-orange-400',
    labelKey: 'cosmeticBag.cards.eveningKind.exfoliant',
  },
  support: {
    chip: 'bg-status-good-light text-status-good',
    dot: 'bg-green-400',
    labelKey: 'cosmeticBag.cards.eveningKind.support',
  },
  rest: {
    chip: 'bg-surface-secondary text-text-secondary',
    dot: 'bg-text-tertiary',
    labelKey: 'cosmeticBag.cards.eveningKind.rest',
  },
  brightening: {
    chip: 'bg-status-warning-light text-status-warning',
    dot: 'bg-amber-400',
    labelKey: 'cosmeticBag.cards.eveningKind.brightening',
  },
  hydrating: {
    chip: 'bg-status-info-light text-status-info',
    dot: 'bg-sky-400',
    labelKey: 'cosmeticBag.cards.eveningKind.hydrating',
  },
};

/* Короткие читаемые подписи вечеров для компактной ленты дней. */
const EVENING_SHORT_KEYS: Record<WeeklyDayPlan['eveningKind'], string> = {
  retinoid: 'cosmeticBag.eveningKindShort.retinoid',
  exfoliant: 'cosmeticBag.eveningKindShort.exfoliant',
  support: 'cosmeticBag.eveningKindShort.support',
  rest: 'cosmeticBag.eveningKindShort.rest',
  brightening: 'cosmeticBag.eveningKindShort.brightening',
  hydrating: 'cosmeticBag.eveningKindShort.hydrating',
};

/**
 * «План на неделю». Календарь виден сразу, но до «Разобрать косметичку»
 * внутри дисклеймер, а не выдуманная неделя. После разбора неделя собирается
 * из своих средств; вечер любого дня можно поправить вручную (onEditDay) —
 * генератор правку не затирает. Недели одинаковые, поэтому стрелок нет.
 */
export function WeeklyPlan({
  plan,
  bag,
  language,
  selectedDayIdx,
  onSelectDay,
  goals,
  locked,
  onEditDay,
}: WeeklyPlanProps) {
  const { t } = useTranslation(language);
  const [open, setOpen] = useState(false);

  const typesById = useMemo(() => new Map(bag.map((i) => [i.id, i.productType])), [bag]);

  const schedule = plan.weekly;
  if (!schedule || schedule.length === 0) return null;

  const namesById = new Map(bag.map((i) => [i.id, i.name]));
  const nameOf = (id: string) => namesById.get(id) ?? '';

  const todayIdx = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1; // Mon=0, Sun=6
  const displayIdx = selectedDayIdx ?? todayIdx;
  const displayDay = schedule[displayIdx] ?? schedule[0];
  const displayStyle = EVENING_STYLES[displayDay.eveningKind] ?? EVENING_STYLES.rest;

  const restDayCount = schedule.filter((d) => d.restDay).length;

  const labelFor = (kind: WeeklyDayPlan['eveningKind']) =>
    String(t(EVENING_STYLES[kind]?.labelKey ?? EVENING_STYLES.rest.labelKey));
  const noteFor = (day: WeeklyDayPlan) => (day.note ? resolvePlanText(t, day.note) : '');

  // Семантика цветов простая и стабильная: цвет = hero-актив вечера.
  const antiAgeGap =
    !locked &&
    (goals ?? []).includes('antiaging') &&
    !schedule.some((d) => d.eveningKind === 'retinoid');

  /* AM/PM detail as an application ladder: number + type + name. */
  const renderPhaseDetail = (ids: string[], phase: 'am' | 'pm') => {
    const icon =
      phase === 'am' ? (
        <Sun size={14} className="text-amber-500" />
      ) : (
        <Moon size={14} className="text-indigo-500" />
      );
    const label = phase === 'am' ? t('cosmeticBag.weeklyPlanAm') : t('cosmeticBag.weeklyPlanPm');
    const pillCls =
      phase === 'am'
        ? 'bg-status-warning-light text-status-warning border border-status-warning-border'
        : 'bg-indigo-50 text-indigo-800 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-200 dark:border-indigo-800/60';
    // Склоняем «шаг/шага/шагов» по числу вместо жёсткого «{{count}} шагов»
    // (пользователь видел «2 шагов», «1 шагов»). EN-формы ['step','steps','steps'].
    const stepForms = t('cosmeticBag.weeklyStepCountForms') as unknown as [string, string, string];
    const stepCount =
      Array.isArray(stepForms) && stepForms.length === 3
        ? `${ids.length} ${ruCountForm(ids.length, stepForms)}`
        : String(t('cosmeticBag.weeklyStepCount')).replace('{{count}}', String(ids.length));

    if (ids.length === 0) {
      return (
        <div>
          <div className="mb-2 flex items-center gap-2">
            {icon}
            <span className="text-text-primary text-[13px] font-semibold">{label}</span>
            <span className="text-text-tertiary text-[10px]">· {stepCount}</span>
          </div>
          <p className="text-text-tertiary text-[12px] italic">
            {t('cosmeticBag.weeklyPlanNoProducts')}
          </p>
        </div>
      );
    }
    return (
      <div>
        <div className="mb-2 flex items-center gap-2">
          {icon}
          <span className="text-text-primary text-[13px] font-semibold">{label}</span>
          <span className="text-text-tertiary text-[10px]">· {stepCount}</span>
        </div>
        <div className="space-y-1">
          {ids.map((id, i) => {
            const pType = typesById.get(id);
            return (
              <div
                key={`${id}-${i}`}
                className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${pillCls}`}
              >
                <span className="bg-surface/80 text-text-primary flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold">
                  {i + 1}
                </span>
                <span className="min-w-0 text-[12px]">
                  <span className="font-semibold">{nameOf(id)}</span>
                  {pType && <span className="opacity-60"> · {getProductTypeLabel(t, pType)}</span>}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      className="border-border-main bg-surface mx-4 mt-3 overflow-hidden rounded-xl border"
      data-testid="weekly-plan"
    >
      {/* ── Collapsed header ── */}
      <div className="flex items-center gap-1 pr-2">
        <button
          onClick={() => !locked && setOpen(!open)}
          className="hover:bg-surface-secondary flex min-w-0 flex-1 items-center gap-3 px-4 py-3 transition-colors"
        >
          <Calendar size={18} className="text-primary shrink-0" />
          <div className="min-w-0 flex-1 text-left">
            <p className="text-text-primary text-[14px] font-semibold">
              {t('cosmeticBag.cards.weekTitle')}
            </p>
            <div className="mt-0.5 flex items-center gap-2">
              {!locked && (
                <p className="text-text-secondary text-[12px]">
                  {String(
                    t(
                      selectedDayIdx != null
                        ? 'cosmeticBag.weeklyPlanSelected'
                        : 'cosmeticBag.weeklyPlanToday',
                    ),
                  ).replace('{{day}}', String(t(displayDay.dayKey)))}
                </p>
              )}
              {restDayCount > 0 && !locked && (
                <span className="bg-surface-secondary text-text-secondary rounded-full px-1.5 py-0.5 text-[10px] font-medium">
                  {String(t('cosmeticBag.weeklyRestDays')).replace(
                    '{{count}}',
                    String(restDayCount),
                  )}
                </span>
              )}
            </div>
          </div>
          {!locked &&
            (open ? (
              <ChevronUp size={16} className="text-text-tertiary shrink-0" />
            ) : (
              <ChevronDown size={16} className="text-text-tertiary shrink-0" />
            ))}
        </button>
      </div>

      {/* ── До разбора — дисклеймер, а не выдуманная неделя ── */}
      {locked && (
        <div className="px-4 pb-4">
          <div className="border-status-info/30 bg-status-info-light flex items-start gap-2.5 rounded-xl border p-3">
            <AlertCircle size={15} className="text-status-info mt-0.5 shrink-0" />
            <p className="text-status-info text-[12px] leading-relaxed">
              {t('cosmeticBag.weeklyLocked')}
            </p>
          </div>
        </div>
      )}

      {/* ── Пробел анти-эйдж цели: ретинола нет в косметичке ── */}
      {antiAgeGap && (
        <div className="mx-4 mb-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-[12px] leading-relaxed text-violet-900 dark:border-violet-800/60 dark:bg-violet-950/50 dark:text-violet-200">
          {t('cosmeticBag.weeklyAntiAgeGap')}
        </div>
      )}

      {/* ── Compact 7-day strip with readable evening labels ── */}
      {!locked && !open && (
        <div className="px-4 pb-3">
          <div className="flex items-center gap-1.5">
            {schedule.map((day, idx) => {
              const style = EVENING_STYLES[day.eveningKind] ?? EVENING_STYLES.rest;
              const isToday = idx === todayIdx;
              const isSelected = selectedDayIdx === idx;
              return (
                <button
                  key={day.dayKey}
                  type="button"
                  onClick={onSelectDay ? () => onSelectDay(idx) : () => setOpen(true)}
                  className={`flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium transition-all ${
                    isSelected
                      ? 'bg-primary text-text-on-primary'
                      : isToday
                        ? 'bg-primary/10 text-primary ring-primary/30 ring-1'
                        : day.restDay
                          ? 'bg-background text-text-tertiary'
                          : 'bg-surface-secondary text-text-secondary'
                  } ${onSelectDay ? 'hover:ring-primary/30 cursor-pointer hover:ring-1' : 'cursor-pointer'}`}
                  title={day.note ? noteFor(day) : labelFor(day.eveningKind)}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${isSelected ? 'bg-text-on-primary' : style.dot}`}
                  />
                  <span>{String(t(day.dayKey))}</span>
                  <span
                    className={`text-[8px] leading-none font-semibold ${
                      isSelected
                        ? 'text-text-on-primary'
                        : day.restDay
                          ? 'text-text-tertiary'
                          : 'text-text-secondary'
                    }`}
                  >
                    {String(t(EVENING_SHORT_KEYS[day.eveningKind]))}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Expanded detail ── */}
      {!locked && open && (
        <div className="border-border-main border-t px-4 pb-4">
          {/* Detail for the displayed day (today, or the selected day) */}
          <div className="space-y-3 pt-3">
            <div className="mb-1 flex items-center gap-2">
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${displayStyle.chip}`}
              >
                {labelFor(displayDay.eveningKind)}
              </span>
            </div>

            {renderPhaseDetail(displayDay.am, 'am')}
            {renderPhaseDetail(displayDay.pm, 'pm')}

            {displayDay.note && (
              <p className="text-text-secondary bg-surface-secondary rounded-lg p-2.5 text-[12px] leading-relaxed">
                {noteFor(displayDay)}
              </p>
            )}

            {/* Ручная правка вечера: генератор эту правку не затирает. */}
            {onEditDay && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-text-tertiary text-[11px] font-semibold">
                  {t('cosmeticBag.weeklyEditEvening')}
                </span>
                {(Object.keys(EVENING_STYLES) as WeeklyDayPlan['eveningKind'][]).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    data-testid={`weekly-edit-${kind}`}
                    onClick={() => onEditDay(displayIdx, kind)}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition-all ${
                      displayDay.eveningKind === kind
                        ? `${EVENING_STYLES[kind].chip} ring-1 ring-current`
                        : 'bg-surface-secondary text-text-tertiary hover:text-text-secondary'
                    }`}
                  >
                    {String(t(EVENING_SHORT_KEYS[kind]))}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Weekly grid — days with readable labels, no meaningless arrows */}
          <div className="border-border-light mt-4 border-t pt-3">
            <p className="text-text-tertiary mb-2 text-[11px] font-semibold tracking-wide uppercase">
              {t('cosmeticBag.weeklyPlanWeek')}
            </p>
            <div className="grid grid-cols-7 gap-1">
              {schedule.map((day, idx) => {
                const isSelected = selectedDayIdx === idx;
                const isToday = idx === todayIdx && !isSelected;
                const style = EVENING_STYLES[day.eveningKind] ?? EVENING_STYLES.rest;
                return (
                  <button
                    key={day.dayKey}
                    type="button"
                    data-testid={`weekly-day-${idx}`}
                    aria-label={`${String(t(day.dayKey))}: ${labelFor(day.eveningKind)}`}
                    aria-pressed={onSelectDay ? isSelected : undefined}
                    onClick={onSelectDay ? () => onSelectDay(idx) : undefined}
                    className={`rounded-lg py-2 text-center text-[11px] font-medium transition-colors ${
                      isSelected
                        ? 'bg-primary text-text-on-primary'
                        : isToday
                          ? onSelectDay
                            ? 'bg-primary/10 text-primary ring-primary/40 ring-1'
                            : 'bg-primary text-text-on-primary'
                          : day.restDay
                            ? 'bg-background text-text-tertiary'
                            : 'bg-surface-secondary text-text-secondary'
                    } ${onSelectDay ? 'hover:ring-primary/40 hover:ring-1' : 'cursor-default'}`}
                    title={day.note ? noteFor(day) : labelFor(day.eveningKind)}
                  >
                    <span
                      className={`mx-auto mb-0.5 block h-1.5 w-1.5 rounded-full ${isSelected ? 'bg-text-on-primary' : style.dot}`}
                    />
                    {String(t(day.dayKey))}
                    <span
                      className={`block text-[8px] leading-tight font-semibold ${
                        isSelected ? 'text-text-on-primary' : 'opacity-70'
                      }`}
                    >
                      {String(t(EVENING_SHORT_KEYS[day.eveningKind]))}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(Object.keys(EVENING_STYLES) as WeeklyDayPlan['eveningKind'][]).map((kind) => (
                <span
                  key={kind}
                  className={`rounded-full px-2 py-0.5 text-[10px] ${EVENING_STYLES[kind].chip}`}
                >
                  {labelFor(kind)}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
