import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { clsx } from 'clsx';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import { BAND_STYLE, type NarrativeModel } from '../../services/narrative';
import { ScoreRationaleSection } from './ScoreRationaleSection';
import { CollapsibleProse } from '../common/CollapsibleProse';

/**
 * Секция 2: hero-вердикт с цветом бенда, персональной полосой (ЦЕЛЬ /
 * БЕРЕМЕННОСТЬ / ЧУВСТВИТЕЛЬНАЯ КОЖА) и пристыкованным коллапсом
 * «Из чего сложилась оценка» (секция 3).
 */
export function NarrativeHeroCard({ narrative }: { narrative: NarrativeModel }) {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [showRationale, setShowRationale] = useState(false);

  if (!currentAnalysis) return null;

  const style = BAND_STYLE[narrative.band];
  const personal = narrative.personal;
  // Кнопка обязана обещать содержимое: со слагаемыми балла внутри лежит и
  // «Как сложился балл», и профиль средства. Без слагаемых (анализы из
  // истории) — только профиль.
  const hasScoreParts = (currentAnalysis.scoreParts?.length ?? 0) > 0;
  const rationaleTitle = hasScoreParts
    ? t('narrative.rationaleTitleWithScore')
    : t('narrative.rationaleTitle');

  return (
    <div className="mx-4 mt-4" data-testid="narrative-hero-card">
      <div
        className={clsx(
          'overflow-hidden rounded-3xl border border-black/5 shadow-sm',
          'bg-linear-to-b',
          style.heroBg,
        )}
      >
        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-[1.5px] uppercase opacity-60">
                {t('narrative.verdictLabel')}
              </p>
              <h2
                className={clsx(
                  'mt-1 font-serif text-[28px] leading-tight font-bold',
                  style.headline,
                )}
              >
                {narrative.headline}
              </h2>
            </div>
            <div className="flex shrink-0 flex-col items-center gap-1">
              <div
                className={clsx(
                  'flex h-14 w-14 items-center justify-center rounded-full font-serif text-[18px] font-bold shadow-sm',
                  style.scoreCircle,
                )}
              >
                {currentAnalysis.overallScore}
                <span className="text-[11px] font-normal opacity-70">/10</span>
              </div>
              <span className="text-text-tertiary text-[9px] font-semibold tracking-wide uppercase">
                {t('narrative.weightedBadge')}
              </span>
            </div>
          </div>

          <CollapsibleProse
            text={narrative.paragraph}
            lines={4}
            testid="narrative-hero-paragraph"
            className="text-text-primary mt-3 font-sans text-[13.5px] leading-relaxed"
          />
        </div>

        {/* Персональная полоса */}
        <div className="grid grid-cols-3 divide-x divide-black/5 border-t border-black/5 bg-white/60 dark:bg-black/20">
          <div className="p-3">
            <p className="text-[9px] font-semibold tracking-[1.2px] uppercase opacity-60">
              {t('narrative.personalGoal')}
            </p>
            <p
              className={clsx(
                'mt-1 text-[12px] leading-snug font-bold',
                personal.goalTone === 'accent' ? style.headline : 'text-text-primary',
              )}
            >
              {personal.goal}
            </p>
          </div>
          <div className="p-3">
            <p className="text-[9px] font-semibold tracking-[1.2px] uppercase opacity-60">
              {t('narrative.personalPregnancy')}
            </p>
            <p
              className={clsx(
                'mt-1 text-[12px] leading-snug font-bold',
                personal.pregnancyTone === 'danger'
                  ? 'text-[#C62828] dark:text-[#EF9A9A]'
                  : personal.pregnancyTone === 'nuance'
                    ? 'text-[#B26A00] dark:text-[#FFCC80]'
                    : personal.pregnancyTone === 'unknown'
                      ? 'text-text-secondary'
                      : 'text-text-primary',
              )}
            >
              {personal.pregnancy}
            </p>
          </div>
          <div className="p-3">
            <p className="text-[9px] font-semibold tracking-[1.2px] uppercase opacity-60">
              {t('narrative.personalSensitive')}
            </p>
            <p
              className={clsx(
                'mt-1 text-[12px] leading-snug font-bold',
                personal.sensitiveTone === 'nuance'
                  ? 'text-[#B26A00] dark:text-[#FFCC80]'
                  : 'text-text-primary',
              )}
            >
              {personal.sensitive}
            </p>
          </div>
        </div>

        {/* Коллапс «Из чего сложилась оценка» */}
        <button
          onClick={() => setShowRationale(!showRationale)}
          className="bg-surface border-border-main text-text-primary flex w-full items-center justify-between border-t px-5 py-3.5 text-[13px] font-semibold"
          aria-expanded={showRationale}
        >
          {rationaleTitle}
          <ChevronDown
            size={16}
            className={clsx(
              'text-text-secondary transition-transform duration-300',
              showRationale && 'rotate-180',
            )}
          />
        </button>
        {showRationale && <ScoreRationaleSection narrative={narrative} />}
      </div>
    </div>
  );
}
