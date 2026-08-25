import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';

export function HiddenPitfallsCard() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis) return null;

  const visibleIngredients = profile.showUnknownIngredients
    ? currentAnalysis.ingredients
    : currentAnalysis.ingredients.filter((ing) => ing.rating !== 'unknown');

  const redFlags = [
    ...currentAnalysis.conflicts,
    ...currentAnalysis.warnings.filter((w) =>
      /крит|беремен|противоп|опас|risk|conflict|avoid/i.test(w),
    ),
  ].slice(0, 6);

  const unknownInTop = visibleIngredients
    .filter((i) => i.rating === 'unknown' && i.position > 0 && i.position <= 6)
    .slice(0, 4);

  const marketingDoseIngredients = visibleIngredients.filter((i) => i.isMarketing).slice(0, 6);

  if (redFlags.length === 0 && unknownInTop.length === 0 && marketingDoseIngredients.length === 0) {
    return null;
  }

  return (
    <div className="bg-surface mx-4 mt-3 rounded-2xl border border-[#FFCDD2] p-4">
      <h3 className="mb-2 flex items-center font-sans text-[15px] font-semibold text-[#B71C1C]">
        <AlertTriangle size={16} className="mr-1.5" /> {t('result.hiddenPitfalls')}
      </h3>

      {redFlags.length > 0 && (
        <div className="mb-3">
          <div className="mb-1.5 font-sans text-[12px] tracking-[0.6px] text-[#C62828] uppercase">
            {t('result.criticalSignals')}
          </div>
          <div className="space-y-1.5">
            {redFlags.map((item, i) => (
              <div
                key={i}
                className="text-text-primary bg-status-danger-light rounded-lg border border-[#FFCDD2] px-2.5 py-2 font-sans text-[13px]"
              >
                {item}
              </div>
            ))}
          </div>
        </div>
      )}

      {unknownInTop.length > 0 && (
        <div className="mb-3">
          <div className="mb-1.5 font-sans text-[12px] tracking-[0.6px] text-[#607D8B] uppercase">
            {t('result.unknownTop')}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {unknownInTop.map((ing) => (
              <span
                key={`${ing.name}-${ing.position}`}
                className="rounded-md bg-[#ECEFF1] px-2 py-0.5 font-sans text-[11px] text-[#455A64]"
              >
                #{ing.position} {ing.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {marketingDoseIngredients.length > 0 && (
        <div>
          <div className="mb-1.5 font-sans text-[12px] tracking-[0.6px] text-[#E65100] uppercase">
            {t('result.likelyMarketing')}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {marketingDoseIngredients.map((ing) => (
              <span
                key={`${ing.name}-${ing.position}`}
                className="rounded-md bg-[#FFF3E0] px-2 py-0.5 font-sans text-[11px] text-[#E65100]"
              >
                {ing.name}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
