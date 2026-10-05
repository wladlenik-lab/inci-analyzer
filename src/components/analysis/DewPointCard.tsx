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

const categoryConfig: Record<
  string,
  { label: string; color: string; icon: React.ReactNode; bg: string; border: string }
> = {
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
  const { tt } = useTranslation(profile.language);

  if (!weatherContext || !productType || !isHairProductType(productType)) return null;

  const cat = categoryConfig[weatherContext.category] || categoryConfig.optimal;
  const tempC = Math.round(((weatherContext.tempF - 32) * 5) / 9);

  return (
    <div className="px-4 pt-4">
      <div className={`overflow-hidden rounded-2xl border ${cat.bg} ${cat.border}`}>
        <div className={`border-b px-4 py-3 ${cat.border}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wind size={18} className={cat.color} />
              <span className={`text-sm font-semibold ${cat.color}`}>
                {tt('analysis.dewPoint', 'Точка росы и влажность')}
              </span>
            </div>
            <span className={`rounded-full bg-white/80 px-2 py-1 text-xs font-bold ${cat.color}`}>
              {cat.label}
            </span>
          </div>
        </div>

        <div className="space-y-4 p-4">
          {/* Metrics grid */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-white/60 p-2.5 text-center">
              <Thermometer size={16} className="text-text-tertiary mx-auto mb-1" />
              <div className="text-text-primary text-lg font-bold">{tempC}°C</div>
              <div className="text-text-tertiary text-[10px] tracking-wide uppercase">
                Температура
              </div>
            </div>
            <div className="rounded-xl bg-white/60 p-2.5 text-center">
              <Droplets size={16} className="text-text-tertiary mx-auto mb-1" />
              <div className="text-text-primary text-lg font-bold">{weatherContext.humidity}%</div>
              <div className="text-text-tertiary text-[10px] tracking-wide uppercase">
                Влажность
              </div>
            </div>
            <div className="rounded-xl bg-white/60 p-2.5 text-center">
              <Wind size={16} className="text-text-tertiary mx-auto mb-1" />
              <div className="text-text-primary text-lg font-bold">
                {Math.round(((weatherContext.dewPoint - 32) * 5) / 9)}°C
              </div>
              <div className="text-text-tertiary text-[10px] tracking-wide uppercase">
                Dew Point
              </div>
            </div>
          </div>

          {/* Warnings */}
          {weatherContext.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-200/50 bg-white/60 p-3">
              <div className="flex items-start gap-2">
                <CloudRain size={14} className="mt-0.5 shrink-0 text-amber-600" />
                <div className="space-y-1">
                  {weatherContext.warnings.map((w, i) => (
                    <p key={i} className="text-sm text-amber-800">
                      {w}
                    </p>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Recommendations */}
          {weatherContext.recommendations.length > 0 && (
            <div>
              <div className="text-text-tertiary mb-2 text-xs font-medium tracking-wide uppercase">
                Рекомендации по погоде:
              </div>
              <div className="space-y-1.5">
                {weatherContext.recommendations.map((rec, i) => (
                  <div key={i} className="flex items-start gap-2 text-sm">
                    <span className="mt-0.5 shrink-0 text-emerald-500">•</span>
                    <span className="text-text-secondary">{rec}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Source tag */}
          <div className="flex items-center gap-1.5">
            <span className="text-text-tertiary rounded-full bg-white/50 px-2 py-0.5 text-[10px]">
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
      <div className={`overflow-hidden rounded-2xl border ${riskClass}`}>
        <div className="flex items-center gap-2 border-b border-inherit px-4 py-3">
          <Scale size={18} />
          <span className="text-sm font-semibold">Баланс протеин / увлажнение</span>
          <span className="ml-auto rounded-full bg-white/80 px-2 py-1 text-xs font-bold">
            {pmCategoryLabels[analysis.category] || analysis.category}
          </span>
        </div>
        <div className="space-y-3 p-4">
          {analysis.explanation && (
            <p className="text-text-secondary text-sm leading-relaxed">{analysis.explanation}</p>
          )}
          {analysis.proteinIngredients.length > 0 && (
            <div>
              <div className="text-text-tertiary mb-1 text-xs font-medium uppercase">Протеины</div>
              <p className="text-sm">{analysis.proteinIngredients.join(', ')}</p>
            </div>
          )}
          {analysis.moistureIngredients.length > 0 && (
            <div>
              <div className="text-text-tertiary mb-1 text-xs font-medium uppercase">
                Увлажнители
              </div>
              <p className="text-sm">{analysis.moistureIngredients.join(', ')}</p>
            </div>
          )}
          {analysis.schedule && (
            <p className="text-text-tertiary border-t border-inherit pt-2 text-xs">
              {analysis.schedule}
            </p>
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
      <div className="border-border-main bg-surface overflow-hidden rounded-2xl border">
        <div className="border-border-main border-b px-4 py-3">
          <span className="text-text-primary text-sm font-semibold">
            Совместимость с пористостью
          </span>
        </div>
        <div className="space-y-2 p-4">
          {rows.map((row) => (
            <div key={row.key} className="flex items-center justify-between text-sm">
              <span className="text-text-secondary">{row.label}</span>
              <span
                className={
                  row.score >= 1
                    ? 'font-medium text-emerald-700'
                    : row.score < 0
                      ? 'font-medium text-amber-700'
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
      <div className="overflow-hidden rounded-2xl border border-violet-200 bg-violet-50">
        <div className="flex items-center gap-2 border-b border-violet-200 px-4 py-3">
          <Sparkles size={18} className="text-violet-700" />
          <span className="text-sm font-semibold text-violet-800">
            Совместимость с кудрями ({typeLabel})
          </span>
          <span className="ml-auto rounded-full bg-white/80 px-2 py-1 text-xs font-bold text-violet-700">
            {curlCompatibility.score}/100
          </span>
        </div>
        <div className="space-y-3 p-4">
          {curlCompatibility.compatibleTypes.length > 0 && (
            <p className="text-text-secondary text-sm">
              Также подходит:{' '}
              {curlCompatibility.compatibleTypes.map((t) => t.toUpperCase()).join(', ')}
            </p>
          )}
          {curlCompatibility.warnings.map((w, i) => (
            <p key={`w-${i}`} className="text-sm text-amber-800">
              ⚠️ {w}
            </p>
          ))}
          {curlCompatibility.recommendations.map((r, i) => (
            <p key={`r-${i}`} className="text-text-secondary text-sm">
              • {r}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}
