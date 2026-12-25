import React, { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, RotateCcw, ShieldAlert } from 'lucide-react';
import { clsx } from 'clsx';
import type { AnalysisResult } from '../../types';
import {
  evaluateContextLenses,
  getContextLensOptions,
  type ContextLensId,
  type ContextLensVerdict,
} from '../../services/scoring/contextLens';

interface QuickContextChipsProps {
  analysis: AnalysisResult;
  selected: ContextLensId[];
  onChange: (next: ContextLensId[]) => void;
  language: 'ru' | 'en';
  t: (key: string, params?: Record<string, unknown>) => string;
}

const VERDICT_BADGE_STYLE: Record<ContextLensVerdict, string> = {
  good: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  caution: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/25',
  avoid: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/25',
};

const CARD_BORDER_STYLE: Record<ContextLensVerdict, string> = {
  good: 'border-emerald-500/25 bg-emerald-500/[0.04] dark:bg-emerald-950/20',
  caution: 'border-amber-500/30 bg-amber-500/[0.05] dark:bg-amber-950/20',
  avoid: 'border-red-500/30 bg-red-500/[0.05] dark:bg-red-950/20',
};

/**
 * Instant, synchronous "Try on yourself" Context Lenses (0 ms).
 * Lets the user test ANY product (manual or catalog) against specific skin/hair
 * scenarios (Acne, Fungal acne, Dry, Oily, Rosacea, Pregnancy / CGM, Color, etc.)
 * and immediately explains WHY it fits or doesn't with concrete ingredients.
 */
export function QuickContextChips({
  analysis,
  selected,
  onChange,
  language,
  t,
}: QuickContextChipsProps) {
  const options = useMemo(
    () => getContextLensOptions(analysis.productType),
    [analysis.productType],
  );
  const validIds = useMemo(() => new Set(options.map((o) => o.id)), [options]);
  const activeSelected = useMemo(
    () => selected.filter((id) => validIds.has(id)),
    [selected, validIds],
  );

  const evaluation = useMemo(() => {
    if (activeSelected.length === 0) return null;
    return evaluateContextLenses(analysis, activeSelected, language);
  }, [analysis, activeSelected, language]);

  if (analysis.ingredients.length === 0) return null;

  const toggle = (id: ContextLensId) => {
    if (activeSelected.includes(id)) {
      onChange(activeSelected.filter((item) => item !== id));
    } else {
      onChange([...activeSelected, id]);
    }
  };

  const verdictLabel = (verdict: ContextLensVerdict) =>
    verdict === 'good'
      ? t('resultV2.contextVerdictGood')
      : verdict === 'caution'
        ? t('resultV2.contextVerdictCaution')
        : t('resultV2.contextVerdictAvoid');

  return (
    <section
      className="border-border-main bg-surface mx-4 mt-3 rounded-2xl border p-3.5 lg:mx-0"
      data-testid="result-quick-context"
      aria-label={t('resultV2.quickContextLabel')}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-text-primary font-sans text-[12px] font-bold tracking-[0.02em]">
            {t('resultV2.quickContextLabel')}
          </h3>
          <p className="text-text-tertiary mt-0.5 font-sans text-[11px] leading-snug">
            {t('resultV2.quickContextHint')}
          </p>
        </div>
        {activeSelected.length > 0 && (
          <button
            type="button"
            data-testid="quick-context-reset"
            onClick={() => onChange([])}
            className="text-primary inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 font-sans text-[11px] font-semibold hover:underline"
          >
            <RotateCcw size={11} />
            {t('resultV2.quickContextReset')}
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const active = activeSelected.includes(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              data-testid={`quick-context-${opt.id}`}
              onClick={() => toggle(opt.id)}
              className={clsx(
                'min-h-8 rounded-full border px-3 py-1 font-sans text-[12px] font-medium transition-colors',
                active
                  ? 'border-primary bg-primary-soft text-primary font-semibold'
                  : 'border-border-light bg-surface-secondary/70 text-text-secondary hover:text-text-primary',
              )}
            >
              {language === 'en' ? opt.labelEn : opt.labelRu}
            </button>
          );
        })}
      </div>

      {evaluation && evaluation.items.length > 0 && (
        <div
          className={clsx(
            'mt-3 rounded-xl border p-3 transition-colors',
            CARD_BORDER_STYLE[evaluation.overallVerdict],
          )}
          data-testid="quick-context-result"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-text-secondary font-sans text-[11px] font-semibold">
              {t('resultV2.quickContextOverall')}
            </span>
            <span
              className={clsx(
                'inline-flex items-center rounded-full border px-2.5 py-0.5 font-sans text-[11px] font-bold',
                VERDICT_BADGE_STYLE[evaluation.overallVerdict],
              )}
              data-testid="quick-context-verdict"
            >
              {verdictLabel(evaluation.overallVerdict)}
            </span>
          </div>

          <ul className="mt-2.5 space-y-2.5">
            {evaluation.items.map((item) => (
              <li
                key={item.id}
                className="flex items-start gap-2"
                data-testid={`quick-context-item-${item.id}`}
              >
                {item.verdict === 'avoid' ? (
                  <ShieldAlert size={15} className="text-status-danger mt-0.5 shrink-0" />
                ) : item.verdict === 'caution' ? (
                  <AlertTriangle size={15} className="text-status-warning mt-0.5 shrink-0" />
                ) : (
                  <CheckCircle2 size={15} className="text-status-good mt-0.5 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-text-primary font-sans text-[12px] font-bold">
                      {item.label}
                    </span>
                    <span className="text-text-tertiary font-sans text-[11px]">
                      · {verdictLabel(item.verdict)}
                    </span>
                  </div>
                  <p className="text-text-secondary mt-0.5 font-sans text-[12px] leading-snug">
                    {item.summary}
                  </p>
                  {item.flaggedIngredients.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {item.flaggedIngredients.slice(0, 4).map((name) => (
                        <span
                          key={name}
                          className="rounded-md bg-amber-500/15 px-1.5 py-0.5 font-sans text-[10px] font-medium text-amber-800 dark:text-amber-300"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  )}
                  {item.verdict === 'good' && item.helpfulIngredients.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {item.helpfulIngredients.slice(0, 4).map((name) => (
                        <span
                          key={name}
                          className="rounded-md bg-emerald-500/12 px-1.5 py-0.5 font-sans text-[10px] font-medium text-emerald-800 dark:text-emerald-300"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
