import React from 'react';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import type { NarrativeModel } from '../../services/narrative';

/**
 * Секции 0–1: строка «РАЗБОР СОСТАВА» + чип компонентов и serif-заголовок
 * средства (архетип + категория), как в пре-дизайне.
 */
export function ResultTitleHeader({ narrative }: { narrative: NarrativeModel }) {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis) return null;

  return (
    <div className="px-5 pt-4" data-testid="narrative-title-header">
      <div className="flex items-center justify-between">
        <span className="text-text-tertiary text-[10px] font-semibold tracking-[1.5px] uppercase">
          {t('narrative.header')}
        </span>
        <span className="text-text-secondary border-border-main bg-surface flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase">
          {t('narrative.components', { count: currentAnalysis.ingredients.length })}
        </span>
      </div>
      <h1 className="text-text-primary mt-2 font-serif text-[26px] leading-tight font-bold">
        {narrative.title}
      </h1>
      <p className="text-text-secondary mt-1 font-sans text-[12px]">{narrative.subtitle}</p>
    </div>
  );
}
