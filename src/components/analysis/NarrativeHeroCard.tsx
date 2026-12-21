import React, { useState } from 'react';
import { AlertTriangle, Check, ChevronDown } from 'lucide-react';
import { clsx } from 'clsx';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import { BAND_STYLE, type BandVisualStyle, type NarrativeModel } from '../../services/narrative';
import { ScoreRationaleSection } from './ScoreRationaleSection';

/**
 * ENG-03: при низком распознавании состава числовой балл не показываем —
 * нейтральная карточка вместо цветного бенда, который выглядел бы как оценка.
 */
const WITHHELD_STYLE: BandVisualStyle = {
  heroBg: 'from-[#ECECEA] to-[#E2E2DE] dark:from-[#2A2A2A] dark:to-[#242424]',
  headline: 'text-text-primary',
  scoreCircle: 'bg-white/80 text-text-secondary dark:bg-[#1E1E1E]/70 dark:text-text-secondary',
  labelKey: 'narrative.verdictWithheld',
};

export function NarrativeHeroCard({ narrative }: { narrative: NarrativeModel }) {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [showRationale, setShowRationale] = useState(false);

  if (!currentAnalysis) return null;

  const withheld = currentAnalysis.scoreWithheld === true;
  const style = withheld ? WITHHELD_STYLE : BAND_STYLE[narrative.band];
  const personal = narrative.personal;
  const hasScoreParts = !withheld && (currentAnalysis.scoreParts?.length ?? 0) > 0;
  const rationaleTitle = hasScoreParts
    ? t('narrative.rationaleTitleWithScore')
    : t('narrative.rationaleTitle');
  const verdict = withheld
    ? t('narrative.verdictWithheld')
    : currentAnalysis.ingredients.length === 0
      ? t('narrative.verdictInsufficient')
      : t(`narrative.verdict.${narrative.band}`);
  const reasons =
    narrative.rationale.length > 0
      ? narrative.rationale
          .slice(0, 3)
          .map((row) => ({ id: row.id, title: row.title, body: row.subline }))
      : narrative.promises
          .filter((promise) => !promise.negative)
          .slice(0, 3)
          .map((promise) => ({ id: promise.title, title: promise.title, body: promise.body }));
  const limitations = narrative.attention
    .filter((card) => card.kind === 'warning' || (card.kind === 'info' && card.body.length > 0))
    .slice(0, 2);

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
                data-testid="narrative-verdict"
              >
                {verdict}
              </h2>
            </div>
            <div className="flex shrink-0 flex-col items-center gap-1">
              <div
                className={clsx(
                  'flex h-14 w-14 items-center justify-center rounded-full font-serif text-[18px] font-bold shadow-sm',
                  style.scoreCircle,
                )}
                data-testid="narrative-score"
              >
                {withheld ? (
                  <span className="text-[22px]" aria-label={t('narrative.verdictWithheld')}>
                    —
                  </span>
                ) : (
                  <>
                    {currentAnalysis.overallScore}
                    <span className="text-[11px] font-normal opacity-70">/10</span>
                  </>
                )}
              </div>
              <span className="text-text-tertiary text-[9px] font-semibold tracking-wide uppercase">
                {withheld ? t('narrative.withheldBadge') : t('narrative.weightedBadge')}
              </span>
            </div>
          </div>

          <p className="text-text-primary mt-3 font-sans text-[13.5px] leading-relaxed">
            {narrative.effectSummary}
          </p>

          {reasons.length > 0 && (
            <section className="mt-5" aria-label={t('narrative.keyReasons')}>
              <h3 className="text-text-primary text-[12px] font-bold tracking-wide uppercase">
                {t('narrative.keyReasons')}
              </h3>
              <ul className="mt-2 space-y-2.5">
                {reasons.map((reason) => (
                  <li
                    key={reason.id}
                    className="flex items-start gap-2"
                    data-testid="narrative-key-reason"
                  >
                    <Check size={15} className="mt-0.5 shrink-0 text-emerald-700" />
                    <div>
                      <p className="text-text-primary text-[13px] leading-snug font-semibold">
                        {reason.title}
                      </p>
                      <p className="text-text-secondary mt-0.5 text-[12px] leading-snug">
                        {reason.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {limitations.length > 0 && (
            <section className="mt-5" aria-label={t('narrative.keyLimitations')}>
              <h3 className="text-text-primary text-[12px] font-bold tracking-wide uppercase">
                {t('narrative.keyLimitations')}
              </h3>
              <ul className="mt-2 space-y-2">
                {limitations.map((card, index) => (
                  <li
                    key={`${card.title}-${index}`}
                    className="flex items-start gap-2 rounded-2xl bg-white/45 p-3 dark:bg-black/10"
                    data-testid="narrative-key-limitation"
                  >
                    <AlertTriangle size={15} className="mt-0.5 shrink-0 text-[#B26A00]" />
                    <div>
                      <p className="text-text-primary text-[13px] leading-snug font-semibold">
                        {card.title}
                      </p>
                      <p className="text-text-secondary mt-0.5 line-clamp-2 text-[12px] leading-snug">
                        {card.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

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
        {showRationale && (
          <div className="bg-surface border-border-main border-t">
            <div className="p-5">
              <h3 className="text-text-primary font-serif text-[17px] font-bold">
                {narrative.headline}
              </h3>
              <p
                className="text-text-secondary mt-2 text-[13px] leading-relaxed"
                data-testid="narrative-hero-paragraph"
              >
                {narrative.paragraph}
              </p>
              <div className="mt-4 grid grid-cols-3 gap-2">
                <div>
                  <p className="text-text-tertiary text-[9px] font-semibold tracking-wide uppercase">
                    {t('narrative.personalGoal')}
                  </p>
                  <p className="text-text-primary mt-1 text-[12px] leading-snug font-bold">
                    {personal.goal}
                  </p>
                </div>
                <div>
                  <p className="text-text-tertiary text-[9px] font-semibold tracking-wide uppercase">
                    {t('narrative.personalPregnancy')}
                  </p>
                  <p
                    className={clsx(
                      'mt-1 text-[12px] leading-snug font-bold',
                      personal.pregnancyTone === 'danger'
                        ? 'text-[#C62828] dark:text-[#EF9A9A]'
                        : personal.pregnancyTone === 'nuance'
                          ? 'text-[#B26A00] dark:text-[#FFCC80]'
                          : 'text-text-secondary',
                    )}
                  >
                    {personal.pregnancy}
                  </p>
                </div>
                <div>
                  <p className="text-text-tertiary text-[9px] font-semibold tracking-wide uppercase">
                    {t('narrative.personalSensitive')}
                  </p>
                  <p
                    className={clsx(
                      'mt-1 text-[12px] leading-snug font-bold',
                      personal.sensitiveTone === 'nuance'
                        ? 'text-[#B26A00] dark:text-[#FFCC80]'
                        : 'text-text-secondary',
                    )}
                  >
                    {personal.sensitive}
                  </p>
                </div>
              </div>
            </div>
            <ScoreRationaleSection narrative={narrative} />
          </div>
        )}
      </div>
    </div>
  );
}
