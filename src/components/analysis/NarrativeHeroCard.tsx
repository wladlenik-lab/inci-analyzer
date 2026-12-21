import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Info, ShieldAlert } from 'lucide-react';
import { clsx } from 'clsx';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import { BAND_STYLE, type BandVisualStyle, type NarrativeModel } from '../../services/narrative';
import { ScoreRationaleSection } from './ScoreRationaleSection';
import { buildFormulaFacts } from './resultFacts';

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

  const lang = profile.language === 'en' ? 'en' : 'ru';
  const formulaFacts = useMemo(
    () => (currentAnalysis ? buildFormulaFacts(currentAnalysis, narrative, lang) : []),
    [currentAnalysis, narrative, lang],
  );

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
  const limitations = narrative.attention
    .filter((card) => card.kind === 'warning' || (card.kind === 'info' && card.body.length > 0))
    .slice(0, 2);

  return (
    <div className="mx-4 mt-4 lg:mx-0" data-testid="narrative-hero-card">
      <div
        className={clsx(
          'overflow-hidden rounded-3xl border border-black/5 shadow-sm dark:border-white/10',
          'bg-linear-to-b',
          style.heroBg,
        )}
      >
        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-text-secondary text-[10px] font-semibold tracking-[1.5px] uppercase">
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
              <span className="text-text-secondary text-[9px] font-semibold tracking-wide uppercase">
                {withheld ? t('narrative.withheldBadge') : t('narrative.weightedBadge')}
              </span>
            </div>
          </div>

          {/* Layer 1 safety & suitability status strip — immediately visible above the fold */}
          <div
            className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-white/55 p-3 dark:bg-black/20"
            data-testid="narrative-safety-strip"
          >
            <div className="min-w-0">
              <p className="text-text-tertiary text-[9px] font-semibold tracking-wide uppercase">
                {t('narrative.personalGoal')}
              </p>
              <p className="text-text-primary mt-0.5 text-[12px] leading-snug font-bold">
                {personal.goal}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-text-tertiary text-[9px] font-semibold tracking-wide uppercase">
                {t('narrative.personalPregnancy')}
              </p>
              <p
                className={clsx(
                  'mt-0.5 text-[12px] leading-snug font-bold',
                  personal.pregnancyTone === 'danger'
                    ? 'text-status-danger'
                    : personal.pregnancyTone === 'nuance'
                      ? 'text-status-warning'
                      : personal.pregnancyTone === 'ok'
                        ? 'text-status-good'
                        : 'text-text-secondary',
                )}
              >
                {personal.pregnancy}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-text-tertiary text-[9px] font-semibold tracking-wide uppercase">
                {t('narrative.personalSensitive')}
              </p>
              <p
                className={clsx(
                  'mt-0.5 text-[12px] leading-snug font-bold',
                  personal.sensitiveTone === 'nuance'
                    ? 'text-status-warning'
                    : personal.sensitiveTone === 'ok'
                      ? 'text-status-good'
                      : 'text-text-secondary',
                )}
              >
                {personal.sensitive}
              </p>
            </div>
          </div>

          {/* Layer 1: 3 concrete, data-backed facts about THIS specific formula */}
          {formulaFacts.length > 0 && (
            <section className="mt-4" aria-label={t('narrative.keyReasons')}>
              <h3 className="text-text-primary text-[11px] font-bold tracking-wide uppercase">
                {t('narrative.keyReasons')}
              </h3>
              <ul className="mt-2 space-y-2.5">
                {formulaFacts.map((fact) => (
                  <li
                    key={fact.id}
                    className="flex items-start gap-2"
                    data-testid="narrative-key-reason"
                  >
                    {fact.tone === 'danger' ? (
                      <ShieldAlert size={15} className="text-status-danger mt-0.5 shrink-0" />
                    ) : fact.tone === 'warning' ? (
                      <AlertTriangle size={15} className="text-status-warning mt-0.5 shrink-0" />
                    ) : fact.tone === 'positive' ? (
                      <Check size={15} className="text-status-good mt-0.5 shrink-0" />
                    ) : (
                      <Info size={15} className="text-text-secondary mt-0.5 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-text-primary text-[13px] leading-snug font-semibold">
                        {fact.title}
                      </p>
                      <p className="text-text-secondary mt-0.5 text-[12px] leading-snug">
                        {fact.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {limitations.length > 0 && (
            <section className="mt-4" aria-label={t('narrative.keyLimitations')}>
              <h3 className="text-text-primary text-[11px] font-bold tracking-wide uppercase">
                {t('narrative.keyLimitations')}
              </h3>
              <ul className="mt-2 space-y-2">
                {limitations.map((card, index) => (
                  <li
                    key={`${card.title}-${index}`}
                    className="flex items-start gap-2 rounded-2xl bg-white/55 p-3 dark:bg-black/20"
                    data-testid="narrative-key-limitation"
                  >
                    <AlertTriangle size={15} className="text-status-warning mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-text-primary text-[13px] leading-snug font-semibold">
                        {card.title}
                      </p>
                      <p className="text-text-secondary mt-0.5 text-[12px] leading-relaxed">
                        {card.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Layer 2 trigger: transparent score math, actives vs base, UV gen, EU Annex/SCCS refs */}
        <button
          type="button"
          onClick={() => setShowRationale(!showRationale)}
          className="bg-surface border-border-main text-text-primary flex w-full items-center justify-between border-t px-5 py-3.5 text-[13px] font-semibold"
          aria-expanded={showRationale}
          data-testid="narrative-rationale-toggle"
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
            </div>
            <ScoreRationaleSection narrative={narrative} />
          </div>
        )}
      </div>
    </div>
  );
}
