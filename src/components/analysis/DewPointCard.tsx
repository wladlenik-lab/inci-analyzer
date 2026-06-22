import React from 'react';
import { Cloud, CloudRain, Sun, Droplets, Thermometer, Wind, Scale, Sparkles } from 'lucide-react';
import type { AnalysisResult } from '../../types';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import { isHairProductType } from '../../services/hair';

interface DewPointCardProps {
  weatherContext?: AnalysisResult['weatherContext'];
  productType?: string;
}

const categoryConfig: Record<string, { label: string; color: string; icon: React.ReactNode; bg: string; border: string }> = {
  very_dry: {
    label: 'Очень сухо',
    color: 'text-amber-700',
    icon: <Sun size={18} />,
    bg: 'bg-amber-50',
    border: 'border-amber-200',
  },
  optimal: {
    label: 'Оптимально',
    color: 'text-emerald-700',
    icon: <Cloud size={18} />,
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
  },
  high_humidity: {
    label: 'Высокая влажность',
    color: 'text-blue-700',
    icon: <Droplets size={18} />,
    bg: 'bg-blue-50',
    border: 'border-blue-200',
  },
  very_humid: {
    label: 'Очень влажно',
    color: 'text-indigo-700',
    icon: <CloudRain size={18} />,
    bg: 'bg-indigo-50',
    border: 'border-indigo-200',
  },
};

export function DewPointCard({ weatherContext, productType }: DewPointCardProps) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!weatherContext || !productType || !isHairProductType(productType)) return null;

  const cat = categoryConfig[weatherContext.category] || categoryConfig.optimal;
  const tempC = Math.round((weatherContext.tempF - 32) * 5 / 9);

  return (
    <div className="px-4 pt-4">
      <div className={`rounded-2xl border overflow-hidden ${cat.bg} ${cat.border}`}>
        <div className={`px-4 py-3 border-b ${cat.border}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wind size={18} className={cat.color} />
              <span className={`text-sm font-semibold ${cat.color}`}>
                {t('analysis.dewPoint') || 'Точка росы и влажность'}
              </span>
            </div>
            <span className={`text-xs font-bold px-2 py-1 rounded-full bg-white/80 ${cat.color}`}>
              {cat.label}
            </span>
          </div>
        </div>

        <div className="p-4 space-y-4">
          {/* Metrics grid */}
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-white/60 rounded-xl p-2.5 text-center">
              <Thermometer size={16} className="mx-auto mb-1 text-text-tertiary" />
              <div className="text-lg font-bold text-text-primary">{tempC}°C</div>
              <div className="text-[10px] text-text-tertiary uppercase tracking-wide">Температура</div>
            </div>
            <div className="bg-white/60 rounded-xl p-2.5 text-center">
              <Droplets size={16} className="mx-auto mb-1 text-text-tertiary" />
              <div className="text-lg font-bold text-text-primary">{weatherContext.humidity}%</div>
              <div className="text-[10px] text-text-tertiary uppercase tracking-wide">Влажность</div>
            </div>
            <div className="bg-white/60 rounded-xl p-2.5 text-center">
              <Wind size={16} className="mx-auto mb-1 text-text-tertiary" />
              <div className="text-lg font-bold text-text-primary">{Math.round((weatherContext.dewPoint - 32) * 5 / 9)}°C</div>
              <div className="text-[10px] text-text-tertiary uppercase tracking-wide">Dew Point</div>
            </div>
          </div>

          {/* Warnings */}
          {weatherContext.warnings.length > 0 && (
            <div className="p-3 rounded-xl bg-white/60 border border-amber-200/50">
              <div className="flex items-start gap-2">
                <CloudRain size={14} className="text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  {weatherContext.warnings.map((w, i) => (
                    <p key={i} className="text-sm text-amber-800">{w}</p>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Recommendations */}
          {weatherContext.recommendations.length > 0 && (
            <div>
              <div className="text-xs font-medium text-text-tertiary uppercase tracking-wide mb-2">
                Рекомендации по погоде:
              </div>
              <div className="space-y-1.5">
                {weatherContext.recommendations.map((rec, i) => (
                  <div key={i} className="flex items-start gap-2 text-sm">
                    <span className="text-emerald-500 shrink-0 mt-0.5">•</span>
                    <span className="text-text-secondary">{rec}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Source tag */}
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-text-tertiary bg-white/50 px-2 py-0.5 rounded-full">
              {weatherContext.source === 'api' ? 'Данные по геолокации' : 'Сезонная оценка'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

const pmCategoryLabels: Record<string, string> = {
  protein_heavy: 'Протеиновый',
  balanced: 'Сбалансированный',
  moisture_heavy: 'Увлажняющий',
};

const pmRiskColors: Record<string, string> = {
  low: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  medium: 'text-amber-700 bg-amber-50 border-amber-200',
  high: 'text-rose-700 bg-rose-50 border-rose-200',
};

export function ProteinMoistureCard({
  analysis,
  productType,
}: {
  analysis?: AnalysisResult['proteinMoistureAnalysis'];
  productType?: string;
}) {
  if (!analysis || !productType || !isHairProductType(productType)) return null;
  const riskClass = pmRiskColors[analysis.risk] || pmRiskColors.low;
  return (
    <div className="px-4 pt-4">
      <div className={`rounded-2xl border overflow-hidden ${riskClass}`}>
        <div className="px-4 py-3 border-b border-inherit flex items-center gap-2">
          <Scale size={18} />
          <span className="text-sm font-semibold">Баланс протеин / увлажнение</span>
          <span className="ml-auto text-xs font-bold px-2 py-1 rounded-full bg-white/80">
            {pmCategoryLabels[analysis.category] || analysis.category}
          </span>
        </div>
        <div className="p-4 space-y-3">
          {analysis.explanation && (
            <p className="text-sm text-text-secondary leading-relaxed">{analysis.explanation}</p>
          )}
          {analysis.proteinIngredients.length > 0 && (
            <div>
              <div className="text-xs font-medium text-text-tertiary uppercase mb-1">Протеины</div>
              <p className="text-sm">{analysis.proteinIngredients.join(', ')}</p>
            </div>
          )}
          {analysis.moistureIngredients.length > 0 && (
            <div>
              <div className="text-xs font-medium text-text-tertiary uppercase mb-1">Увлажнители</div>
              <p className="text-sm">{analysis.moistureIngredients.join(', ')}</p>
            </div>
          )}
          {analysis.schedule && (
            <p className="text-xs text-text-tertiary border-t border-inherit pt-2">{analysis.schedule}</p>
          )}
        </div>
      </div>
    </div>
  );
}

export function HairPorosityMatchCard({
  porosityMatch,
  productType,
}: {
  porosityMatch?: AnalysisResult['hairPorosityMatch'];
  productType?: string;
}) {
  if (!porosityMatch || !productType || !isHairProductType(productType)) return null;

  const rows = [
    { key: 'low', label: 'Низкая пористость', score: porosityMatch.low },
    { key: 'medium', label: 'Средняя', score: porosityMatch.medium },
    { key: 'high', label: 'Высокая', score: porosityMatch.high },
  ];

  return (
    <div className="px-4 pt-4">
      <div className="rounded-2xl border border-border-main bg-surface overflow-hidden">
        <div className="px-4 py-3 border-b border-border-main">
          <span className="text-sm font-semibold text-text-primary">Совместимость с пористостью</span>
        </div>
        <div className="p-4 space-y-2">
          {rows.map((row) => (
            <div key={row.key} className="flex items-center justify-between text-sm">
              <span className="text-text-secondary">{row.label}</span>
              <span
                className={
                  row.score >= 1
                    ? 'text-emerald-700 font-medium'
                    : row.score < 0
                      ? 'text-amber-700 font-medium'
                      : 'text-text-tertiary'
                }
              >
                {row.score >= 1 ? 'Подходит' : row.score < 0 ? 'Осторожно' : 'Нейтрально'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CurlCompatibilityCard({
  curlCompatibility,
  productType,
}: {
  curlCompatibility?: AnalysisResult['curlCompatibility'];
  productType?: string;
}) {
  if (!curlCompatibility || !productType || !isHairProductType(productType)) return null;
  const typeLabel = curlCompatibility.userCurlType.toUpperCase();
  return (
    <div className="px-4 pt-4">
      <div className="rounded-2xl border border-violet-200 bg-violet-50 overflow-hidden">
        <div className="px-4 py-3 border-b border-violet-200 flex items-center gap-2">
          <Sparkles size={18} className="text-violet-700" />
          <span className="text-sm font-semibold text-violet-800">
            Совместимость с кудрями ({typeLabel})
          </span>
          <span className="ml-auto text-xs font-bold text-violet-700 bg-white/80 px-2 py-1 rounded-full">
            {curlCompatibility.score}/100
          </span>
        </div>
        <div className="p-4 space-y-3">
          {curlCompatibility.compatibleTypes.length > 0 && (
            <p className="text-sm text-text-secondary">
              Также подходит:{' '}
              {curlCompatibility.compatibleTypes.map((t) => t.toUpperCase()).join(', ')}
            </p>
          )}
          {curlCompatibility.warnings.map((w, i) => (
            <p key={`w-${i}`} className="text-sm text-amber-800">⚠️ {w}</p>
          ))}
          {curlCompatibility.recommendations.map((r, i) => (
            <p key={`r-${i}`} className="text-sm text-text-secondary">• {r}</p>
          ))}
        </div>
      </div>
    </div>
  );
}
