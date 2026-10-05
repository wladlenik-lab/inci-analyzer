import React from 'react';
import { clsx } from 'clsx';
import { Sparkles } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import type { NarrativeModel, PromiseEvidence } from '../../services/narrative';

const EVIDENCE_META: Record<PromiseEvidence, { dashes: number; color: string; labelKey: string }> =
  {
    confirmed: { dashes: 3, color: 'bg-[#2E7D32]', labelKey: 'narrative.evidenceConfirmed' },
    likely: { dashes: 2, color: 'bg-[#E6A23C]', labelKey: 'narrative.evidenceLikely' },
    weak: { dashes: 1, color: 'bg-[#9E9E9E]', labelKey: 'narrative.evidenceWeak' },
  };

/**
 * Секция 4: «Что это сделает с кожей/волосами» — promise-карточки
 * с метром доказательности и негативные «обещания».
 */
export function SkinPromisesSection({ narrative }: { narrative: NarrativeModel }) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  const titleKey =
    narrative.config.surface === 'hair'
      ? 'narrative.promisesTitleHair'
      : narrative.config.surface === 'scalp'
        ? 'narrative.promisesTitleScalp'
        : 'narrative.promisesTitleSkin';

  return (
    <div
      className="bg-surface border-border-main mx-4 mt-4 rounded-3xl border p-5 shadow-sm"
      data-testid="narrative-promises"
    >
      <div className="flex items-center gap-2">
        <Sparkles size={16} className="text-primary" />
        <h3 className="text-text-primary font-serif text-[17px] font-bold">{t(titleKey)}</h3>
      </div>
      <p className="text-text-secondary mt-1 text-[12px] leading-snug">{narrative.effectSummary}</p>

      <div className="mt-4 space-y-3">
        {narrative.promises.map((p, idx) => {
          const meta = EVIDENCE_META[p.evidence];
          return (
            <div
              key={idx}
              className={clsx(
                'rounded-2xl border p-3.5',
                p.negative
                  ? 'border-rose-100 bg-rose-50/60 dark:border-rose-900/40 dark:bg-rose-950/20'
                  : 'border-border-light bg-surface-secondary/50',
              )}
            >
              <p className="text-text-primary text-[13px] leading-snug font-bold">{p.title}</p>
              <p className="text-text-secondary mt-1.5 text-[12px] leading-relaxed">{p.body}</p>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center gap-0.5">
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className={clsx(
                          'h-1 w-4 rounded-full',
                          i < meta.dashes ? meta.color : 'bg-black/10 dark:bg-white/10',
                          p.negative && i < meta.dashes && 'bg-[#C62828]',
                        )}
                      />
                    ))}
                  </div>
                  <span className="text-text-tertiary text-[9.5px] font-semibold tracking-[1px] uppercase">
                    {p.negative ? t('narrative.evidenceRisk') : t(meta.labelKey)}
                  </span>
                </div>
                {p.ingredients.length > 0 && (
                  <span className="text-text-tertiary truncate text-[10.5px]">
                    {p.ingredients.join(', ')}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
