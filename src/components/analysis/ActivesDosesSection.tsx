import React from 'react';
import { clsx } from 'clsx';
import { Layers, Check } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import type { ActiveBadge, NarrativeModel } from '../../services/narrative';

const BADGE_STYLE: Record<ActiveBadge, string> = {
  working: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  likely: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400',
  trace: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  marketing: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400',
  // Доля выглядит значимой, но рабочего порога нет: не зелёная галочка и не
  // «следовая», а информационный нейтральный бейдж.
  unrated: 'bg-slate-100 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
  // UV-фильтр: информационный (не «подтверждённая доза» и не «тревога») — без
  // зелёной галочки, т.к. фактическая защита по составу не измеряется.
  uv_filter: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
};

/**
 * Секция 5: «Активы и их дозы» — итоговая строка + компактные строки
 * с бейджами доз. Полный evidence-разбор остаётся в Pro.
 */
export function ActivesDosesSection({ narrative }: { narrative: NarrativeModel }) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  return (
    <div
      className="bg-surface border-border-main mx-4 mt-4 rounded-3xl border p-5 shadow-sm"
      data-testid="narrative-actives"
    >
      <div className="flex items-center gap-2">
        <Layers size={16} className="text-primary" />
        <h3 className="text-text-primary font-serif text-[17px] font-bold">
          {t('narrative.activesTitle')}
        </h3>
      </div>
      <p className="text-text-secondary mt-1 text-[12px] leading-snug">
        {narrative.activesSummary}
      </p>

      {narrative.actives.length > 0 && (
        <div className="border-border-main/40 mt-3 divide-y">
          {narrative.actives.map((a) => (
            <div key={a.name} className="py-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-text-primary text-[13px] font-bold">{a.name}</p>
                  <p className="text-text-tertiary mt-0.5 text-[11px]">{a.meta}</p>
                </div>
                <span
                  className={clsx(
                    'flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold',
                    BADGE_STYLE[a.badge],
                  )}
                >
                  {(a.badge === 'working' || a.badge === 'likely') && <Check size={10} />}
                  {a.badgeLabel}
                </span>
              </div>
              {a.gloss && (
                <p className="text-text-secondary mt-1 text-[11px] leading-snug">{a.gloss}</p>
              )}
              <p className="text-text-secondary mt-1.5 text-[12px] leading-relaxed">{a.comment}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
