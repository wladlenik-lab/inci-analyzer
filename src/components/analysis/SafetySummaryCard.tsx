import React from 'react';
import { Shield, AlertTriangle, AlertOctagon, Baby, Sparkles } from 'lucide-react';
import type { EndocrineAnalysis } from '../../types';
import type { PregnancySafetyStatus } from '../../services/pregnancySafety';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';

interface SafetySummaryCardProps {
  overallRating?: 'excellent' | 'good' | 'moderate' | 'poor';
  pregnancySafety?: PregnancySafetyStatus;
  endocrine?: EndocrineAnalysis;
  carcinogenRisk?: boolean;
  allergenRisk?: boolean;
  safetyNotes?: string[];
  warnings?: string[];
}

const ratingConfig = {
  excellent: {
    emoji: '🌟',
    color: 'text-emerald-600',
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
    label: 'Отличный профиль безопасности',
  },
  good: {
    emoji: '✅',
    color: 'text-green-600',
    bg: 'bg-green-50',
    border: 'border-green-200',
    label: 'Хороший профиль безопасности',
  },
  moderate: {
    emoji: '⚠️',
    color: 'text-amber-600',
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    label: 'Умеренные риски',
  },
  poor: {
    emoji: '❌',
    color: 'text-red-600',
    bg: 'bg-red-50',
    border: 'border-red-200',
    label: 'Выявлены серьёзные риски',
  },
};

export function SafetySummaryCard({
  overallRating = 'good',
  pregnancySafety = 'unknown',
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

  const hasRisks =
    pregnancySafety === 'unsafe' ||
    endocrine?.hasDisruptors ||
    carcinogenRisk ||
    allergenRisk ||
    !!bhtWarning ||
    !!alcoholWarning;

  const getPregnancyConfig = (status: PregnancySafetyStatus) => {
    switch (status) {
      case 'safe':
        return {
          bg: 'bg-emerald-100',
          text: 'text-emerald-700',
          iconColor: 'text-emerald-600',
          label: t('cosmeticBag.ingredientDetail.pregnancySafe') || '✅ Безопасно при беременности',
        };
      case 'unsafe':
        return {
          bg: 'bg-red-100',
          text: 'text-red-700',
          iconColor: 'text-red-600',
          label: t('cosmeticBag.wizardUnsafePregnancy') || '❌ Небезопасно при беременности',
        };
      case 'unknown':
      default:
        return {
          bg: 'bg-gray-100',
          text: 'text-gray-600',
          iconColor: 'text-gray-500',
          label:
            t('cosmeticBag.ingredientDetail.pregnancyUnknown') || '❓ Нет данных о беременности',
        };
    }
  };

  const pregnancyConfig = getPregnancyConfig(pregnancySafety);

  return (
    <div className="px-4 pt-4">
      <div className={`overflow-hidden rounded-2xl border ${rating.bg} ${rating.border}`}>
        <div className={`border-b px-4 py-3 ${rating.border}`}>
          <div className="flex items-center gap-2">
            <Shield size={18} className={rating.color} />
            <span className={`text-sm font-semibold ${rating.color}`}>
              {t('analysis.safetySummary') || 'Сводка безопасности'}
            </span>
          </div>
        </div>

        <div className="space-y-3 p-4">
          {/* Overall Rating */}
          <div className="flex items-center gap-3">
            <span className="text-3xl">{rating.emoji}</span>
            <div>
              <div className={`text-sm font-semibold ${rating.color}`}>{rating.label}</div>
              <div className="text-text-secondary text-xs">
                Основано на {safetyNotes.length > 0 ? safetyNotes.length : 'анализе'} факторах
              </div>
            </div>
          </div>

          {/* Risk Flags */}
          <div className="space-y-2">
            {/* Pregnancy */}
            <div className={`flex items-center gap-2 rounded-lg p-2 ${pregnancyConfig.bg}`}>
              <Baby size={14} className={pregnancyConfig.iconColor} />
              <span className={`text-xs ${pregnancyConfig.text}`}>{pregnancyConfig.label}</span>
            </div>

            {/* Endocrine */}
            <div
              className={`flex items-center gap-2 rounded-lg p-2 ${endocrine?.hasDisruptors ? 'bg-red-100' : 'bg-emerald-100'}`}
            >
              <AlertOctagon
                size={14}
                className={endocrine?.hasDisruptors ? 'text-red-600' : 'text-emerald-600'}
              />
              <span
                className={`text-xs ${endocrine?.hasDisruptors ? 'text-red-700' : 'text-emerald-700'}`}
              >
                {endocrine?.hasDisruptors
                  ? `❌ Эндокринные дизрапторы (${endocrine.severityScore}/10)`
                  : '✓ Эндокринных дизрапторов не обнаружено'}
              </span>
            </div>

            {/* Carcinogen */}
            <div
              className={`flex items-center gap-2 rounded-lg p-2 ${carcinogenRisk ? 'bg-red-100' : 'bg-emerald-100'}`}
            >
              <AlertTriangle
                size={14}
                className={carcinogenRisk ? 'text-red-600' : 'text-emerald-600'}
              />
              <span className={`text-xs ${carcinogenRisk ? 'text-red-700' : 'text-emerald-700'}`}>
                {carcinogenRisk
                  ? '❌ Обнаружены потенциальные канцерогены'
                  : '✓ Канцерогены не обнаружены'}
              </span>
            </div>

            {/* Allergen */}
            <div
              className={`flex items-center gap-2 rounded-lg p-2 ${allergenRisk ? 'bg-amber-100' : 'bg-emerald-100'}`}
            >
              <Sparkles
                size={14}
                className={allergenRisk ? 'text-amber-600' : 'text-emerald-600'}
              />
              <span className={`text-xs ${allergenRisk ? 'text-amber-700' : 'text-emerald-700'}`}>
                {allergenRisk ? '⚠️ Потенциальные аллергены' : '✓ Аллергенов не обнаружено'}
              </span>
            </div>

            {/* BHT */}
            {bhtWarning && (
              <div className="flex items-center gap-2 rounded-lg bg-amber-100 p-2">
                <AlertTriangle size={14} className="text-amber-600" />
                <span className="text-xs text-amber-700">
                  ⚠️ Содержит BHT — синтетический антиоксидант
                </span>
              </div>
            )}

            {/* Alcohol Denat */}
            {alcoholWarning && (
              <div className="flex items-center gap-2 rounded-lg bg-orange-100 p-2">
                <AlertTriangle size={14} className="text-orange-600" />
                <span className="text-xs text-orange-700">
                  ⚠️ Содержит сушащий спирт (Alcohol Denat)
                </span>
              </div>
            )}
          </div>

          {/* Safety Notes */}
          {safetyNotes.length > 0 && (
            <div className="border-border-light border-t pt-2">
              <div className="text-text-tertiary mb-2 text-xs font-medium tracking-wide uppercase">
                Примечания:
              </div>
              <ul className="space-y-1">
                {safetyNotes.map((note, idx) => (
                  <li key={idx} className="text-text-secondary flex items-start gap-1.5 text-xs">
                    <span className="text-text-tertiary shrink-0">•</span>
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
