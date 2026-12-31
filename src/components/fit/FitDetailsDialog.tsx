import { clsx } from 'clsx';
import type { AnalysisResult } from '../../types';
import type { PersonalFit } from '../../services/scoring/personalFit';
import type { Translate } from './AssessmentTiles';
import { FullScreenDialog } from './FullScreenDialog';
import { FIT_LOOK } from './fitStyle';

/** «Подходит мне?» целиком: вывод, каждое условие профиля и чего мы не знаем. */
export function FitDetailsDialog({
  fit,
  analysis,
  productName,
  onClose,
  onEditProfile,
  t,
}: {
  fit: PersonalFit;
  analysis: AnalysisResult;
  productName: string;
  onClose: () => void;
  onEditProfile: () => void;
  t: Translate;
}) {
  const look = FIT_LOOK[fit.status];
  const [main] = fit.reasons;
  return (
    <FullScreenDialog
      title={t('fit.title')}
      backLabel={t('common.back')}
      onClose={onClose}
      testId="fit-details"
    >
      <p className="text-text-secondary px-1 pb-3 text-[14px] leading-snug">{productName}</p>
      <div className={clsx('rounded-2xl border p-4', look.soft, look.border)}>
        <p className={clsx('font-serif text-[28px] leading-9 font-bold', look.text)}>
          {fit.status === 'unknown' ? t('fit.unknownComposition') : t(`fit.answer.${fit.status}`)}
        </p>
        <p className="text-text-primary mt-1.5 text-[15px] leading-relaxed">
          {main ? main.text : t('fit.compositionUnreadable')}
        </p>
      </div>

      {fit.reasons.length > 0 && (
        <section className="border-border-main bg-surface mt-4 rounded-2xl border px-4 pt-2 pb-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-text-primary text-[17px] font-bold">{t('fit.byProfile')}</h3>
            <button
              type="button"
              onClick={onEditProfile}
              className="text-primary min-h-11 text-[14px] font-semibold"
            >
              {t('fit.edit')}
            </button>
          </div>
          <ul className="divide-border-light divide-y">
            {fit.reasons.map((reason) => (
              <li key={reason.id} className="py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-text-primary text-[15px] leading-snug font-semibold">
                    {reason.title}
                  </span>
                  <span
                    className={clsx(
                      'shrink-0 text-[14px] font-semibold',
                      FIT_LOOK[reason.verdict].text,
                    )}
                  >
                    {t(`fit.reason.${reason.verdict}`)}
                  </span>
                </div>
                <p className="text-text-secondary mt-1 text-[14px] leading-relaxed">
                  {reason.text}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!analysis.scoreWithheld && (
        <section className="border-border-main bg-surface mt-4 rounded-2xl border p-4">
          <h3 className="text-text-primary text-[17px] leading-snug font-bold">
            {t('fit.scoreTitle', { score: analysis.overallScore })}
          </h3>
          <p className="text-text-secondary mt-1.5 text-[14px] leading-relaxed">
            {t('fit.scoreText')}
          </p>
        </section>
      )}
      <p className="text-text-tertiary mt-4 px-1 text-[13px] leading-relaxed">
        {t('fit.disclaimer')}
      </p>
    </FullScreenDialog>
  );
}
