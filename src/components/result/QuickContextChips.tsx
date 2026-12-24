import React from 'react';
import { Loader2, RotateCcw } from 'lucide-react';
import { clsx } from 'clsx';

export interface QuickContextState {
  sensitive: boolean;
  pregnancy: boolean;
  acne: boolean;
}

interface QuickContextChipsProps {
  value: QuickContextState;
  loading?: boolean;
  onChange: (next: QuickContextState) => void;
  t: (key: string, params?: Record<string, unknown>) => string;
}

/**
 * Stage D5 (4.4): Temporary "try under another context" preset chips on ResultScreen.
 * Recalculates the active formula verdict for Sensitive / Pregnancy / Acne-prone
 * without mutating the user's saved profile.
 */
export function QuickContextChips({ value, loading = false, onChange, t }: QuickContextChipsProps) {
  const hasAny = value.sensitive || value.pregnancy || value.acne;

  const chips: Array<{ key: keyof QuickContextState; labelKey: string }> = [
    { key: 'sensitive', labelKey: 'resultV2.quickContextSensitive' },
    { key: 'pregnancy', labelKey: 'resultV2.quickContextPregnancy' },
    { key: 'acne', labelKey: 'resultV2.quickContextAcne' },
  ];

  return (
    <div className="mx-4 mt-3 lg:mx-0" data-testid="result-quick-context">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-text-tertiary font-sans text-[11px] font-semibold tracking-[0.05em] uppercase">
          {t('resultV2.quickContextLabel')}
        </span>
        {loading ? (
          <Loader2 size={13} className="text-primary animate-spin" />
        ) : hasAny ? (
          <button
            type="button"
            data-testid="quick-context-reset"
            onClick={() => onChange({ sensitive: false, pregnancy: false, acne: false })}
            className="text-primary inline-flex items-center gap-1 font-sans text-[11px] font-semibold hover:underline"
          >
            <RotateCcw size={11} />
            {t('resultV2.quickContextReset')}
          </button>
        ) : null}
      </div>

      <div className="chip-row">
        {chips.map((chip) => {
          const active = value[chip.key];
          return (
            <button
              key={chip.key}
              type="button"
              aria-pressed={active}
              data-testid={`quick-context-${chip.key}`}
              disabled={loading}
              onClick={() => onChange({ ...value, [chip.key]: !active })}
              className={clsx(
                'min-h-8 rounded-full border px-3 py-1 font-sans text-[12px] font-medium transition-colors',
                active
                  ? 'border-primary bg-primary-soft text-primary font-semibold'
                  : 'border-border-light bg-surface text-text-secondary hover:text-text-primary',
              )}
            >
              {t(chip.labelKey)}
            </button>
          );
        })}
      </div>

      {hasAny && (
        <p className="text-text-tertiary mt-1.5 font-sans text-[11px]">
          {t('resultV2.quickContextActiveNote')}
        </p>
      )}
    </div>
  );
}
