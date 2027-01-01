import { useMemo, useState, type ReactNode } from 'react';
import { clsx } from 'clsx';
import { ArrowRight, Check, ChevronDown, Moon, Sun, Target } from 'lucide-react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import type { CosmeticBagItem, CosmeticGoal } from '../../types';
import { classifyItem } from '../../services/routine';
import type { PlanSlot, RoutinePlan, UvInput, WeeklyDayPlan } from '../../services/routine';
import {
  careDay,
  careGaps,
  dateKey,
  heldBack,
  otherNotes,
  uvLevel,
  weekDates,
  weekIndex,
  type HeldBack,
  type Phase,
} from '../../services/care/careDay';
import { labelChecks, useCareLog } from '../../services/care/careLog';
import { getProductTypeLabel } from '../../utils/translationUtils';
import { PlanMessages } from '../routine';
import { translateActiveTag, translateGoal } from '../routine/planUtils';
import { CheckMark, SectionTitle, Segmented } from '../ui';
import { TILE } from '../ui/tiles';
import { CareProduct, ItemPhoto } from './CareProduct';
import { EveningSheet } from './EveningSheet';

const EVENING_DOT: Record<WeeklyDayPlan['eveningKind'], string> = {
  retinoid: 'bg-evening',
  exfoliant: 'bg-morning',
  brightening: 'bg-status-warning',
  hydrating: 'bg-status-info',
  support: 'bg-primary',
  rest: 'bg-border-main',
};

export interface CareTodayProps {
  plan: RoutinePlan;
  uv: UvInput | null;
  items: CosmeticBagItem[];
  goals: CosmeticGoal[];
  onBuild: () => void;
  onOpen: (item: CosmeticBagItem) => void;
  onFind: (slot: PlanSlot) => void;
  onReplace: (item: CosmeticBagItem) => void;
  onFixAllergy: () => void;
  onEditDay: (dayIdx: number, kind: WeeklyDayPlan['eveningKind']) => void;
  /** Открыть сразу утро или вечер: так приходят с островка на главной. */
  initialPhase?: Phase;
  /** Место для строки о сочетаниях: её считает экран. */
  children?: ReactNode;
}

export function CareToday({
  plan,
  uv,
  items,
  goals,
  onBuild,
  onOpen,
  onFind,
  onReplace,
  onFixAllergy,
  onEditDay,
  initialPhase,
  children,
}: CareTodayProps) {
  const language = useAppStore((s) => s.profile.language);
  const allergies = useAppStore((s) => s.profile.allergies);
  const pregnancy = useAppStore((s) => Boolean(s.profile.pregnancy));
  const addToast = useAppStore((s) => s.addToast);
  const moveItemTimeOfDay = useAppStore((s) => s.moveItemTimeOfDay);
  const { t } = useTranslation(language);
  const { days, toggleStep, confirmLabel } = useCareLog();
  const now = new Date();
  const todayKey = dateKey(now);
  const week = useMemo(() => weekDates(new Date()), [todayKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const todayIdx = weekIndex(now);
  const [dayIdx, setDayIdx] = useState(todayIdx);
  // После пяти вечера человек открывает раздел ради вечерних шагов.
  const [phase, setPhase] = useState<Phase>(
    () => initialPhase ?? (now.getHours() >= 17 ? 'pm' : 'am'),
  );
  const [notesOpen, setNotesOpen] = useState(false);
  const [eveningOpen, setEveningOpen] = useState(false);

  const held = useMemo(() => heldBack(plan, items), [plan, items]);
  const known = useMemo(() => new Set(items.map(({ id }) => id)), [items]);
  const unchecked = held.filter(({ why }) => why === 'label');
  const stopped = held.filter(({ why }) => why !== 'label');
  const { steps, occasional, extra } = useMemo(
    () => careDay({ plan, items, goals, dayIdx, phase, held }),
    [plan, items, goals, dayIdx, phase, held],
  );
  const gaps = goals.length > 0 ? careGaps(plan, phase, held) : [];
  const allNotes = otherNotes(plan);
  // Критичное видно сразу: свёрнутый список человек может и не открыть.
  const urgent = allNotes.filter(({ severity }) => severity === 'critical');
  const notes = allNotes.filter(({ severity }) => severity !== 'critical');
  const isToday = dayIdx === todayIdx;
  const done = days[dateKey(week[dayIdx])]?.[phase] ?? [];
  const doneCount = steps.filter(({ id }) => done.includes(id)).length;
  const evening = plan.weekly[dayIdx]?.eveningKind;

  const heldText = ({ why, message }: HeldBack): string => {
    const params = message.params ?? {};
    const actives = String(params.actives ?? '')
      .split(', ')
      .map((tag) => translateActiveTag(t, tag))
      .join(', ');
    return t(`care.held.${why}`, {
      ...params,
      actives,
    });
  };

  return (
    <div className="space-y-7" data-testid="bag-today-tab">
      <button
        type="button"
        data-testid="cosmetic-bag-wizard"
        onClick={onBuild}
        className={clsx(
          'flex w-full items-center gap-3 rounded-3xl p-4 text-left',
          goals.length > 0 ? TILE.sage : TILE.sand,
        )}
      >
        <Target size={22} aria-hidden className="text-primary shrink-0" />
        <span
          className="min-w-0 flex-1"
          data-testid={goals.length === 0 ? 'bag-no-goals' : undefined}
        >
          <span className="text-text-primary block text-[16px] leading-snug font-semibold">
            {goals.length > 0
              ? t('care.goalTitle', {
                  goals: goals.map((goal) => translateGoal(t, goal).toLowerCase()).join(', '),
                })
              : t('care.noGoalTitle')}
          </span>
          <span className="text-text-secondary mt-0.5 block text-[13px] leading-snug">
            {t(goals.length > 0 ? 'care.goalHint' : 'care.noGoalHint')}
          </span>
        </span>
        <ArrowRight size={18} aria-hidden className="text-text-secondary shrink-0" />
      </button>

      <section className="space-y-4">
        <div
          className="grid grid-cols-7 gap-1"
          role="group"
          aria-label={t('care.week')}
          data-testid="care-week"
        >
          {week.map((date, idx) => {
            const day = plan.weekly[idx];
            const selected = idx === dayIdx;
            const log = days[dateKey(date)];
            // Чужие и удалённые средства отметкой дня не считаем.
            const active = [...(log?.am ?? []), ...(log?.pm ?? [])].some((id) => known.has(id));
            return (
              <button
                key={idx}
                type="button"
                data-testid={`weekly-day-${idx}`}
                aria-pressed={selected}
                aria-label={`${date.toLocaleDateString(language === 'en' ? 'en-US' : 'ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })}${idx === todayIdx ? `, ${t('care.today')}` : ''}`}
                onClick={() => setDayIdx(idx)}
                className={clsx(
                  'flex flex-col items-center gap-1 rounded-2xl border py-2',
                  selected
                    ? 'bg-surface border-primary'
                    : idx === todayIdx
                      ? 'border-border-main'
                      : 'border-transparent',
                )}
              >
                <span className="text-text-tertiary text-[12px]">{day ? t(day.dayKey) : ''}</span>
                <span
                  className={clsx(
                    'metric-value flex h-8 w-8 items-center justify-center rounded-full text-[15px] font-semibold',
                    active ? 'bg-primary text-text-on-primary' : 'text-text-primary',
                  )}
                >
                  {active ? <Check size={16} strokeWidth={3} aria-hidden /> : date.getDate()}
                </span>
                <span
                  aria-hidden
                  className={clsx(
                    'h-1.5 w-1.5 rounded-full',
                    goals.length > 0 && day ? EVENING_DOT[day.eveningKind] : 'bg-transparent',
                  )}
                />
              </button>
            );
          })}
        </div>

        {isToday && uv && <SunToday uv={uv} />}

        <PlanMessages messages={urgent} lang={language} />

        <Segmented
          label={t('care.phase')}
          value={phase}
          onChange={setPhase}
          accent={phase === 'am' ? 'morning' : 'evening'}
          options={[
            { id: 'am', label: t('care.morning'), icon: Sun, testId: 'care-phase-am' },
            { id: 'pm', label: t('care.evening'), icon: Moon, testId: 'care-phase-pm' },
          ]}
        />

        {(steps.length > 0 || (phase === 'pm' && goals.length > 0 && evening)) && (
          <div className="flex min-h-8 items-center justify-between gap-3">
            <p className="text-text-secondary text-[14px]" data-testid="bag-today-progress">
              {phase === 'pm' && goals.length > 0 && evening && (
                <>
                  {t(`cosmeticBag.cards.eveningKind.${evening}`)}{' '}
                  <button
                    type="button"
                    data-testid="care-evening-change"
                    onClick={() => setEveningOpen(true)}
                    className="text-primary min-h-8 font-semibold"
                  >
                    {t('care.changeEvening')}
                  </button>
                </>
              )}
            </p>
            {isToday && steps.length > 0 && (
              <p
                className="text-text-primary shrink-0 text-[14px] font-semibold"
                aria-live="polite"
              >
                {doneCount === steps.length
                  ? t('care.allDone')
                  : t('care.done', { done: doneCount, total: steps.length })}
              </p>
            )}
          </div>
        )}

        {steps.length > 0 ? (
          <ol className="space-y-3">
            {steps.map((item, index) => {
              const checked = done.includes(item.id);
              return (
                <li key={item.id} data-testid="care-step">
                  <p className="text-text-secondary mb-1.5 flex items-center gap-2 text-[14px] font-medium">
                    <span className="bg-surface-secondary text-text-primary metric-value flex h-6 w-6 items-center justify-center rounded-full text-[13px] font-semibold">
                      {index + 1}
                    </span>
                    {getProductTypeLabel(t, item.productType)}
                  </p>
                  <CareProduct
                    item={item}
                    onOpen={onOpen}
                    faded={checked}
                    trailing={
                      isToday && (
                        <button
                          type="button"
                          data-testid="care-step-check"
                          aria-pressed={checked}
                          aria-label={t(checked ? 'care.unmarkDone' : 'care.markDone', {
                            name: item.name,
                          })}
                          onClick={() => toggleStep(todayKey, phase, item.id)}
                          className="-m-2 flex h-12 w-12 shrink-0 items-center justify-center"
                        >
                          <CheckMark on={checked} />
                        </button>
                      )
                    }
                  />
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="border-border-main rounded-3xl border border-dashed px-5 py-6 text-center">
            <p className="text-text-primary text-[16px] font-semibold">
              {t(
                held.length > 0
                  ? 'care.emptyWaiting'
                  : phase === 'am'
                    ? 'care.emptyPhaseAm'
                    : 'care.emptyPhasePm',
              )}
            </p>
            <p className="text-text-secondary mt-1 text-[14px] leading-snug">
              {t(held.length > 0 ? 'care.emptyWaitingHint' : 'care.emptyPhaseHint')}
            </p>
          </div>
        )}
      </section>

      {occasional.length > 0 && (
        <section className="space-y-3" data-testid="care-occasional">
          <SectionTitle hint={t('care.occasionalHint')}>{t('care.occasionalTitle')}</SectionTitle>
          {occasional.map((item) => (
            <CareProduct key={item.id} item={item} onOpen={onOpen} />
          ))}
        </section>
      )}

      {unchecked.length > 0 && (
        <section className={clsx('rounded-3xl p-4', TILE.sand)} data-testid="care-held-label">
          <h2 className="text-text-primary font-serif text-[21px] font-bold">
            {t('care.labelTitle')}
          </h2>
          <p className="text-text-secondary mt-1 text-[14px] leading-snug">
            {t('care.labelHint', {
              allergies: [...(allergies ?? []), ...(pregnancy ? [t('care.retinoids')] : [])].join(
                ', ',
              ),
            })}
          </p>
          <ul className="mt-3 space-y-2">
            {unchecked.map(({ item }) => (
              <li key={item.id} className="bg-surface flex items-center gap-3 rounded-2xl p-2">
                <button
                  type="button"
                  data-no-press
                  aria-label={t('care.open', { name: item.name })}
                  onClick={() => onOpen(item)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <ItemPhoto item={item} />
                  <span className="text-text-primary line-clamp-2 text-[14px] leading-snug font-medium">
                    {item.name}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="care-held-action-label"
                  aria-label={t('care.labelOkAria', { name: item.name })}
                  onClick={() => {
                    confirmLabel(item.id, labelChecks(allergies, pregnancy));
                    addToast(t('care.labelOkToast', { name: item.name }), 'success');
                  }}
                  className="bg-primary-soft text-primary min-h-11 shrink-0 rounded-full px-4 text-[14px] font-semibold"
                >
                  {t('care.labelOk')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {stopped.length > 0 && (
        <section className="space-y-3" data-testid="care-held">
          <SectionTitle>{t('care.heldTitle')}</SectionTitle>
          {stopped.map((entry) => (
            <CareProduct key={entry.item.id} item={entry.item} onOpen={onOpen} plain>
              <p
                className="text-text-primary text-[14px] leading-snug"
                data-testid={`care-held-${entry.why}`}
              >
                {heldText(entry)}
              </p>
              <button
                type="button"
                data-testid={`care-held-action-${entry.why}`}
                onClick={() => (entry.why === 'entry' ? onFixAllergy() : onReplace(entry.item))}
                className="bg-primary-soft text-primary mt-2.5 min-h-11 rounded-full px-4 text-[14px] font-semibold"
              >
                {t(entry.why === 'entry' ? 'care.fixAllergy' : 'care.findOther')}
              </button>
            </CareProduct>
          ))}
        </section>
      )}

      {gaps.length > 0 && (
        <section className="space-y-3" data-testid="care-gaps">
          <SectionTitle hint={t('care.gapsHint')}>{t('care.gapsTitle')}</SectionTitle>
          <div className="bg-surface border-border-main divide-border-light divide-y rounded-3xl border">
            {gaps.map((slot) => (
              <div key={slot.slotKey} className="flex items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="text-text-primary block text-[15px] font-medium">
                    {getProductTypeLabel(t, slot.missingSlot!.type)}
                  </span>
                  {slot.missingSlot!.wantedActives.length > 0 && (
                    <span className="text-text-secondary block text-[13px] leading-snug">
                      {slot
                        .missingSlot!.wantedActives.map((tag) => translateActiveTag(t, tag))
                        .join(', ')}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  data-testid="plan-slot-missing-match"
                  onClick={() => onFind(slot)}
                  className="bg-primary-soft text-primary min-h-11 shrink-0 rounded-full px-4 text-[14px] font-semibold"
                >
                  {t('care.find')}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {extra.length > 0 && (
        <section className="space-y-3">
          <SectionTitle hint={t('care.extraHint')}>{t('care.extraTitle')}</SectionTitle>
          {extra.map((item) => (
            <CareProduct key={item.id} item={item} onOpen={onOpen}>
              {phase === 'am' && classifyItem(item).includes('retinoid') && (
                <>
                  <p className="text-text-primary text-[14px] leading-snug">
                    {t('care.retinolTitle')}
                  </p>
                  <button
                    type="button"
                    data-testid="care-to-evening"
                    onClick={() => moveItemTimeOfDay(item.id, 'pm')}
                    className="bg-primary-soft text-primary mt-2.5 min-h-11 rounded-full px-4 text-[14px] font-semibold"
                  >
                    {t('care.toEvening')}
                  </button>
                </>
              )}
            </CareProduct>
          ))}
        </section>
      )}

      {children}

      {notes.length > 0 && (
        <section data-testid="bag-today-nuances">
          <button
            type="button"
            data-no-press
            aria-expanded={notesOpen}
            onClick={() => setNotesOpen((open) => !open)}
            className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
          >
            <span className="text-text-primary font-serif text-[21px] font-bold">
              {t('care.notesTitle')}
              <span className="text-text-tertiary font-sans text-[15px] font-normal">
                {' '}
                {notes.length}
              </span>
            </span>
            <ChevronDown
              size={20}
              aria-hidden
              className={clsx('text-text-tertiary', notesOpen && 'rotate-180')}
            />
          </button>
          {notesOpen && (
            <div className="mt-2">
              <PlanMessages messages={notes} lang={language} />
            </div>
          )}
        </section>
      )}

      {eveningOpen && evening && (
        <EveningSheet
          value={evening}
          onClose={() => setEveningOpen(false)}
          onChange={(kind) => {
            onEditDay(dayIdx, kind);
            setEveningOpen(false);
          }}
        />
      )}
    </div>
  );
}

function SunToday({ uv }: { uv: UvInput }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const level = uvLevel(uv.value);
  return (
    <div
      className="bg-surface border-border-main rounded-3xl border px-4 py-3"
      data-testid="care-sun"
    >
      <p className="flex items-baseline justify-between gap-3">
        <span className="text-text-primary text-[15px] font-semibold">
          {t('care.uvTitle')}: {t(`care.uv.${level}.name`)}
        </span>
        <span className="text-text-secondary metric-value text-[13px]">
          UV {Math.round(uv.value)}
        </span>
      </p>
      <span
        aria-hidden
        className="relative mt-2.5 block h-1.5 rounded-full bg-[linear-gradient(90deg,#6faa63,#e6c04a_35%,#e2873f_58%,#cf4c43_78%,#8a5bb0)]"
      >
        <span
          className="bg-text-primary border-surface absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
          style={{ left: `${Math.min(97, Math.max(3, (uv.value / 11) * 100))}%` }}
        />
      </span>
      <p className="text-text-secondary mt-2.5 text-[13px] leading-snug">
        {t(`care.uv.${level}.hint`)}
        {uv.estimated && ` · ${t('care.uvEstimate')}`}
      </p>
    </div>
  );
}
