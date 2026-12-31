import { useNavigate } from 'react-router';
import type { UserProfile } from '../../types';
import { skinAdvice } from '../../services/skinAdvice';
import { getRuIngredientDisplayName } from '../../services/ruIngredientNames';
import { FullScreenDialog } from '../../components/fit/FullScreenDialog';
import type { Translate } from './questions';

/** Советы из анкеты. Ингредиент открывает свою страницу. */
export function AdviceDialog({
  profile,
  onClose,
  t,
}: {
  profile: UserProfile;
  onClose: () => void;
  t: Translate;
}) {
  const navigate = useNavigate();
  const nameOf = (inci: string) =>
    (profile.language === 'en' ? null : getRuIngredientDisplayName(inci)) ?? inci;
  return (
    <FullScreenDialog
      title={t('profile.adviceTitle')}
      backLabel={t('common.back')}
      onClose={onClose}
      testId="profile-advice-dialog"
    >
      <div className="space-y-3 pt-2">
        {skinAdvice(profile).map(({ id, look }) => (
          <section key={id} className="bg-surface border-border-main rounded-3xl border p-4">
            <h3 className="text-text-primary font-serif text-[19px] leading-tight font-bold">
              {t(`advice.${id}.title`)}
            </h3>
            <p className="text-text-secondary mt-1.5 text-[15px] leading-relaxed">
              {t(`advice.${id}.text`)}
            </p>
            {look.length > 0 && (
              <>
                <p className="text-text-tertiary mt-3 mb-1.5 text-[13px]">{t('advice.look')}</p>
                <div className="flex flex-wrap gap-2">
                  {look.map((inci) => (
                    <button
                      key={inci}
                      type="button"
                      onClick={() => navigate(`/ingredient/${encodeURIComponent(inci)}`)}
                      className="bg-primary-soft text-primary min-h-11 rounded-full px-4 text-[14px] font-semibold first-letter:uppercase"
                    >
                      {nameOf(inci)}
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
        ))}
        <p className="text-text-tertiary px-1 pt-1 text-[13px] leading-snug">{t('advice.note')}</p>
      </div>
    </FullScreenDialog>
  );
}
