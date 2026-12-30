import { useEffect, useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { clsx } from 'clsx';
import type { AnalysisResult } from '../../types';
import { useAppStore } from '../../store';
import { ensureCosingLoaded, isCosingLoaded } from '../../services/cosingLoader';
import { evaluatePersonalFit } from '../../services/scoring/personalFit';
import { isHairProductType } from '../../services/hair/curlAnalysisService';
import type { Translate } from './AssessmentTiles';
import { FitDetailsDialog } from './FitDetailsDialog';
import { FitQuestionsDialog } from './FitQuestionsDialog';
import { FIT_LOOK } from './fitStyle';

/**
 * «Подходит мне?» над оценкой состава в разборе. Раньше балл формулы был подписан
 * «Итог для вас», и аллергик видел зелёное «Подходит» на средстве со своим
 * аллергеном.
 */
export function PersonalFitBanner({
  analysis,
  productName,
  compositionComplete,
  onEditProfile,
  t,
}: {
  analysis: AnalysisResult;
  productName: string;
  compositionComplete: boolean;
  onEditProfile: () => void;
  t: Translate;
}) {
  const { profile, updateProfile } = useAppStore();
  const [open, setOpen] = useState(false);
  // Сохранённый разбор открывается раньше, чем загрузится справочник, а без него
  // незнакомый аллерген не отличить от отсутствующего. Ждём, а не угадываем.
  const [ready, setReady] = useState(isCosingLoaded);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (ready) return;
    let alive = true;
    ensureCosingLoaded().then(
      () => alive && setReady(true),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [ready]);

  const fit = useMemo(
    () =>
      ready &&
      evaluatePersonalFit(
        analysis,
        profile,
        profile.language === 'en' ? 'en' : 'ru',
        compositionComplete,
      ),
    [ready, analysis, profile, compositionComplete],
  );

  if (!fit)
    return (
      <div
        className="border-border-main bg-surface mx-4 mt-4 rounded-2xl border p-4 font-sans lg:mx-0"
        aria-busy={!failed}
        data-testid="result-fit-pending"
      >
        <p className="text-text-primary text-[14px] font-semibold">{t('fit.title')}</p>
        <p className="text-text-secondary mt-1 text-[14px]">
          {t(failed ? 'fit.failed' : 'fit.calculating')}
        </p>
      </div>
    );

  const { icon: Icon, soft, border, text } = FIT_LOOK[fit.status];
  const noProfile = fit.unknownBecause === 'profile';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="result-fit"
        data-status={fit.status}
        className={clsx(
          'mx-4 mt-4 flex items-center gap-3 rounded-2xl border p-4 text-left font-sans lg:mx-0',
          soft,
          border,
        )}
      >
        <Icon size={24} strokeWidth={2.4} className={clsx('shrink-0', text)} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="text-text-primary block text-[14px] font-semibold">
            {t('fit.title')}
          </span>
          <span className={clsx('block font-serif text-[22px] leading-7 font-bold', text)}>
            {fit.status === 'unknown'
              ? t(noProfile ? 'fit.unknownProfile' : 'fit.unknownComposition')
              : t(`fit.answer.${fit.status}`)}
          </span>
          <span className="text-text-primary mt-1 block text-[14px] leading-snug">
            {fit.reasons[0]?.text ?? t(noProfile ? 'fit.askButton' : 'fit.checkLabel')}
          </span>
        </span>
        <ChevronRight size={18} className={clsx('shrink-0', text)} aria-hidden />
      </button>
      {open && noProfile && (
        <FitQuestionsDialog
          hair={isHairProductType(analysis.productType)}
          profile={profile}
          onSave={(patch) => {
            updateProfile({ ...patch, personalized: true });
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
          t={t}
        />
      )}
      {open && !noProfile && (
        <FitDetailsDialog
          fit={fit}
          analysis={analysis}
          productName={productName}
          onClose={() => setOpen(false)}
          onEditProfile={onEditProfile}
          t={t}
        />
      )}
    </>
  );
}
