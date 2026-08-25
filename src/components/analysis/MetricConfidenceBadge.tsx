import React from 'react';
import { Shield, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { MetricConfidence } from '../../types';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';

interface MetricConfidenceBadgeProps {
  confidence?: MetricConfidence;
  className?: string;
}

export function MetricConfidenceBadge({ confidence, className = '' }: MetricConfidenceBadgeProps) {
  // Язык берём из профиля; селектор устойчив к мокам стора без profile.
  const storeLanguage = useAppStore(
    (s) => (s as { profile?: { language?: 'ru' | 'en' } } | undefined)?.profile?.language,
  );
  const language = storeLanguage === 'en' ? 'en' : 'ru';
  const { t } = useTranslation(language);

  if (!confidence) return null;

  const { level, reason, score } = confidence;

  const scoreLabel = `${score}/100`;

  if (level === 'high') {
    return (
      <div
        className={`flex items-center gap-1.5 rounded-md bg-emerald-50/50 px-2 py-1 text-xs text-emerald-600 ${className}`}
        title={reason}
      >
        <ShieldCheck size={12} />
        <span className="font-medium">{t('confidence.high')}</span>
        <span className="text-[10px] text-emerald-700/80">{scoreLabel}</span>
      </div>
    );
  }

  if (level === 'medium') {
    return (
      <div
        className={`flex items-center gap-1.5 rounded-md bg-amber-50/50 px-2 py-1 text-xs text-amber-600 ${className}`}
        title={reason}
      >
        <Shield size={12} />
        <span className="font-medium">{t('confidence.medium')}</span>
        <span className="text-[10px] text-amber-700/80">{scoreLabel}</span>
      </div>
    );
  }

  return (
    <div
      className={`flex items-center gap-1.5 rounded-md bg-red-50/50 px-2 py-1 text-xs text-red-600 ${className}`}
      title={reason}
    >
      <ShieldAlert size={12} />
      <span className="font-medium">{t('confidence.low')}</span>
      <span className="text-[10px] text-red-700/80">{scoreLabel}</span>
    </div>
  );
}
