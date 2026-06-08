import React from 'react';
import { Clock, AlertTriangle, Zap, CheckCircle2, Copy, X, Lightbulb } from 'lucide-react';
import type { IngredientRoutineAnalysis, IngredientConflict, IngredientSynergy } from '../../types';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';

interface RoutineCardProps {
  routineAnalysis?: IngredientRoutineAnalysis;
}

function conflictTypeConfig(t: (k: string) => any) {
  return {
    dangerous: { icon: AlertTriangle, color: 'text-red-600', bg: 'bg-red-50', border: 'border-red-200', label: t('cosmeticBag.conflictTypeDangerous') },
    ineffective: { icon: X, color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-200', label: t('cosmeticBag.conflictTypeIneffective') },
    irritating: { icon: AlertTriangle, color: 'text-orange-600', bg: 'bg-orange-50', border: 'border-orange-200', label: t('cosmeticBag.conflictTypeIrritating') },
    redundant: { icon: Copy, color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200', label: t('cosmeticBag.conflictTypeRedundant') },
  };
}

function severityConfig(t: (k: string) => any) {
  return {
    high: { badge: 'bg-red-100 text-red-700', label: t('cosmeticBag.severityHigh') },
    medium: { badge: 'bg-amber-100 text-amber-700', label: t('cosmeticBag.severityMedium') },
    low: { badge: 'bg-blue-100 text-blue-700', label: t('cosmeticBag.severityLow') },
  };
}

export function RoutineCard({ routineAnalysis }: RoutineCardProps) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!routineAnalysis) return null;

  const conflictCfg = conflictTypeConfig(t);
  const severityCfg = severityConfig(t);

  const { conflicts, synergies, duplicateActives, missingSteps, summary } = routineAnalysis;
  const hasIssues = conflicts.length > 0 || duplicateActives.length > 0 || missingSteps.length > 0;
  const hasPositive = synergies.length > 0;

  return (
    <div className="px-4 pt-4">
      <div className={`rounded-2xl border overflow-hidden ${hasIssues ? 'bg-amber-50 border-amber-200' : 'bg-emerald-50 border-emerald-200'}`}>
        <div className={`px-4 py-3 border-b ${hasIssues ? 'border-amber-200' : 'border-emerald-200'}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock size={18} className={hasIssues ? 'text-amber-600' : 'text-emerald-600'} />
              <span className={`text-sm font-semibold ${hasIssues ? 'text-amber-800' : 'text-emerald-800'}`}>
                {t('analysis.routine') || 'Анализ рутины'}
              </span>
            </div>
            {hasIssues ? (
              <span className="text-xs font-bold px-2 py-1 rounded-full bg-amber-200 text-amber-800">
                {t('cosmeticBag.routineProblems').replace('{{count}}', String(conflicts.length + duplicateActives.length))}
              </span>
            ) : hasPositive ? (
              <span className="text-xs font-bold px-2 py-1 rounded-full bg-emerald-200 text-emerald-800">
                {t('cosmeticBag.routineGoodCombinations')}
              </span>
            ) : null}
          </div>
        </div>

        <div className="p-4 space-y-4">
          <p className={`text-sm ${hasIssues ? 'text-amber-800' : 'text-emerald-800'}`}>{summary}</p>

          {/* Conflicts */}
          {conflicts.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-text-tertiary uppercase tracking-wide">
                {t('cosmeticBag.conflictsAndWarnings')}
              </div>
              {conflicts.map((conflict, idx) => {
                const type = conflictCfg[conflict.type];
                const sev = severityCfg[conflict.severity];
                const Icon = type.icon;
                return (
                  <div key={idx} className={`p-3 rounded-lg border ${type.bg} ${type.border}`}>
                    <div className="flex items-start gap-2">
                      <Icon size={16} className={`${type.color} shrink-0 mt-0.5`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-sm font-medium ${type.color}`}>{type.label}</span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded ${sev.badge}`}>
                            {sev.label}
                          </span>
                        </div>
                        <p className="text-xs text-text-secondary mt-1">{conflict.message}</p>
                        <div className="flex flex-wrap gap-1 mt-2">
                          {conflict.ingredientsA.map((ing, i) => (
                            <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-white/70 text-text-primary">
                              {ing}
                            </span>
                          ))}
                          <span className="text-[10px] text-text-tertiary">+</span>
                          {conflict.ingredientsB.map((ing, i) => (
                            <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-white/70 text-text-primary">
                              {ing}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Synergies */}
          {synergies.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-text-tertiary uppercase tracking-wide">
                {t('cosmeticBag.synergiesLabel2')}
              </div>
              {synergies.map((synergy, idx) => (
                <div key={idx} className="p-3 rounded-lg border bg-emerald-50 border-emerald-200">
                  <div className="flex items-start gap-2">
                    <Zap size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-emerald-800">{synergy.message}</p>
                      <div className="flex flex-wrap gap-1 mt-2">
                        {synergy.ingredients.map((ing, i) => (
                          <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-white/70 text-emerald-700">
                            {ing}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Duplicate Actives */}
          {duplicateActives.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-text-tertiary uppercase tracking-wide">
                {t('cosmeticBag.duplicateActivesLabel2')}
              </div>
              <div className="p-3 rounded-lg border bg-blue-50 border-blue-200">
                <div className="flex items-start gap-2">
                  <Copy size={16} className="text-blue-600 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-blue-800">
                      {t('cosmeticBag.duplicateActivesDesc')}
                    </p>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {duplicateActives.map((dup, idx) => (
                        <span key={idx} className="text-xs px-2 py-1 rounded-full bg-white/70 text-blue-700">
                          {dup.ingredient} ×{dup.count}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Missing Steps */}
          {missingSteps.length > 0 && (
            <div className="p-3 rounded-lg border bg-purple-50 border-purple-200">
              <div className="flex items-start gap-2">
                <Lightbulb size={16} className="text-purple-600 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-purple-800 mb-1">{t('cosmeticBag.missingStepsLabel2')}</div>
                  <ul className="space-y-1">
                    {missingSteps.map((step, idx) => (
                      <li key={idx} className="text-xs text-purple-700 flex items-start gap-1.5">
                        <span className="shrink-0">•</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* No Issues State */}
          {!hasIssues && hasPositive && (
            <div className="p-3 rounded-lg border bg-emerald-100 border-emerald-200">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-emerald-600" />
                <span className="text-sm text-emerald-800">
                  {t('cosmeticBag.noIssuesDesc')}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
