import { ArrowRight, Check, ChevronsUp, Moon, Sun } from 'lucide-react';
import { clsx } from 'clsx';
import { useNavigate } from 'react-router';
import { useCareSummary, type PhaseSummary } from '../../hooks/useCareSummary';
import { useTranslation } from '../../i18n';
import type { Phase } from '../../services/care/careDay';
import { useAppStore } from '../../store';
import { countForm } from '../../utils/ruCount';
import { CareArt } from './CareArt';
import { ItemPhoto } from './CareProduct';

const SHOWN = 4;

const PhaseHalf = ({
  phase,
  summary,
  now,
  onOpen,
}: {
  phase: Phase;
  summary: PhaseSummary;
  /** Половина, которая сейчас к месту: утром утро, с пяти вечера вечер. */
  now: boolean;
  onOpen: () => void;
}) => {
  const { t, lang } = useTranslation(useAppStore((s) => s.profile.language));
  const { steps, done } = summary;
  const total = steps.length;
  const finished = total > 0 && done === total;
  const Icon = phase === 'am' ? Sun : Moon;
  const unit = countForm(total, t('care.stepForms') as unknown as [string, string, string], lang);
  return (
    <button
      type="button"
      data-testid={`care-island-${phase}`}
      onClick={onOpen}
      className={clsx(
        'flex min-w-0 flex-col items-start rounded-[20px] p-3 text-left',
        now && 'bg-surface/60',
      )}
    >
      <span className="flex items-center gap-1.5">
        <Icon size={17} aria-hidden className={phase === 'am' ? 'text-morning' : 'text-evening'} />
        <span className="text-text-primary text-[15px] font-semibold">
          {t(phase === 'am' ? 'care.morning' : 'care.evening')}
        </span>
      </span>
      <span className="text-text-secondary mt-0.5 flex items-center gap-1 text-[13px]">
        {finished ? (
          <>
            <Check size={14} strokeWidth={3} className="text-status-good" aria-hidden />
            {t('care.island.done')}
          </>
        ) : done > 0 ? (
          t('care.island.progress', { done, total })
        ) : total > 0 ? (
          `${total} ${unit}`
        ) : (
          t('care.island.noSteps')
        )}
      </span>
      <span className="mt-2.5 flex h-10 items-center" aria-hidden>
        {total === 0 ? (
          <span className="border-border-main h-9 w-9 rounded-full border-2 border-dashed" />
        ) : (
          steps.slice(0, SHOWN).map((item, index) => (
            <span
              key={item.id}
              style={{ zIndex: SHOWN - index }}
              className={clsx(
                'border-surface relative h-10 w-10 shrink-0 overflow-hidden rounded-full border-2 bg-white [&>span]:h-full [&>span]:w-full [&>span]:rounded-full [&>span]:border-0',
                index > 0 && '-ml-3',
              )}
            >
              <ItemPhoto item={item} />
            </span>
          ))
        )}
        {total > SHOWN && (
          <span className="text-text-secondary ml-1.5 text-[12px] font-semibold">
            +{total - SHOWN}
          </span>
        )}
      </span>
    </button>
  );
};

/**
 * Островок ухода на главной: сколько шагов утром и вечером и что уже сделано.
 * Убранный островок становится значком вверху экрана, раздел остаётся под рукой.
 */
export function CareIsland({ onHide }: { onHide: () => void }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const navigate = useNavigate();
  const { am, pm, empty } = useCareSummary();
  const evening = new Date().getHours() >= 17;

  return (
    <section
      data-testid="care-island"
      aria-label={String(t('care.title'))}
      className="from-tile-sand to-tile-lilac relative overflow-hidden rounded-[28px] bg-linear-to-r p-1.5"
    >
      <div className="flex items-center justify-between pl-3">
        <h2 className="text-text-primary font-serif text-[18px] font-bold">{t('care.title')}</h2>
        <button
          type="button"
          data-testid="care-island-hide"
          onClick={onHide}
          aria-label={String(t('care.island.hide'))}
          title={String(t('care.island.hide'))}
          className="text-text-secondary flex h-10 w-10 items-center justify-center rounded-full"
        >
          <ChevronsUp size={18} aria-hidden />
        </button>
      </div>
      {empty ? (
        <button
          type="button"
          data-testid="care-island-empty"
          onClick={() => navigate('/cosmeticbag')}
          className="flex w-full items-center gap-3 rounded-[20px] px-3 pb-3 text-left"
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
        <div className="grid grid-cols-2 gap-1">
          {(['am', 'pm'] as const).map((phase) => (
            <PhaseHalf
              key={phase}
              phase={phase}
              summary={phase === 'am' ? am : pm}
              now={(phase === 'pm') === evening}
              onOpen={() => navigate(`/cosmeticbag?time=${phase}`)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
