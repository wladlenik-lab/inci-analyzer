import { ArrowRight, CircleCheck, CircleHelp } from 'lucide-react';
import { useTranslation } from '../../i18n';
import type { LabelReading, UnreadName } from '../../services/labelReading';
import { useAppStore } from '../../store';

const SHOWN = 4;

/** «Прочли 14 из 15» и исправления опечаток: видно до разбора, а не после. */
export function ReadingLine({
  reading,
  onFix,
}: {
  reading: LabelReading;
  onFix: (name: UnreadName) => void;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const { total, unread } = reading;
  const Icon = unread.length > 0 ? CircleHelp : CircleCheck;
  const rest = unread.length - SHOWN;
  return (
    <div data-testid="input-reading" aria-live="polite" className="animate-in fade-in duration-300">
      <p
        className={`flex items-center gap-2 text-[14px] font-semibold ${unread.length > 0 ? 'text-status-warning' : 'text-status-good'}`}
      >
        <Icon size={18} aria-hidden className="shrink-0" />
        {unread.length > 0
          ? t('input.readSome', { known: total - unread.length, total })
          : t('input.readAll', { total })}
      </p>
      {unread.length > 0 && (
        <>
          <p className="text-text-secondary mt-1 text-[13px] leading-snug">{t('input.unread')}</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {unread.slice(0, SHOWN).map((name, i) => (
              <li key={`${name.raw}-${i}`} className="max-w-full">
                {name.fix ? (
                  <button
                    type="button"
                    data-testid="input-fix"
                    onClick={() => onFix(name)}
                    className="bg-tile-sand text-text-primary flex min-h-11 max-w-full items-center gap-1.5 rounded-2xl px-3 py-1.5 text-left text-[14px]"
                  >
                    <span className="text-text-secondary min-w-0 truncate line-through">
                      {name.raw}
                    </span>
                    <ArrowRight size={14} aria-hidden className="shrink-0" />
                    <span className="min-w-0 font-semibold break-words">{name.fix}</span>
                  </button>
                ) : (
                  <span className="bg-surface-secondary text-text-secondary flex min-h-11 items-center rounded-2xl px-3 text-[14px] break-all">
                    {name.raw}
                  </span>
                )}
              </li>
            ))}
            {rest > 0 && (
              <li className="text-text-secondary flex min-h-11 items-center text-[14px]">
                {t('input.unreadMore', { count: rest })}
              </li>
            )}
          </ul>
        </>
      )}
    </div>
  );
}
