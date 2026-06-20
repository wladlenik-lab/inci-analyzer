import React from 'react';
import { Beaker, CheckCircle2, AlertCircle, XCircle } from 'lucide-react';
import type { ConcentrationAnalysis } from '../../types';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';

interface ConcentrationCardProps {
  concentrationAnalysis?: ConcentrationAnalysis;
}

const rangeConfig = {
  true: { icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-200', label: 'В оптимальном диапазоне' },
  false: { icon: AlertCircle, color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-200', label: 'Вне рекомендуемого диапазона' },
  null: { icon: XCircle, color: 'text-gray-500', bg: 'bg-gray-50', border: 'border-gray-200', label: 'Нет данных о диапазоне' },
};

function getRangeConfig(withinRange: boolean | null | undefined) {
  if (withinRange === true) return rangeConfig.true;
  if (withinRange === false) return rangeConfig.false;
  return rangeConfig.null;
}

export function ConcentrationCard({ concentrationAnalysis }: ConcentrationCardProps) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!concentrationAnalysis) return null;

  const { detected, keyActives } = concentrationAnalysis;
  const hasConcentrations = detected.length > 0 || keyActives.length > 0;

  if (!hasConcentrations) {
    return (
      <div className="px-4 pt-4">
        <div className="bg-gray-50 rounded-2xl border border-gray-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200">
            <div className="flex items-center gap-2">
              <Beaker size={18} className="text-gray-500" />
              <span className="text-sm font-semibold text-gray-700">{t('analysis.concentration')}</span>
            </div>
          </div>
          <div className="p-4">
            <p className="text-sm text-gray-600">
              Концентрации не указаны в составе. Составитель не раскрывает % содержания активных компонентов.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 pt-4">
      <div className="bg-surface rounded-2xl border border-border-light overflow-hidden">
        <div className="px-4 py-3 border-b border-border-light bg-surface-secondary/50">
          <div className="flex items-center gap-2">
            <Beaker size={18} className="text-primary" />
            <span className="text-sm font-semibold text-text-primary">{t('analysis.concentration')}</span>
          </div>
        </div>

        <div className="p-4 space-y-4">
          {/* Detected Concentrations */}
          {detected.length > 0 && (
            <div>
              <div className="text-xs font-medium text-text-tertiary uppercase tracking-wide mb-2">
                Обнаруженные концентрации:
              </div>
              <div className="space-y-1.5">
                {detected.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2 rounded-lg bg-background">
                    <span className="text-sm text-text-primary">{item.ingredient}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-text-secondary">
                        {item.numericValue !== null ? `${item.numericValue}%` : item.rawValue}
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded ${item.confidence === 'high' ? 'bg-emerald-100 text-emerald-700' : item.confidence === 'medium' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600'}`}>
                        {item.confidence === 'high' ? '✓' : item.confidence === 'medium' ? '~' : '?'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Key Actives with Range Check */}
          {keyActives.length > 0 && (
            <div>
              <div className="text-xs font-medium text-text-tertiary uppercase tracking-wide mb-2">
                Активы — проверка концентрации:
              </div>
              <div className="space-y-2">
                {keyActives.map((active, idx) => {
                  const range = getRangeConfig(active.withinRange);
                  const Icon = range.icon;
                  return (
                    <div key={idx} className={`p-3 rounded-lg border ${range.bg} ${range.border}`}>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-text-primary">{active.name}</span>
                        <span className={`text-xs font-semibold ${range.color}`}>{active.estimatedPct}</span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <Icon size={12} className={range.color} />
                        <span className={`text-xs ${range.color}`}>{range.label}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <p className="text-xs text-text-tertiary">
            Концентрации определены из INCI-списка. ✓ = высокая уверенность, ~ = средняя, ? = низкая.
          </p>
        </div>
      </div>
    </div>
  );
}
