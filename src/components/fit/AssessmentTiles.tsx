import { ChevronRight } from 'lucide-react';
import { clsx } from 'clsx';
import type { AnalysisResult } from '../../types';
import type { PersonalFit } from '../../services/scoring/personalFit';
import { BAND_STYLE, getNarrativeBand } from '../../services/narrative/bands';
import { ruCountForm } from '../../utils/ruCount';
import { FIT_LOOK, obstacles } from './fitStyle';

export type Translate = (key: string, params?: Record<string, unknown>) => string;

const TILE =
  'flex min-h-36 flex-col rounded-2xl border p-3.5 text-left transition-transform active:scale-[0.98]';

interface AssessmentTilesProps {
  /** null — ещё считаем. */
  analysis: AnalysisResult | null;
  fit: PersonalFit | null;
  failed?: boolean;
  language: 'ru' | 'en';
  onOpenComposition: () => void;
  onOpenFit: () => void;
  onRetry?: () => void;
  t: Translate;
}

/**
 * Две оценки рядом: число про формулу, одно для всех, и слово про этого человека.
 * Разный вид намеренный — иначе балл состава читался как «подходит вам».
 */
export function AssessmentTiles({
  analysis,
  fit,
  failed = false,
  language,
  onOpenComposition,
  onOpenFit,
  onRetry,
  t,
}: AssessmentTilesProps) {
  if (failed)
    return (
      <div
        className="border-border-main bg-surface flex items-center justify-between gap-3 rounded-2xl border p-4"
        data-testid="assessment-failed"
        role="alert"
      >
        <p className="text-text-secondary text-[14px] leading-snug">{t('fit.failed')}</p>
        <button
          type="button"
          onClick={onRetry}
          className="text-primary min-h-11 shrink-0 px-2 text-[14px] font-semibold"
        >
          {t('fit.retry')}
        </button>
      </div>
    );

  if (!analysis || !fit) {
    const pending = (label: string) => (
      <>
        <span className="text-text-secondary text-[14px] font-semibold">{label}</span>
        <span className="bg-surface-secondary mt-3 h-9 w-20 animate-pulse rounded-lg" />
        <span className="text-text-tertiary mt-auto text-[13px]">{t('fit.calculating')}</span>
      </>
    );
    return (
      <div className="grid grid-cols-2 gap-2.5" aria-busy="true" data-testid="assessment-loading">
        {/* Полный разбор считает свой экран, ждать здешнего расчёта незачем. */}
        <button
          type="button"
          onClick={onOpenComposition}
          data-testid="match-sheet-full-analysis"
          className={clsx(TILE, 'border-border-main bg-surface')}
        >
          {pending(t('fit.composition'))}
        </button>
        <div className={clsx(TILE, 'border-border-main bg-surface')}>{pending(t('fit.title'))}</div>
      </div>
    );
  }

  const band = getNarrativeBand(analysis.overallScore);
  const look = FIT_LOOK[fit.status];
  const headline =
    fit.status === 'unknown'
      ? t(fit.unknownBecause === 'profile' ? 'fit.unknownProfile' : 'fit.unknownComposition')
      : t(`fit.answer.${fit.status}`);
  const count = obstacles(fit.reasons);
  const forms = t('fit.reasonForms') as unknown as [string, string, string];
  const caption =
    fit.status === 'unknown'
      ? t(fit.unknownBecause === 'profile' ? 'fit.needProfile' : 'fit.checkLabel')
      : count > 0
        ? `${count} ${language === 'en' ? (count === 1 ? forms[0] : forms[2]) : ruCountForm(count, forms)}`
        : t('fit.why');

  return (
    <div className="grid grid-cols-2 gap-2.5">
      <button
        type="button"
        onClick={onOpenComposition}
        data-testid="match-sheet-full-analysis"
        className={clsx(TILE, 'border-border-main bg-surface')}
      >
        <span className="text-text-secondary text-[14px] font-semibold">
          {t('fit.composition')}
        </span>
        {analysis.scoreWithheld ? (
          <span className="text-text-secondary mt-1.5 font-serif text-[36px] leading-none font-bold">
            —
          </span>
        ) : (
          <span className={clsx('mt-1.5 font-serif font-bold', BAND_STYLE[band].headline)}>
            <span className="text-[40px] leading-[44px]" data-testid="assessment-score">
              {analysis.overallScore}
            </span>
            <span className="text-text-tertiary text-[17px]"> / 10</span>
          </span>
        )}
        <span className="text-text-secondary mt-auto flex items-center justify-between text-[14px]">
          {t(analysis.scoreWithheld ? 'narrative.withheldBadge' : BAND_STYLE[band].labelKey)}
          <ChevronRight size={16} className="text-text-tertiary" aria-hidden />
        </span>
      </button>

      <button
        type="button"
        onClick={onOpenFit}
        data-testid="assessment-fit"
        data-status={fit.status}
        className={clsx(TILE, look.soft, look.border, look.text)}
      >
        <span className="text-text-primary text-[14px] font-semibold">{t('fit.title')}</span>
        <span
          className={clsx(
            'mt-2 font-serif font-bold',
            fit.status === 'good' ? 'text-[34px] leading-10' : 'text-[22px] leading-7',
          )}
        >
          {headline}
        </span>
        <span className="mt-auto flex items-center justify-between pt-1 text-[14px] font-semibold">
          {caption}
          <ChevronRight size={16} aria-hidden />
        </span>
      </button>
    </div>
  );
}
