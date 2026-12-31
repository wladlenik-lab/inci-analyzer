import { clsx } from 'clsx';
import type { PersonalFit } from '../../services/scoring/personalFit';
import type { Translate } from './AssessmentTiles';
import { FIT_LOOK } from './fitStyle';

const SHOWN = 3;

/** Короткий список причин прямо в карточке; остальные — на экране «Подходит мне?». */
export function FitReasonsCard({
  fit,
  onOpenAll,
  onEditProfile,
  t,
}: {
  fit: PersonalFit;
  onOpenAll: () => void;
  onEditProfile: () => void;
  t: Translate;
}) {
  if (fit.status === 'unknown') return null;
  const rest = fit.reasons.length - SHOWN;
  return (
    <section
      className="border-border-main bg-surface rounded-2xl border px-4 pt-2 pb-1"
      data-testid="fit-reasons"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-text-primary text-[17px] font-bold">{t('fit.forYou')}</h3>
        <button
          type="button"
          onClick={onEditProfile}
          className="text-primary min-h-11 text-[14px] font-semibold"
        >
          {t('fit.profile')}
        </button>
      </div>
      <ul className="divide-border-light divide-y">
        {fit.reasons.slice(0, SHOWN).map((reason) => {
          const { icon: Icon, soft, text } = FIT_LOOK[reason.verdict];
          return (
            <li key={reason.id} className="flex gap-3 py-3">
              <span
                className={clsx(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                  soft,
                  text,
                )}
              >
                <Icon size={17} strokeWidth={2.4} aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-text-primary text-[15px] leading-snug font-semibold">
                  {reason.title}
                </p>
                <p className="text-text-secondary mt-0.5 text-[14px] leading-snug">{reason.text}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {rest > 0 && (
        <button
          type="button"
          onClick={onOpenAll}
          className="border-border-light text-primary min-h-11 w-full border-t text-left text-[14px] font-semibold"
        >
          {t('fit.more', { count: rest })}
        </button>
      )}
    </section>
  );
}
