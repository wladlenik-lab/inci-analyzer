import React, { useMemo } from 'react';
import { AlertTriangle, ChevronRight, Package, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router';
import type { CosmeticBagItem } from '../../types';
import { activeFamilyLabel, evaluateShelfCompatibility } from '../../services/shelfCompatibility';
import { SemanticBadge, SurfaceCard } from '../common';

interface ShelfCompatibilityCardProps {
  ingredients: readonly { name: string }[];
  cosmeticBag: readonly CosmeticBagItem[];
  language: 'ru' | 'en';
  t: (key: string, params?: Record<string, unknown>) => string;
}

/**
 * Stage D5 (4.1): Live compatibility check between the currently analyzed
 * formula and the user's active shelf (`cosmeticBag`).
 */
export function ShelfCompatibilityCard({
  ingredients,
  cosmeticBag,
  language,
  t,
}: ShelfCompatibilityCardProps) {
  const navigate = useNavigate();

  const report = useMemo(
    () =>
      evaluateShelfCompatibility(
        ingredients.map((i) => i.name),
        cosmeticBag,
      ),
    [ingredients, cosmeticBag],
  );

  if (report.status === 'empty') {
    return (
      <SurfaceCard
        subtle
        className="mx-4 mt-4 flex items-center justify-between gap-3 py-3 lg:mx-0"
        data-testid="result-shelf-compat-empty"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Package size={16} className="text-text-tertiary shrink-0" />
          <p className="text-text-secondary font-sans text-[12px] leading-snug">
            {t('resultV2.shelfCompatEmpty')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/cosmeticbag')}
          className="text-primary flex shrink-0 items-center gap-0.5 font-sans text-[12px] font-semibold hover:underline"
        >
          <span>{t('tabs.shelf')}</span>
          <ChevronRight size={14} />
        </button>
      </SurfaceCard>
    );
  }

  const dupLabels = report.duplicates.map((d) => activeFamilyLabel(d.family, language));

  return (
    <SurfaceCard className="mx-4 mt-4 space-y-2.5 lg:mx-0" data-testid="result-shelf-compat">
      <div className="flex items-start gap-2.5">
        <div
          className={
            report.status === 'conflict'
              ? 'bg-status-warning-light text-status-warning flex h-8 w-8 shrink-0 items-center justify-center rounded-xl'
              : 'bg-status-good-light text-status-good flex h-8 w-8 shrink-0 items-center justify-center rounded-xl'
          }
        >
          {report.status === 'conflict' ? <AlertTriangle size={16} /> : <ShieldCheck size={16} />}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="heading-ui text-text-primary text-[14px]">
            {t('resultV2.shelfCompatTitle')}
          </h3>
          <p className="text-text-secondary mt-0.5 font-sans text-[12px] leading-snug">
            {report.status === 'conflict'
              ? t('resultV2.shelfCompatConflicts')
              : t('resultV2.shelfCompatClean')}
          </p>
        </div>
      </div>

      {report.conflicts.length > 0 && (
        <ul className="divide-border-light border-border-light divide-y rounded-xl border">
          {report.conflicts.slice(0, 4).map((c, idx) => (
            <li
              key={`${c.shelfItemId}-${c.candidateFamily}-${c.shelfFamily}-${idx}`}
              className="px-3 py-2.5"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <SemanticBadge tone={c.severity === 'high' ? 'danger' : 'warning'}>
                  {activeFamilyLabel(c.candidateFamily, language)} ×{' '}
                  {activeFamilyLabel(c.shelfFamily, language)}
                </SemanticBadge>
                <span className="text-text-primary truncate font-sans text-[12px] font-semibold">
                  {c.shelfItemName}
                </span>
              </div>
              <p className="text-text-secondary mt-1 font-sans text-[12px] leading-snug">
                {language === 'en' ? c.adviceEn : c.adviceRu}
              </p>
            </li>
          ))}
        </ul>
      )}

      {dupLabels.length > 0 && (
        <div className="text-text-secondary flex flex-wrap items-center gap-1.5 font-sans text-[11px]">
          <span>{t('resultV2.shelfCompatDuplicates', { actives: dupLabels.join(', ') })}</span>
        </div>
      )}
    </SurfaceCard>
  );
}
