import React from 'react';
import { clsx } from 'clsx';
import { Check, Clock } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import type { NarrativeModel } from '../../services/narrative';

/**
 * Секция 7: «Куда поставить в рутину» — шаг, чипы «СОВМЕСТИМО С»
 * и проверка конфликтов с косметичкой пользователя.
 */
export function RoutinePlacementSection({ narrative }: { narrative: NarrativeModel }) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!narrative.routine) return null;
  const routine = narrative.routine;

  return (
    <div
      className="bg-surface border-border-main mx-4 mt-4 rounded-3xl border p-5 shadow-sm"
      data-testid="narrative-routine"
    >
      <div className="flex items-center gap-2">
        <Clock size={16} className="text-primary" />
        <h3 className="text-text-primary font-serif text-[17px] font-bold">
          {t('narrative.routineTitle')}
        </h3>
      </div>

      <p className="text-text-primary mt-3 text-[13.5px] leading-relaxed font-semibold">
        {routine.stepLine}
      </p>

      {routine.compatible.length > 0 && (
        <>
          <p className="text-text-tertiary mt-4 text-[10px] font-semibold tracking-[1.2px] uppercase">
            {t('narrative.compatibleWith')}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {routine.compatible.map((chip) => (
              <span
                key={chip}
                className="flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
              >
                <Check size={10} />
                {chip}
              </span>
            ))}
          </div>
        </>
      )}

      <p
        className={clsx(
          'mt-4 text-[12px] leading-snug',
          routine.bagNoteTone === 'warn'
            ? 'font-semibold text-[#B26A00] dark:text-[#FFCC80]'
            : 'text-text-secondary',
        )}
      >
        {routine.bagNote}
      </p>
    </div>
  );
}
