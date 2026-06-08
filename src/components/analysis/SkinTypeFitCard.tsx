import React from 'react';
import { Droplets, Droplet, AlertCircle, Sparkles, type LucideIcon } from 'lucide-react';
import type { SkinTypeFitAnalysis, SkinTypeScore } from '../../types';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';

interface SkinTypeFitCardProps {
  skinTypeFit?: SkinTypeFitAnalysis;
}

const skinTypeConfig: Record<string, { icon: LucideIcon; label: string; color: string; bg: string }> = {
  oily: { icon: Droplet, label: 'Жирная кожа', color: 'text-amber-600', bg: 'bg-amber-50' },
  dry: { icon: Droplets, label: 'Сухая кожа', color: 'text-blue-600', bg: 'bg-blue-50' },
  sensitive: { icon: AlertCircle, label: 'Чувствительная', color: 'text-rose-600', bg: 'bg-rose-50' },
  acne: { icon: Sparkles, label: 'Проблемная / акне', color: 'text-purple-600', bg: 'bg-purple-50' },
};

const ratingConfig: Record<string, { emoji: string; bg: string; border: string; text: string }> = {
  excellent: { emoji: '🌟', bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-700' },
  good: { emoji: '✅', bg: 'bg-green-50', border: 'border-green-200', text: 'text-green-700' },
  neutral: { emoji: '⚡', bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700' },
  poor: { emoji: '⚠️', bg: 'bg-orange-50', border: 'border-orange-200', text: 'text-orange-700' },
  avoid: { emoji: '❌', bg: 'bg-red-50', border: 'border-red-200', text: 'text-red-700' },
};

function SkinTypeRow({ type, score }: { type: string; score: SkinTypeScore }) {
  const config = skinTypeConfig[type];
  const rating = ratingConfig[score.rating];
  const Icon = config.icon;

  const getRatingLabel = (rating: string) => {
    switch (rating) {
      case 'excellent': return 'Отлично подходит';
      case 'good': return 'Хорошо подходит';
      case 'neutral': return 'Нейтрально';
      case 'poor': return 'С осторожностью';
      case 'avoid': return 'Не рекомендуется';
      default: return rating;
    }
  };

  return (
    <div className={`rounded-xl border p-3 ${rating.bg} ${rating.border}`}>
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-lg ${config.bg} flex items-center justify-center shrink-0`}>
          <Icon size={20} className={config.color} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-text-primary">{config.label}</span>
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${rating.bg} ${rating.text}`}>
              {rating.emoji} {getRatingLabel(score.rating)}
            </span>
          </div>
          {score.contributors.length > 0 && (
            <div className="mt-1.5 text-xs text-text-secondary">
              <span className="font-medium">Ключевые компоненты:</span>{' '}
              {score.contributors.slice(0, 3).map((c, i) => (
                <span key={i} className="inline-block">
                  {c.ingredient}
                  {c.impact > 0 ? ' +' : c.impact < 0 ? ' −' : ''}
                  {i < Math.min(score.contributors.length, 3) - 1 ? ', ' : ''}
                </span>
              ))}
              {score.contributors.length > 3 && (
                <span className="text-text-tertiary"> +{score.contributors.length - 3}</span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function SkinTypeFitCard({ skinTypeFit }: SkinTypeFitCardProps) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!skinTypeFit) return null;

  const userSkinType = profile.skinType;
  const userScore = skinTypeFit[userSkinType as keyof typeof skinTypeFit];
  const isGoodMatch = userScore?.rating === 'excellent' || userScore?.rating === 'good';

  return (
    <div className="px-4 pt-4">
      <div className="bg-surface rounded-2xl border border-border-light overflow-hidden">
        <div className="px-4 py-3 border-b border-border-light bg-surface-secondary/50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-lg">🎯</span>
              <span className="text-sm font-semibold text-text-primary">{t('analysis.skinTypeFit') || 'Подходит типу кожи'}</span>
            </div>
            {isGoodMatch ? (
              <span className="text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full">
                Совпадает с профилем
              </span>
            ) : userScore?.rating === 'avoid' ? (
              <span className="text-xs font-medium text-red-600 bg-red-50 px-2 py-1 rounded-full">
                Не подходит профилю
              </span>
            ) : null}
          </div>
        </div>

        <div className="p-4 space-y-2">
          <SkinTypeRow type="oily" score={skinTypeFit.oily} />
          <SkinTypeRow type="dry" score={skinTypeFit.dry} />
          <SkinTypeRow type="sensitive" score={skinTypeFit.sensitive} />
          <SkinTypeRow type="acne" score={skinTypeFit.acne} />
        </div>

        {userScore && userScore.contributors.length > 0 && (
          <div className="px-4 pb-4">
            <div className={`p-3 rounded-xl text-xs ${isGoodMatch ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
              <span className="font-semibold">
                {isGoodMatch ? '✓ Подходит вашему типу кожи: ' : '⚠ Для вашего типа кожи: '}
              </span>
              {userScore.contributors.slice(0, 2).map(c => c.reason).join('; ')}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
