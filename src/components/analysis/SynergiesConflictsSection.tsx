import React from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';

export function SynergiesConflictsSection() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis) return null;

  const hasSynergies = currentAnalysis.synergies?.length > 0;
  const hasConflicts = profile.showConflicts && currentAnalysis.conflicts?.length > 0;

  if (!hasSynergies && !hasConflicts) return null;

  return (
    <div className="mx-4 mt-3 space-y-3">
      {hasSynergies && (
        <div className="bg-surface rounded-2xl border border-[#C8E6C9] p-4">
          <h3 className="mb-2 flex items-center font-sans text-[15px] font-semibold text-[#2E7D32]">
            <CheckCircle2 size={16} className="mr-1.5" /> {t('result.synergy')}
          </h3>
          {currentAnalysis.synergies.map((syn, i) => (
            <div
              key={i}
              className="text-text-primary mb-1.5 border-l-2 border-[#2E7D32] pl-2 font-sans text-[13px]"
            >
              {syn}
            </div>
          ))}
        </div>
      )}

      {hasConflicts && (
        <div className="bg-surface rounded-2xl border border-[#FFCDD2] p-4">
          <h3 className="mb-2 flex items-center font-sans text-[15px] font-semibold text-[#C62828]">
            <XCircle size={16} className="mr-1.5" /> {t('result.conflict')}
          </h3>
          {currentAnalysis.conflicts.map((con, i) => (
            <div
              key={i}
              className="text-text-primary mb-1.5 border-l-2 border-[#C62828] pl-2 font-sans text-[13px]"
            >
              {con}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
