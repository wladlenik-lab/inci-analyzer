import { useState } from 'react';
import { clsx } from 'clsx';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Flame,
  Moon,
  Plus,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { useCareSummary, type CareSummary, type PhaseSummary } from '../../hooks/useCareSummary';
import { useFullLabels } from '../../hooks/useFullLabels';
import { useTranslation } from '../../i18n';
import { dateKey, weekIndex, type Phase } from '../../services/care/careDay';
import { useCareLog } from '../../services/care/careLog';
import { useAppStore } from '../../store';
import type { CosmeticBagItem } from '../../types';
import { countForm } from '../../utils/ruCount';
import { getProductTypeLabel } from '../../utils/translationUtils';
import { CareArt } from './CareArt';
import { ItemPhoto } from './CareProduct';

const ICON: Record<Phase, LucideIcon> = { am: Sun, pm: Moon };
const LABEL: Record<Phase, string> = { am: 'care.morning', pm: 'care.evening' };
const TINT: Record<Phase, string> = { am: 'text-morning', pm: 'text-evening' };
const DAYS = ['dayMon', 'dayTue', 'dayWed', 'dayThu', 'dayFri', 'daySat', 'daySun'] as const;
const SKY = 'from-tile-sand to-tile-lilac bg-linear-to-r';

/** После пяти вечера к месту вечерние шаги. */
const phaseNow = (): Phase => (new Date().getHours() >= 17 ? 'pm' : 'am');
const care = (phase: Phase) => `/cosmeticbag?time=${phase}`;

/**
 * Уход на главной. Развёрнутый отмечает шаги, не уходя с экрана; свёрнутый — одна строка
 * на том же месте. Как удобнее, решает человек, и приложение это помнит.
 */
export function CareIsland() {
  const open = useAppStore((s) => s.profile.homeCare !== false);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const summary = useCareSummary();
  useFullLabels();
  const set = (homeCare: boolean) => updateProfile({ homeCare });
  return open ? (
    <Opened summary={summary} onToggle={() => set(false)} />
  ) : (
    <Strip summary={summary} onToggle={() => set(true)} />
  );
}

interface ViewProps {
  summary: CareSummary;
  onToggle: () => void;
}

function Strip({ summary, onToggle }: ViewProps) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const navigate = useNavigate();
  const phase = phaseNow();
  const { steps, done } = summary[phase];
  const Icon = ICON[phase];
  const total = steps.length;
  return (
    <section
      data-testid="care-island"
      data-open="false"
      aria-label={String(t('care.title'))}
      className={clsx('flex h-13 items-center rounded-full pr-1', SKY)}
    >
      <button
        type="button"
        data-testid="care-strip"
        onClick={() => navigate(summary.empty ? '/cosmeticbag' : care(phase))}
        className="flex h-full min-w-0 flex-1 items-center gap-2.5 pl-4 text-left"
      >
        <Icon size={18} aria-hidden className={TINT[phase]} />
        <span className="text-text-primary truncate text-[15px] font-semibold">
          {t('care.title')}
        </span>
        {total > 0 && (
          <span className="text-text-secondary metric-value ml-auto flex items-center gap-1 text-[14px]">
            {done === total ? (
              <Check size={17} strokeWidth={3} className="text-status-good" aria-hidden />
            ) : (
              t('care.island.progress', { done, total })
            )}
          </span>
        )}
      </button>
      <ToggleButton open={false} onToggle={onToggle} />
    </section>
  );
}

function ToggleButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const label = String(t(open ? 'care.island.collapse' : 'care.island.expand'));
  const Arrow = open ? ChevronUp : ChevronDown;
  return (
    <button
      type="button"
      data-testid="care-island-toggle"
      aria-expanded={open}
      aria-label={label}
      title={label}
      onClick={onToggle}
      className="text-text-secondary flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
    >
      <Arrow size={20} aria-hidden />
    </button>
  );
}

function Opened({ summary, onToggle }: ViewProps) {
  const { t, lang } = useTranslation(useAppStore((s) => s.profile.language));
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>(phaseNow);
  const { empty, week, streak } = summary;

  return (
    <section
      data-testid="care-island"
      data-open="true"
      aria-label={String(t('care.title'))}
      className={clsx('animate-in fade-in rounded-[28px] p-3 duration-200', SKY)}
    >
      <div className="flex items-center gap-2 pl-2">
        <h2 className="text-text-primary font-serif text-[20px] font-bold">{t('care.title')}</h2>
        {streak > 1 && (
          <span
            data-testid="care-streak"
            className="bg-surface/70 text-morning flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] leading-none font-semibold"
          >
            <Flame size={14} aria-hidden />
            {streak}{' '}
            {countForm(
              streak,
              t('care.island.streakForms') as unknown as [string, string, string],
              lang,
            )}
          </span>
        )}
        <span className="ml-auto">
          <ToggleButton open onToggle={onToggle} />
        </span>
      </div>

      {empty ? (
        <button
          type="button"
          data-testid="care-island-empty"
          onClick={() => navigate('/cosmeticbag')}
          className="flex w-full items-center gap-3 rounded-[20px] px-2 pb-2 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="text-text-secondary block text-[14px] leading-snug">
              {t('care.island.emptyText')}
            </span>
            <span className="text-primary mt-2 inline-flex items-center gap-1.5 text-[14px] font-semibold">
              {t('care.island.emptyAction')}
              <ArrowRight size={16} aria-hidden />
            </span>
          </span>
          <CareArt className="w-28 shrink-0" />
        </button>
      ) : (
        <>
          <div role="tablist" className="mt-1.5 grid grid-cols-2 gap-2">
            {(['am', 'pm'] as const).map((id) => (
              <PhaseTab
                key={id}
                phase={id}
                summary={summary[id]}
                selected={id === phase}
                onSelect={() => setPhase(id)}
              />
            ))}
          </div>
          <Steps phase={phase} summary={summary[phase]} />
          <div className="mt-3 flex items-center justify-between gap-3 pl-2">
            <span
              role="img"
              aria-label={`${t('care.island.week')}: ${week.filter(Boolean).length}`}
              className="flex gap-1"
              data-testid="care-island-week"
            >
              {DAYS.map((day, i) => (
                <span
                  key={day}
                  className={clsx(
                    'flex h-6 w-6 items-center justify-center rounded-full text-[11px] leading-none font-semibold',
                    week[i]
                      ? 'bg-primary text-text-on-primary'
                      : 'bg-surface/70 text-text-secondary',
                    i === weekIndex(new Date()) && 'ring-primary ring-[1.5px]',
                  )}
                >
                  {String(t(`cosmeticBag.${day}`)).charAt(0)}
                </span>
              ))}
            </span>
            <button
              type="button"
              data-testid="care-island-open"
              onClick={() => navigate(care(phase))}
              className="text-primary flex min-h-11 items-center gap-1.5 px-2 text-[14px] font-semibold"
            >
              {t('care.island.open')}
              <ArrowRight size={16} aria-hidden />
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function PhaseTab({
  phase,
  summary: { steps, done },
  selected,
  onSelect,
}: {
  phase: Phase;
  summary: PhaseSummary;
  selected: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const Icon = ICON[phase];
  const total = steps.length;
  const part = total === 0 ? 0 : done / total;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      data-testid={`care-island-${phase}`}
      onClick={onSelect}
      className={clsx(
        'relative flex min-h-13 items-center gap-2 overflow-hidden rounded-2xl px-3.5',
        selected ? 'bg-surface shadow-sm' : 'bg-surface/40',
      )}
    >
      <Icon size={18} aria-hidden className={TINT[phase]} />
      <span className="text-text-primary text-[15px] font-semibold">{t(LABEL[phase])}</span>
      <span className="text-text-secondary metric-value ml-auto text-[14px]">
        {total > 0 && done === total ? (
          <Check size={17} strokeWidth={3} className="text-status-good" aria-hidden />
        ) : (
          `${done}/${total}`
        )}
      </span>
      <span
        aria-hidden
        className="bg-primary absolute bottom-0 left-0 h-[3px] rounded-full transition-[width]"
        style={{ width: `${part * 100}%` }}
      />
    </button>
  );
}

/** Шаги по порядку нанесения: тап по фото отмечает шаг сделанным. */
function Steps({ phase, summary: { steps, marked } }: { phase: Phase; summary: PhaseSummary }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const navigate = useNavigate();
  const toggleStep = useCareLog((s) => s.toggleStep);

  const step = (item: CosmeticBagItem) => {
    const on = marked.has(item.id);
    return (
      <li key={item.id} className="w-17 shrink-0">
        <button
          type="button"
          data-testid="care-island-step"
          aria-pressed={on}
          aria-label={String(t(on ? 'care.unmarkDone' : 'care.markDone', { name: item.name }))}
          onClick={() => toggleStep(dateKey(new Date()), phase, item.id)}
          className="flex w-full flex-col items-center gap-1.5"
        >
          <span className="relative">
            <span
              className={clsx(
                'block h-14 w-14 overflow-hidden rounded-full border-2 bg-white [&>span]:h-full [&>span]:w-full [&>span]:rounded-full [&>span]:border-0',
                on ? 'border-primary opacity-60' : 'border-surface',
              )}
            >
              <ItemPhoto item={item} />
            </span>
            <span
              aria-hidden
              className={clsx(
                'absolute -right-1 -bottom-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2',
                on
                  ? 'bg-primary border-surface text-text-on-primary'
                  : 'bg-surface border-border-main text-transparent',
              )}
            >
              <Check size={13} strokeWidth={3.5} />
            </span>
          </span>
          <span className="text-text-primary line-clamp-2 w-full text-center text-[12px] leading-tight">
            {getProductTypeLabel(t, item.productType)}
          </span>
        </button>
      </li>
    );
  };

  return (
    <ul
      className="no-scrollbar -mx-3 mt-3.5 flex gap-1.5 overflow-x-auto px-4"
      data-testid="care-island-steps"
    >
      {steps.map(step)}
      <li className={clsx('shrink-0', steps.length === 0 ? 'w-full' : 'w-17')}>
        <button
          type="button"
          data-testid="care-island-add"
          onClick={() => navigate('/cosmeticbag?add=1')}
          className={clsx(
            'flex w-full items-center gap-1.5',
            steps.length === 0 ? 'min-h-14 gap-3 text-left' : 'flex-col',
          )}
        >
          <span className="border-text-tertiary/50 text-text-secondary flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-dashed">
            <Plus size={20} aria-hidden />
          </span>
          <span className="text-text-secondary text-[12px] leading-tight">
            {steps.length === 0 ? (
              <span className="text-[14px]">{t(`care.island.noSteps.${phase}`)}</span>
            ) : (
              t('care.island.add')
            )}
          </span>
        </button>
      </li>
    </ul>
  );
}
