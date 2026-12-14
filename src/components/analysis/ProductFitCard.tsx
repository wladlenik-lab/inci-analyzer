import React from 'react';
import { Package, CheckCircle2, XCircle, Sparkles, AlertCircle, AlertTriangle } from 'lucide-react';
import type { ProductTypeScore } from '../../types';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';

interface ProductFitCardProps {
  productFit?: ProductTypeScore;
}

const categoryLabels: Record<string, string> = {
  cleanser: 'Очищающее средство',
  serum: 'Сыворотка',
  moisturizer: 'Увлажняющий крем',
  sunscreen: 'Солнцезащита (SPF)',
  toner: 'Тонер',
  mask: 'Маска',
  exfoliant: 'Эксфолиант',
  'eye cream': 'Крем для глаз',
  other: 'Другое',
};

const getFitColor = (score: number) => {
  if (score >= 80)
    return {
      bg: 'bg-emerald-50',
      border: 'border-emerald-200',
      text: 'text-emerald-700',
      bar: 'bg-emerald-500',
    };
  if (score >= 60)
    return {
      bg: 'bg-green-50',
      border: 'border-green-200',
      text: 'text-green-700',
      bar: 'bg-green-500',
    };
  if (score >= 40)
    return {
      bg: 'bg-amber-50',
      border: 'border-amber-200',
      text: 'text-amber-700',
      bar: 'bg-amber-500',
    };
  if (score >= 20)
    return {
      bg: 'bg-orange-50',
      border: 'border-orange-200',
      text: 'text-orange-700',
      bar: 'bg-orange-500',
    };
  return { bg: 'bg-red-50', border: 'border-red-200', text: 'text-red-700', bar: 'bg-red-500' };
};

const getFitLabel = (score: number) => {
  if (score >= 80) return 'Отличное соответствие';
  if (score >= 60) return 'Хорошее соответствие';
  if (score >= 40) return 'Умеренное соответствие';
  if (score >= 20) return 'Слабое соответствие';
  return 'Не соответствует';
};

export function ProductFitCard({ productFit }: ProductFitCardProps) {
  const { profile, currentAnalysis } = useAppStore();
  const { t, tt } = useTranslation(profile.language);

  if (!productFit) return null;

  const {
    category,
    fitScore,
    requiredPresent,
    requiredMissing,
    niceToHavePresent,
    niceToHaveMissing,
    redFlags,
    summary,
  } = productFit;
  const colors = getFitColor(fitScore);

  // Comedogenic mini data
  const hasComedogenic = (currentAnalysis?.comedogenic?.length ?? 0) > 0;
  const highComedogenic = currentAnalysis?.comedogenic?.some((c) => c.rating >= 4);
  const comedogenicCount = currentAnalysis?.comedogenic?.length ?? 0;

  // BHT / Alcohol Denat warnings from analysis warnings array
  const warnings = currentAnalysis?.warnings ?? [];
  const bhtWarning = warnings.find((w) => w.toLowerCase().includes('bht'));
  const alcoholWarning = warnings.find((w) => {
    const lower = w.toLowerCase();
    return (
      lower.includes('алкогол') ||
      lower.includes('спирт') ||
      lower.includes('alcohol') ||
      lower.includes('denat')
    );
  });

  // Goal/archetype tag
  const archetype = currentAnalysis?.productProfile?.archetypeLabelRu;

  return (
    <div className="px-4 pt-4">
      <div className={`overflow-hidden rounded-2xl border ${colors.bg} ${colors.border}`}>
        <div className={`border-b px-4 py-3 ${colors.border}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Package size={18} className={colors.text} />
              <span className={`text-sm font-semibold ${colors.text}`}>
                {tt('analysis.productFit', 'Соответствие категории')}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {archetype && (
                <span
                  className={`rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-semibold ${colors.text}`}
                >
                  {archetype}
                </span>
              )}
              <span
                className={`rounded-full bg-white/80 px-2 py-1 text-xs font-bold ${colors.text}`}
              >
                {categoryLabels[category] || category}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-4 p-4">
          {/* Score Bar */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-text-tertiary text-xs">{t('narrative.fitLevel')}</span>
              <span className={`text-lg font-bold ${colors.text}`}>{fitScore}%</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-gray-200">
              <div
                className={`h-full ${colors.bar} transition-all duration-500`}
                style={{ width: `${fitScore}%` }}
              />
            </div>
            <p className={`mt-1 text-xs ${colors.text}`}>{getFitLabel(fitScore)}</p>
          </div>

          <p className="text-text-secondary text-sm">{summary}</p>

          {/* Comedogenic Mini Indicator */}
          {hasComedogenic && (
            <div
              className={`flex items-center gap-2 rounded-lg p-2.5 ${highComedogenic ? 'border border-red-200 bg-red-100' : 'border border-amber-200 bg-amber-50'}`}
            >
              <AlertTriangle
                size={14}
                className={highComedogenic ? 'text-red-500' : 'text-amber-500'}
              />
              <span
                className={`text-xs font-medium ${highComedogenic ? 'text-red-700' : 'text-amber-700'}`}
              >
                {highComedogenic
                  ? `🔴 ${comedogenicCount} высококомедогенных компонентов`
                  : `🟡 ${comedogenicCount} комедогенных компонентов (умеренный риск)`}
              </span>
            </div>
          )}

          {/* BHT Warning */}
          {bhtWarning && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-100 p-2.5">
              <AlertTriangle size={14} className="text-amber-600" />
              <span className="text-xs font-medium text-amber-700">
                ⚠️ Содержит BHT — синтетический антиоксидант
              </span>
            </div>
          )}

          {/* Alcohol Denat Warning */}
          {alcoholWarning && (
            <div className="flex items-center gap-2 rounded-lg border border-orange-200 bg-orange-100 p-2.5">
              <AlertTriangle size={14} className="text-orange-600" />
              <span className="text-xs font-medium text-orange-700">
                ⚠️ Содержит сушащий спирт (Alcohol Denat)
              </span>
            </div>
          )}

          {/* Seasonal Advice — non-critical contextual tips */}
          {warnings
            .filter((w) => /^[\u2600\u2744]/.test(w))
            .map((w, i) => (
              <div
                key={`season-${i}`}
                className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 p-2.5"
              >
                <span className="shrink-0 text-sm">{w[0]}</span>
                <span className="text-xs font-medium text-sky-800">{w.slice(2)}</span>
              </div>
            ))}

          {/* Required Functions */}
          {(requiredPresent.length > 0 || requiredMissing.length > 0) && (
            <div>
              <div className="text-text-tertiary mb-2 text-xs font-medium tracking-wide uppercase">
                Обязательные свойства:
              </div>
              <div className="space-y-1">
                {requiredPresent.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2 text-sm">
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-500" />
                    <span className="text-text-primary">{item}</span>
                  </div>
                ))}
                {requiredMissing.map((item, idx) => (
                  <div key={`miss-${idx}`} className="flex items-center gap-2 text-sm">
                    <XCircle size={14} className="shrink-0 text-red-400" />
                    <span className="text-text-secondary line-through">{item}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Nice to Have */}
          {(niceToHavePresent.length > 0 || niceToHaveMissing.length > 0) && (
            <div>
              <div className="text-text-tertiary mb-2 text-xs font-medium tracking-wide uppercase">
                Дополнительные свойства:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {niceToHavePresent.map((item, idx) => (
                  <span
                    key={idx}
                    className="rounded-lg bg-emerald-100 px-2 py-1 text-xs text-emerald-700"
                  >
                    <Sparkles size={10} className="mr-1 inline" />
                    {item}
                  </span>
                ))}
                {niceToHaveMissing.map((item, idx) => (
                  <span
                    key={`miss-${idx}`}
                    className="rounded-lg bg-gray-100 px-2 py-1 text-xs text-gray-500 line-through"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Red Flags */}
          {redFlags.length > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3">
              <div className="mb-2 flex items-center gap-2">
                <AlertCircle size={14} className="text-red-500" />
                <span className="text-xs font-medium text-red-700">{t('narrative.redFlags')}</span>
              </div>
              <ul className="space-y-1">
                {redFlags.map((flag, idx) => (
                  <li key={idx} className="flex items-start gap-1.5 text-xs text-red-600">
                    <span className="shrink-0">•</span>
                    <span>{flag}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
