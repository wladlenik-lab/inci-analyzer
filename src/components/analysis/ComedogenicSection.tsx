import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';

export function ComedogenicSection() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis?.comedogenic || currentAnalysis.comedogenic.length === 0) {
    return null;
  }

  return (
    <div className="bg-surface mx-4 mt-3 rounded-2xl border border-[#FFCDD2] p-4">
      <h3 className="mb-2 flex items-center font-sans text-[15px] font-semibold text-[#C62828]">
        <AlertTriangle size={16} className="mr-1.5" /> {t('result.comedogenic')}
      </h3>
      {currentAnalysis.comedogenic.map((c, i) => (
        <div key={i} className="mb-2 last:mb-0">
          <div className="text-text-primary font-sans text-[14px] font-medium">{c.name}</div>
          <div className="text-text-secondary font-sans text-[12px]">{c.description}</div>
        </div>
      ))}
    </div>
  );
}
