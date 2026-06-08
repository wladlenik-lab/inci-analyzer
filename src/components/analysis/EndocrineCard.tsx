import React from 'react';
import { AlertTriangle, AlertOctagon, Info } from 'lucide-react';
import type { EndocrineAnalysis } from '../../types';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';

interface EndocrineCardProps {
  endocrine?: EndocrineAnalysis;
}

const severityConfig = {
  high: { color: 'text-red-600', bg: 'bg-red-50', border: 'border-red-200', icon: AlertOctagon, label: 'Высокий риск' },
  medium: { color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-200', icon: AlertTriangle, label: 'Средний риск' },
  low: { color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200', icon: Info, label: 'Низкий риск' },
};

export function EndocrineCard({ endocrine }: EndocrineCardProps) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!endocrine) return null;

  const { hasDisruptors, disruptors, severityScore, summary } = endocrine;

  if (!hasDisruptors) {
    return (
      <div className="px-4 pt-4">
        <div className="bg-emerald-50 rounded-2xl border border-emerald-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-emerald-200 bg-emerald-100/50">
            <div className="flex items-center gap-2">
              <span className="text-lg">🛡️</span>
              <span className="text-sm font-semibold text-emerald-800">{t('analysis.endocrine') || 'Эндокринная безопасность'}</span>
            </div>
          </div>
          <div className="p-4">
            <p className="text-sm text-emerald-700">
              {summary || 'Эндокринных дизрапторов не обнаружено. Средство безопасно с точки зрения гормонального воздействия.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const Icon = severityScore >= 7 ? severityConfig.high.icon : severityScore >= 4 ? severityConfig.medium.icon : severityConfig.low.icon;
  const config = severityScore >= 7 ? severityConfig.high : severityScore >= 4 ? severityConfig.medium : severityConfig.low;

  return (
    <div className="px-4 pt-4">
      <div className={`rounded-2xl border overflow-hidden ${config.bg} ${config.border}`}>
        <div className={`px-4 py-3 border-b ${config.border} ${config.bg}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Icon size={18} className={config.color} />
              <span className={`text-sm font-semibold ${config.color}`}>
                {t('analysis.endocrine') || 'Эндокринные дизрапторы'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-xs font-bold ${config.color}`}>
                Severity: {severityScore}/10
              </span>
            </div>
          </div>
        </div>

        <div className="p-4">
          <p className={`text-sm mb-3 ${config.color}`}>{summary}</p>

          <div className="space-y-2">
            <div className="text-xs font-medium text-text-tertiary uppercase tracking-wide">
              Выявленные дизрапторы:
            </div>
            {disruptors.map((d, idx) => {
              const sev = severityConfig[d.severity];
              const SevIcon = sev.icon;
              return (
                <div key={idx} className={`p-3 rounded-lg bg-white/70 border ${sev.border}`}>
                  <div className="flex items-start gap-2">
                    <SevIcon size={14} className={`${sev.color} shrink-0 mt-0.5`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-text-primary">{d.name}</span>
                        <span className={`text-xs px-1.5 py-0.5 rounded ${sev.bg} ${sev.color}`}>
                          {sev.label}
                        </span>
                      </div>
                      <p className="text-xs text-text-secondary mt-1">{d.note}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-3 p-2 rounded-lg bg-amber-50 border border-amber-200">
            <p className="text-xs text-amber-700">
              <strong>⚠️ Важно:</strong> Эндокринные дизрапторы могут влиять на гормональный баланс. 
              При беременности, проблемах с щитовидной железой или гормональных нарушениях проконсультируйтесь с врачом.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
