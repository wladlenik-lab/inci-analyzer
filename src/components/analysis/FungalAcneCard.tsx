import React from 'react';
import { ShieldCheck, AlertCircle } from 'lucide-react';
import type { FungalAcneAnalysis } from '../../types';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';

interface FungalAcneCardProps {
  fungalAcne?: FungalAcneAnalysis;
}

export function FungalAcneCard({ fungalAcne }: FungalAcneCardProps) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!fungalAcne) return null;

  const { isSafe, flaggedIngredients, summary } = fungalAcne;

  return (
    <div className="px-4 pt-4">
      <div className={`rounded-2xl border overflow-hidden ${isSafe ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'}`}>
        <div className={`px-4 py-3 border-b ${isSafe ? 'border-emerald-200 bg-emerald-100/50' : 'border-amber-200 bg-amber-100/50'}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {isSafe ? (
                <ShieldCheck size={18} className="text-emerald-600" />
              ) : (
                <AlertCircle size={18} className="text-amber-600" />
              )}
              <span className={`text-sm font-semibold ${isSafe ? 'text-emerald-800' : 'text-amber-800'}`}>
                {t('analysis.fungalAcne') || 'Фунгалное акне / Malassezia'}
              </span>
            </div>
            <span className={`text-xs font-bold px-2 py-1 rounded-full ${isSafe ? 'bg-emerald-200 text-emerald-800' : 'bg-amber-200 text-amber-800'}`}>
              {isSafe ? '✓ Безопасно' : '⚠ Есть риски'}
            </span>
          </div>
        </div>

        <div className="p-4">
          <p className={`text-sm mb-3 ${isSafe ? 'text-emerald-800' : 'text-amber-800'}`}>{summary}</p>

          {!isSafe && flaggedIngredients.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-text-tertiary uppercase tracking-wide">
                Компоненты, питающие Malassezia:
              </div>
              <div className="space-y-1.5">
                {flaggedIngredients.map((item, idx) => (
                  <div key={idx} className="flex items-start gap-2 p-2 rounded-lg bg-white/70">
                    <span className="text-amber-500 shrink-0">⚠️</span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-text-primary">{item.name}</div>
                      <div className="text-xs text-text-secondary">{item.reason}</div>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-amber-700 mt-2">
                Эти компоненты могут усугубить фунгальное акне. Для проблемной кожи с подозрением на Malassezia рассмотрите альтернативы.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
