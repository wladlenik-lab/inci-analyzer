import React from 'react';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import type { NarrativeModel } from '../../services/narrative';
import { ruCountForm } from '../../utils/ruCount';

/**
 * Секции 0–1: строка «РАЗБОР СОСТАВА» + чип компонентов и serif-заголовок
 * средства (архетип + категория), как в пре-дизайне.
 */
export function ResultTitleHeader({ narrative }: { narrative: NarrativeModel }) {
  const { currentAnalysis, profile } = useAppStore();
  const { t, lang } = useTranslation(profile.language);

  if (!currentAnalysis) return null;

  const ingredientCount = currentAnalysis.ingredients.length;
  const componentForms = t('narrative.componentForms') as unknown as
    | [string, string, string]
    | string;
  const componentUnit =
    Array.isArray(componentForms) && componentForms.length === 3
      ? lang === 'en'
        ? Math.abs(Math.trunc(ingredientCount)) === 1
          ? componentForms[0]
          : componentForms[2]
        : ruCountForm(ingredientCount, componentForms)
      : '';

  return (
    <div className="px-5 pt-4 lg:px-0 lg:pt-0" data-testid="narrative-title-header">
      <div className="flex items-center justify-between">
        <span className="text-text-tertiary text-[10px] font-semibold tracking-[1.5px] uppercase">
          {t('narrative.header')}
        </span>
        <span className="text-text-secondary border-border-main bg-surface flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase">
          {t('narrative.components', { count: ingredientCount, unit: componentUnit })}
        </span>
      </div>
      {/* Единственный <h1> на странице — заголовок приложения «Анализ состава» в
          шапке ResultScreen; сюда — контентный заголовок уровнем ниже (a11y). */}
      {currentAnalysis.productName && (
        <p className="text-text-tertiary mt-2 line-clamp-2 font-sans text-[13px] font-medium">
          {currentAnalysis.productName}
        </p>
      )}
      <h2 className="text-text-primary mt-0.5 font-serif text-[26px] leading-tight font-bold">
        {narrative.title}
      </h2>
      <p className="text-text-secondary mt-1 font-sans text-[12px]">{narrative.subtitle}</p>
    </div>
  );
}
