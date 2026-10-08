import React, { useState } from 'react';
import { clsx } from 'clsx';
import { AlertTriangle, ChevronDown, Info, ShieldCheck } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import type { NarrativeModel } from '../../services/narrative';
import { CollapsibleProse } from '../common/CollapsibleProse';

/**
 * Секция 6: «На что обратить внимание» — amber-карточки с action-строкой
 * и нейтральная карточка «компоненты без открытых данных».
 */
export function AttentionSection({ narrative }: { narrative: NarrativeModel }) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);

  return (
    <div
      className="bg-surface border-border-main mx-4 mt-4 rounded-3xl border p-5 shadow-sm"
      data-testid="narrative-attention"
    >
      <div className="flex items-center gap-2">
        <AlertTriangle size={16} className="text-[#B26A00]" />
        <h3 className="text-text-primary font-serif text-[17px] font-bold">
          {t('narrative.attentionTitle')}
        </h3>
      </div>

      <div className="mt-4 space-y-3">
        {narrative.attention.map((card, idx) => (
          <div
            key={idx}
            className={clsx(
              'rounded-2xl border p-3.5',
              card.kind === 'warning'
                ? 'border-amber-200/70 bg-amber-50/70 dark:border-amber-900/40 dark:bg-amber-950/20'
                : 'border-border-light bg-surface-secondary/60',
            )}
          >
            <div className="flex items-start gap-2">
              {card.kind === 'warning' ? (
                <AlertTriangle size={14} className="mt-0.5 shrink-0 text-[#B26A00]" />
              ) : narrative.attention.length === 1 && !card.expandable ? (
                <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" />
              ) : (
                <Info size={14} className="text-text-tertiary mt-0.5 shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-text-primary text-[13px] leading-snug font-bold">{card.title}</p>
                {card.body && (
                  <CollapsibleProse
                    text={card.body}
                    lines={3}
                    className="text-text-secondary mt-1.5 text-[12px] leading-relaxed"
                  />
                )}
                {card.action && card.expandable && card.expandable.length > 0 ? (
                  <button
                    onClick={() => setExpandedIdx(expandedIdx === idx ? null : idx)}
                    className="text-primary mt-2 flex items-center gap-1 text-[12px] font-semibold"
                    aria-expanded={expandedIdx === idx}
                  >
                    {card.action}
                    <ChevronDown
                      size={12}
                      className={clsx('transition-transform', expandedIdx === idx && 'rotate-180')}
                    />
                  </button>
                ) : card.action ? (
                  <p className="text-text-primary mt-2 text-[12px] font-semibold">
                    → {card.action}
                  </p>
                ) : null}
                {expandedIdx === idx && card.expandable && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {card.expandable.map((name) => (
                      <span
                        key={name}
                        className="bg-surface text-text-secondary border-border-main rounded-full border px-2 py-0.5 text-[10px] uppercase"
                      >
                        {name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
