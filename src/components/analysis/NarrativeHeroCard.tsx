import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Clock,
  Droplets,
  Moon,
  ShieldAlert,
  Sun,
  UserCheck,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useTranslation } from '../../i18n';
import { getCategoryTypeLabel } from '../../utils/translationUtils';
import { useAppStore } from '../../store';
import { BAND_STYLE, type BandVisualStyle, type NarrativeModel } from '../../services/narrative';
import { buildProductTheses, type ThesisItem } from '../../services/scoring/productTheses';
import { ScoreRationaleSection } from './ScoreRationaleSection';
import { formulaView } from '../../services/scoring/formulaView';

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

function TimingIcon({ timing }: { timing: 'am' | 'pm' | 'both' | 'wash_off' }) {
  if (timing === 'am') return <Sun size={13} className="shrink-0 text-amber-500" />;
  if (timing === 'pm') return <Moon size={13} className="shrink-0 text-indigo-400" />;
  if (timing === 'wash_off') return <Droplets size={13} className="text-primary shrink-0" />;
  return <Clock size={13} className="text-primary shrink-0" />;
}

function ThesisRow({ item, testId }: { item: ThesisItem; testId: string }) {
  const isDanger = item.kind === 'con' && item.severity === 'danger';
  const isWarning = item.kind === 'con' && item.severity !== 'danger';

  return (
    <li className="flex items-start gap-2.5" data-testid={testId}>
      {isDanger ? (
        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-500/15 text-red-500 dark:bg-red-500/20 dark:text-red-400">
          <ShieldAlert size={13} />
        </span>
      ) : isWarning ? (
        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400">
          <AlertTriangle size={13} />
        </span>
      ) : (
        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
          <Check size={13} strokeWidth={2.5} />
        </span>
      )}
      <div className="min-w-0">
        <p className="text-text-primary text-[13px] leading-snug font-semibold">{item.title}</p>
        <p className="text-text-secondary mt-0.5 text-[12px] leading-snug">{item.detail}</p>
      </div>
    </li>
  );
}

export function NarrativeHeroCard({
  narrative,
  onReclassify,
  reclassifying = false,
}: {
  narrative: NarrativeModel;
  onReclassify?: (typeId: string) => void;
  reclassifying?: boolean;
}) {
  const { currentAnalysis: stored, profile } = useAppStore();
  const currentAnalysis = useMemo(() => formulaView(stored), [stored]);
  const { t } = useTranslation(profile.language);
  const [showRationale, setShowRationale] = useState(false);

  const lang = profile.language === 'en' ? 'en' : 'ru';
  const theses = useMemo(
    () => (currentAnalysis ? buildProductTheses(currentAnalysis, lang, profile) : null),
    [currentAnalysis, lang, profile],
  );

  if (!currentAnalysis || !theses) return null;

  const withheld =
    currentAnalysis.scoreWithheld === true ||
    (currentAnalysis.ingredients.length > 0 &&
      currentAnalysis.ingredients.every((i) => i.rating === 'unknown'));
  const hasProhibited =
    (currentAnalysis.prohibited?.length ?? 0) > 0 ||
    currentAnalysis.ingredients.some(
      (i) => i.prohibited === true || i.regulatoryTier === 'banned_health',
    );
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

  const isMismatch = currentAnalysis.categoryFit?.status === 'mismatch';
  const hasDangerCon = theses.cons.some((c) => c.severity === 'danger');
  const leadWithCons = isMismatch || hasDangerCon || narrative.band === 'poor';

  const prosBlock = !withheld && theses.pros.length > 0 && (
    <section
      className="mt-3 rounded-2xl bg-white/55 p-3.5 dark:bg-black/20"
      aria-label={t(leadWithCons ? 'narrative.heroBaseProsTitle' : 'narrative.heroProsTitle')}
      data-testid="hero-pros-section"
    >
      <h3 className="text-status-good text-[10px] font-bold tracking-[0.08em] uppercase">
        {t(leadWithCons ? 'narrative.heroBaseProsTitle' : 'narrative.heroProsTitle')}
      </h3>
      <ul className="mt-2.5 space-y-2.5">
        {theses.pros.map((item) => (
          <ThesisRow key={item.id} item={item} testId="narrative-key-reason" />
        ))}
      </ul>
    </section>
  );

  const consBlock = theses.cons.length > 0 && (!withheld || hasProhibited || isMismatch) && (
    <section
      className={clsx(
        'mt-3 rounded-2xl p-3.5',
        hasDangerCon
          ? 'border border-red-500/20 bg-red-500/[0.06] dark:bg-red-950/30'
          : 'bg-white/55 dark:bg-black/20',
      )}
      aria-label={t(hasDangerCon ? 'narrative.heroIssuesTitle' : 'narrative.heroConsTitle')}
      data-testid="hero-cons-section"
    >
      <h3
        className={clsx(
          'text-[10px] font-bold tracking-[0.08em] uppercase',
          hasDangerCon ? 'text-status-danger' : 'text-status-warning',
        )}
      >
        {t(hasDangerCon ? 'narrative.heroIssuesTitle' : 'narrative.heroConsTitle')}
      </h3>
      <ul className="mt-2.5 space-y-2.5">
        {theses.cons.map((item) => (
          <ThesisRow
            key={item.id}
            item={item}
            testId={theses.pros.length === 0 ? 'narrative-key-reason' : 'narrative-key-limitation'}
          />
        ))}
      </ul>

      {isMismatch && currentAnalysis.categoryFit?.suggestedTypeId && onReclassify && (
        <button
          type="button"
          disabled={reclassifying}
          data-testid="category-mismatch-switch"
          onClick={() => onReclassify(currentAnalysis.categoryFit!.suggestedTypeId!)}
          className="bg-surface text-text-primary border-border-main hover:border-primary/40 mt-3 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-[12px] font-semibold shadow-xs transition-transform active:scale-[0.99] disabled:opacity-50"
        >
          <span>
            {t('narrative.switchToSuggestedCategory', {
              category: getCategoryTypeLabel(t, currentAnalysis.categoryFit.suggestedTypeId),
            })}
          </span>
          <span aria-hidden="true" className="text-primary shrink-0">
            →
          </span>
        </button>
      )}
    </section>
  );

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
          {/* Header: Verdict + Score Circle */}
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

          {/* 1-sentence human TL;DR — instantly explains what product you're holding */}
          {theses.tldr && (
            <p
              className="text-text-primary/90 mt-2.5 text-[13px] leading-relaxed font-medium"
              data-testid="hero-tldr"
            >
              {theses.tldr}
            </p>
          )}

          {/* 2-row CSS Grid status strip: all 3 values ALWAYS align on the exact same Y baseline */}
          {!withheld && (
            <div
              className="mt-3.5 grid grid-cols-[1.2fr_1fr_0.9fr] gap-x-3 gap-y-1 rounded-2xl bg-white/55 px-3.5 py-3 dark:bg-black/20"
              data-testid="narrative-safety-strip"
            >
              <p className="text-text-tertiary self-start text-[9px] leading-tight font-semibold tracking-wide uppercase">
                {t('narrative.personalGoal')}
              </p>
              <p className="text-text-tertiary self-start text-[9px] leading-tight font-semibold tracking-wide uppercase">
                {t('narrative.personalPregnancy')}
              </p>
              <p className="text-text-tertiary self-start text-[9px] leading-tight font-semibold tracking-wide uppercase">
                {t('narrative.personalSensitive')}
              </p>

              <p className="text-text-primary self-start text-[12px] leading-snug font-bold">
                {personal.goal}
              </p>
              <p
                className={clsx(
                  'self-start text-[12px] leading-snug font-bold break-words',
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
              <p
                className={clsx(
                  'self-start text-[12px] leading-snug font-bold break-words',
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
          )}

          {/* Human Pros & Cons theses */}
          {leadWithCons ? (
            <>
              {consBlock}
              {prosBlock}
            </>
          ) : (
            <>
              {prosBlock}
              {consBlock}
            </>
          )}

          {/* Practical Usage Hint: when to apply + who it suits */}
          {!withheld && currentAnalysis.ingredients.length > 0 && !isMismatch && !hasDangerCon && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5" data-testid="hero-usage-bar">
              <span className="text-text-primary inline-flex items-center gap-1.5 rounded-full bg-white/60 px-2.5 py-1 text-[11px] font-medium dark:bg-black/25">
                <TimingIcon timing={theses.usage.timing} />
                {theses.usage.timingLabel}
              </span>
              {theses.usage.skinFitLabel && (
                <span className="text-text-secondary inline-flex items-center gap-1.5 rounded-full bg-white/60 px-2.5 py-1 text-[11px] font-medium dark:bg-black/25">
                  <UserCheck size={13} className="text-primary shrink-0" />
                  {theses.usage.skinFitLabel}
                </span>
              )}
            </div>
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
