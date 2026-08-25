import React from 'react';
import { CheckCircle, AlertTriangle, XCircle, ChevronRight } from 'lucide-react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';

// A simplified, more readable version of the AIConclusionCard
export const ResultVerdict = () => {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis) return null;

  const { overallScore, skinTypeFit, warnings, structuredReport } = currentAnalysis;
  const aiSummary = structuredReport?.conclusion;

  const getVerdict = () => {
    if (overallScore > 7) {
      return {
        Icon: CheckCircle,
        title: t('verdict.safe.title'),
        description: t('verdict.safe.description'),
        color: 'text-success-primary',
        bg: 'bg-success-bg',
      };
    } else if (overallScore > 4) {
      return {
        Icon: AlertTriangle,
        title: t('verdict.caution.title'),
        description: t('verdict.caution.description'),
        color: 'text-warning-primary',
        bg: 'bg-warning-bg',
      };
    } else {
      return {
        Icon: XCircle,
        title: t('verdict.unsafe.title'),
        description: t('verdict.unsafe.description'),
        color: 'text-danger-primary',
        bg: 'bg-danger-bg',
      };
    }
  };

  const { Icon, title, description, color, bg } = getVerdict();

  return (
    <div className={`rounded-2xl p-4 ${bg} mx-4 mt-4`}>
      <div className="flex items-center">
        <Icon size={24} className={color} />
        <h3 className={`ml-3 text-lg font-bold ${color}`}>{title}</h3>
      </div>
      <p className="text-text-secondary mt-2">{description}</p>
      {aiSummary && (
        <div className="bg-background/50 mt-3 rounded-lg p-3">
          <p className="text-text-primary text-sm font-medium">{aiSummary}</p>
        </div>
      )}
      <button className="text-primary mt-3 flex items-center text-sm font-semibold">
        {t('verdict.learnMore')}
        <ChevronRight size={16} className="ml-1" />
      </button>
    </div>
  );
};
