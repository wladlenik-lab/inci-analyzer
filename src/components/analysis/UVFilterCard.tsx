import React from 'react';
import { Sun, Waves, AlertTriangle, Shield, CheckCircle2 } from 'lucide-react';
import type { UVFilterAnalysis } from '../../types';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';

interface UVFilterCardProps {
  uvAnalysis?: UVFilterAnalysis;
  isSPF?: boolean;
}

const generationLabels: Record<number, string> = {
  1: '1-го поколения (устаревшие)',
  2: '2-го поколения (улучшенные)',
  3: '3-го поколения (современные)',
};

export function UVFilterCard({ uvAnalysis, isSPF }: UVFilterCardProps) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!uvAnalysis || !uvAnalysis.hasUVFilters) {
    if (isSPF) {
      return (
        <div className="px-4 pt-4">
          <div className="bg-red-50 rounded-2xl border border-red-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-red-200">
              <div className="flex items-center gap-2">
                <AlertTriangle size={18} className="text-red-600" />
                <span className="text-sm font-semibold text-red-700">⚠️ UV-фильтры не обнаружены</span>
              </div>
            </div>
            <div className="p-4">
              <p className="text-sm text-red-700">
                В составе заявленного SPF-средства не найдены UV-фильтры. Средство не обеспечивает защиту от солнца.
              </p>
            </div>
          </div>
        </div>
      );
    }
    return null;
  }

  const { coverage, stability, hasMineral, hasChemical, badFilters, filters, summary } = uvAnalysis;

  const coverageLabels: Record<string, { emoji: string; label: string; color: string }> = {
    none: { emoji: '❌', label: 'Нет защиты', color: 'text-red-600' },
    uvb_only: { emoji: '⚠️', label: 'Только UVB', color: 'text-amber-600' },
    uva_only: { emoji: '⚠️', label: 'Только UVA', color: 'text-amber-600' },
    broad_spectrum: { emoji: '🛡️', label: 'Широкий спектр', color: 'text-emerald-600' },
    broad_spectrum_mineral: { emoji: '🛡️', label: 'Широкий спектр (минеральный)', color: 'text-emerald-600' },
  };

  const coverageInfo = coverageLabels[coverage];
  const hasBadFilters = badFilters.length > 0;
  const allReefSafe = filters.every(f => f.reefSafe);

  return (
    <div className="px-4 pt-4">
      <div className="bg-surface rounded-2xl border border-border-light overflow-hidden">
        <div className="px-4 py-3 border-b border-border-light bg-surface-secondary/50">
          <div className="flex items-center gap-2">
            <Sun size={18} className="text-amber-500" />
            <span className="text-sm font-semibold text-text-primary">{t('analysis.uvProtection') || 'UV-защита'}</span>
          </div>
        </div>

        <div className="p-4 space-y-3">
          {/* Coverage Badge */}
          <div className="flex items-center gap-3">
            <div className={`text-2xl ${coverageInfo.color}`}>{coverageInfo.emoji}</div>
            <div>
              <div className={`text-sm font-semibold ${coverageInfo.color}`}>{coverageInfo.label}</div>
              <div className="text-xs text-text-secondary">{summary}</div>
            </div>
          </div>

          {/* Filter Types */}
          <div className="flex gap-2">
            {hasMineral && (
              <span className="px-2 py-1 rounded-lg bg-gray-100 text-xs text-gray-700 flex items-center gap-1">
                <Shield size={12} />
                Минеральные
              </span>
            )}
            {hasChemical && (
              <span className="px-2 py-1 rounded-lg bg-blue-50 text-xs text-blue-700 flex items-center gap-1">
                <Sun size={12} />
                Химические
              </span>
            )}
          </div>

          {/* Filters List */}
          {filters.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-text-tertiary uppercase tracking-wide">Обнаруженные фильтры:</div>
              {filters.map((filter, idx) => (
                <div key={idx} className="flex items-center justify-between py-1.5 px-2 rounded-lg bg-background">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${filter.type === 'mineral' ? 'bg-gray-400' : 'bg-blue-400'}`} />
                    <span className="text-sm text-text-primary">{filter.name}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className={`px-1.5 py-0.5 rounded ${filter.uvb && filter.uva ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                      {filter.uvb && filter.uva ? 'UVA+UVB' : filter.uvb ? 'UVB' : 'UVA'}
                    </span>
                    <span className="text-text-tertiary">Gen {filter.generation}</span>
                    {filter.endocrineRisk && (
                      <span className="text-red-500" title="Эндокринный риск">⚠️</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Warnings */}
          <div className="space-y-2 pt-2 border-t border-border-light">
            {hasBadFilters && (
              <div className="flex items-start gap-2 p-2 rounded-lg bg-red-50 text-xs">
                <AlertTriangle size={14} className="text-red-500 shrink-0 mt-0.5" />
                <span className="text-red-700">
                  Проблемные фильтры: {badFilters.join(', ')} — могут быть токсичны для кораллов
                </span>
              </div>
            )}
            {stability === 'unstable' && (
              <div className="flex items-start gap-2 p-2 rounded-lg bg-amber-50 text-xs">
                <AlertTriangle size={14} className="text-amber-500 shrink-0 mt-0.5" />
                <span className="text-amber-700">
                  Фильтры нестабильны под UV — требуется частое нанесение
                </span>
              </div>
            )}
            {allReefSafe ? (
              <div className="flex items-start gap-2 p-2 rounded-lg bg-emerald-50 text-xs">
                <Waves size={14} className="text-emerald-500 shrink-0 mt-0.5" />
                <span className="text-emerald-700">Reef-safe — безопасно для морской среды</span>
              </div>
            ) : (
              <div className="flex items-start gap-2 p-2 rounded-lg bg-amber-50 text-xs">
                <Waves size={14} className="text-amber-500 shrink-0 mt-0.5" />
                <span className="text-amber-700">Не reef-safe — содержит фильтры, запрещённые в некоторых странах</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
