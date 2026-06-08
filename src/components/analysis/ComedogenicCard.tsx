import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { ComedogenicAnalysis } from '../../types';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';

interface ComedogenicCardProps {
  comedogenicAnalysis?: ComedogenicAnalysis;
}

const riskConfig = {
  none: { emoji: '✅', color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-200', label: 'Нет риска' },
  low: { emoji: '🟡', color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-200', label: 'Низкий риск' },
  moderate: { emoji: '🟠', color: 'text-orange-600', bg: 'bg-orange-50', border: 'border-orange-200', label: 'Средний риск' },
  high: { emoji: '🔴', color: 'text-red-600', bg: 'bg-red-50', border: 'border-red-200', label: 'Высокий риск' },
  very_high: { emoji: '⛔', color: 'text-red-700', bg: 'bg-red-100', border: 'border-red-300', label: 'Очень высокий риск' },
};

const ratingBars = [
  { value: 0, label: '0', color: 'bg-emerald-400' },
  { value: 1, label: '1', color: 'bg-green-400' },
  { value: 2, label: '2', color: 'bg-lime-400' },
  { value: 3, label: '3', color: 'bg-yellow-400' },
  { value: 4, label: '4', color: 'bg-orange-400' },
  { value: 5, label: '5', color: 'bg-red-400' },
];

export function ComedogenicCard({ comedogenicAnalysis }: ComedogenicCardProps) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!comedogenicAnalysis) return null;

  const { productIndex, riskLevel, flaggedIngredients, summary } = comedogenicAnalysis;
  const config = riskConfig[riskLevel];

  const getIcon = () => {
    if (riskLevel === 'none' || riskLevel === 'low') return CheckCircle2;
    if (riskLevel === 'moderate') return AlertCircle;
    return AlertTriangle;
  };

  const Icon = getIcon();

  return (
    <div className="px-4 pt-4">
      <div className={`rounded-2xl border overflow-hidden ${config.bg} ${config.border}`}>
        <div className={`px-4 py-3 border-b ${config.border}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Icon size={18} className={config.color} />
              <span className={`text-sm font-semibold ${config.color}`}>
                {t('analysis.comedogenic') || 'Комедогенность'}
              </span>
            </div>
            <span className={`text-xs font-bold px-2 py-1 rounded-full bg-white/80 ${config.color}`}>
              {config.emoji} {config.label}
            </span>
          </div>
        </div>

        <div className="p-4">
          <p className={`text-sm mb-3 ${config.color}`}>{summary}</p>

          {/* Product Index Visual */}
          <div className="mb-4">
            <div className="flex items-center justify-between text-xs text-text-tertiary mb-1">
              <span>Индекс комедогенности</span>
              <span className={`font-semibold ${config.color}`}>{productIndex.toFixed(1)}/5</span>
            </div>
            <div className="flex h-2 rounded-full overflow-hidden bg-gray-200">
              {ratingBars.map((bar, idx) => (
                <div
                  key={idx}
                  className={`flex-1 ${bar.color} ${idx < ratingBars.length - 1 ? 'border-r border-white' : ''}`}
                  style={{ opacity: productIndex >= bar.value ? 1 : 0.3 }}
                />
              ))}
            </div>
            <div className="flex justify-between text-[10px] text-text-tertiary mt-1">
              <span>Безопасно</span>
              <span>Высокий риск</span>
            </div>
          </div>

          {/* Flagged Ingredients */}
          {flaggedIngredients.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-text-tertiary uppercase tracking-wide">
                Комедогенные компоненты:
              </div>
              <div className="grid grid-cols-2 gap-2">
                {flaggedIngredients.map((item, idx) => {
                  const itemRisk = item.rating >= 4 ? 'bg-red-100 text-red-700' : item.rating >= 3 ? 'bg-orange-100 text-orange-700' : 'bg-amber-100 text-amber-700';
                  return (
                    <div key={idx} className={`flex items-center justify-between p-2 rounded-lg bg-white/70 ${itemRisk.split(' ')[0]}`}>
                      <span className="text-sm text-text-primary truncate">{item.name}</span>
                      <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${itemRisk}`}>
                        {item.rating}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-text-secondary mt-2">
                Рейтинг 0-2: безопасно для большинства | 3-4: риск для проблемной кожи | 5: высокий риск
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
