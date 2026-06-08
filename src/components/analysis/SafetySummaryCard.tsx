import React from 'react';
import { Shield, AlertTriangle, AlertOctagon, Baby, Sparkles } from 'lucide-react';
import type { EndocrineAnalysis } from '../../types';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';

interface SafetySummaryCardProps {
  overallRating?: 'excellent' | 'good' | 'moderate' | 'poor';
  pregnancySafe?: boolean | null;
  endocrine?: EndocrineAnalysis;
  carcinogenRisk?: boolean;
  allergenRisk?: boolean;
  safetyNotes?: string[];
  warnings?: string[];
}

const ratingConfig = {
  excellent: { emoji: '🌟', color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-200', label: 'Отличный профиль безопасности' },
  good: { emoji: '✅', color: 'text-green-600', bg: 'bg-green-50', border: 'border-green-200', label: 'Хороший профиль безопасности' },
  moderate: { emoji: '⚠️', color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-200', label: 'Умеренные риски' },
  poor: { emoji: '❌', color: 'text-red-600', bg: 'bg-red-50', border: 'border-red-200', label: 'Выявлены серьёзные риски' },
};

export function SafetySummaryCard({
  overallRating = 'good',
  pregnancySafe,
  endocrine,
  carcinogenRisk,
  allergenRisk,
  safetyNotes = [],
  warnings = [],
}: SafetySummaryCardProps) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  const rating = ratingConfig[overallRating];

  // Detect BHT and Alcohol Denat warnings from the warnings array
  const bhtWarning = warnings.find(w => w.toLowerCase().includes('bht'));
  const alcoholWarning = warnings.find(w => {
    const lower = w.toLowerCase();
    return lower.includes('алкогол') || lower.includes('спирт') || lower.includes('alcohol') || lower.includes('denat');
  });

  const hasRisks = pregnancySafe === false || endocrine?.hasDisruptors || carcinogenRisk || allergenRisk || !!bhtWarning || !!alcoholWarning;

  return (
    <div className="px-4 pt-4">
      <div className={`rounded-2xl border overflow-hidden ${rating.bg} ${rating.border}`}>
        <div className={`px-4 py-3 border-b ${rating.border}`}>
          <div className="flex items-center gap-2">
            <Shield size={18} className={rating.color} />
            <span className={`text-sm font-semibold ${rating.color}`}>
              {t('analysis.safetySummary') || 'Сводка безопасности'}
            </span>
          </div>
        </div>

        <div className="p-4 space-y-3">
          {/* Overall Rating */}
          <div className="flex items-center gap-3">
            <span className="text-3xl">{rating.emoji}</span>
            <div>
              <div className={`text-sm font-semibold ${rating.color}`}>{rating.label}</div>
              <div className="text-xs text-text-secondary">
                Основано на {safetyNotes.length > 0 ? safetyNotes.length : 'анализе'} факторах
              </div>
            </div>
          </div>

          {/* Risk Flags */}
          <div className="space-y-2">
            {/* Pregnancy */}
            <div className={`flex items-center gap-2 p-2 rounded-lg ${pregnancySafe === false ? 'bg-red-100' : pregnancySafe === true ? 'bg-emerald-100' : 'bg-gray-100'}`}>
              <Baby size={14} className={pregnancySafe === false ? 'text-red-600' : pregnancySafe === true ? 'text-emerald-600' : 'text-gray-500'} />
              <span className={`text-xs ${pregnancySafe === false ? 'text-red-700' : pregnancySafe === true ? 'text-emerald-700' : 'text-gray-600'}`}>
                {pregnancySafe === false ? '❌ Не безопасно при беременности' : pregnancySafe === true ? '✓ Безопасно при беременности' : '? Нет данных о беременности'}
              </span>
            </div>

            {/* Endocrine */}
            <div className={`flex items-center gap-2 p-2 rounded-lg ${endocrine?.hasDisruptors ? 'bg-red-100' : 'bg-emerald-100'}`}>
              <AlertOctagon size={14} className={endocrine?.hasDisruptors ? 'text-red-600' : 'text-emerald-600'} />
              <span className={`text-xs ${endocrine?.hasDisruptors ? 'text-red-700' : 'text-emerald-700'}`}>
                {endocrine?.hasDisruptors 
                  ? `❌ Эндокринные дизрапторы (${endocrine.severityScore}/10)` 
                  : '✓ Эндокринных дизрапторов не обнаружено'}
              </span>
            </div>

            {/* Carcinogen */}
            <div className={`flex items-center gap-2 p-2 rounded-lg ${carcinogenRisk ? 'bg-red-100' : 'bg-emerald-100'}`}>
              <AlertTriangle size={14} className={carcinogenRisk ? 'text-red-600' : 'text-emerald-600'} />
              <span className={`text-xs ${carcinogenRisk ? 'text-red-700' : 'text-emerald-700'}`}>
                {carcinogenRisk ? '❌ Обнаружены потенциальные канцерогены' : '✓ Канцерогены не обнаружены'}
              </span>
            </div>

            {/* Allergen */}
            <div className={`flex items-center gap-2 p-2 rounded-lg ${allergenRisk ? 'bg-amber-100' : 'bg-emerald-100'}`}>
              <Sparkles size={14} className={allergenRisk ? 'text-amber-600' : 'text-emerald-600'} />
              <span className={`text-xs ${allergenRisk ? 'text-amber-700' : 'text-emerald-700'}`}>
                {allergenRisk ? '⚠️ Потенциальные аллергены' : '✓ Аллергенов не обнаружено'}
              </span>
            </div>

            {/* BHT */}
            {bhtWarning && (
              <div className="flex items-center gap-2 p-2 rounded-lg bg-amber-100">
                <AlertTriangle size={14} className="text-amber-600" />
                <span className="text-xs text-amber-700">⚠️ Содержит BHT — синтетический антиоксидант</span>
              </div>
            )}

            {/* Alcohol Denat */}
            {alcoholWarning && (
              <div className="flex items-center gap-2 p-2 rounded-lg bg-orange-100">
                <AlertTriangle size={14} className="text-orange-600" />
                <span className="text-xs text-orange-700">⚠️ Содержит сушащий спирт (Alcohol Denat)</span>
              </div>
            )}
          </div>

          {/* Safety Notes */}
          {safetyNotes.length > 0 && (
            <div className="pt-2 border-t border-border-light">
              <div className="text-xs font-medium text-text-tertiary uppercase tracking-wide mb-2">
                Примечания:
              </div>
              <ul className="space-y-1">
                {safetyNotes.map((note, idx) => (
                  <li key={idx} className="text-xs text-text-secondary flex items-start gap-1.5">
                    <span className="shrink-0 text-text-tertiary">•</span>
                    <span>{note}</span>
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
