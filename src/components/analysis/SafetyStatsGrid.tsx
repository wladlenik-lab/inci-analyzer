import React from 'react';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';

export function SafetyStatsGrid() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis) return null;

  const visibleIngredients = profile.showUnknownIngredients
    ? currentAnalysis.ingredients
    : currentAnalysis.ingredients.filter((ing) => ing.rating !== 'unknown');

  const stats = {
    good: visibleIngredients.filter((i) => i.rating === 'good').length,
    warning: visibleIngredients.filter((i) => i.rating === 'warning').length,
    bad: visibleIngredients.filter((i) => i.rating === 'bad').length,
    unknown: visibleIngredients.filter((i) => i.rating === 'unknown' || i.rating === 'neutral')
      .length,
  };

  return (
    <div className="mx-4 mt-3 grid grid-cols-2 gap-2">
      <div className="bg-status-good-light rounded-2xl border border-[#C8E6C9] p-3">
        <div className="font-sans text-[12px] text-[#2E7D32]">{t('result.greenZone')}</div>
        <div className="mt-0.5 font-sans text-[18px] font-semibold text-[#1B5E20]">
          {stats.good}
        </div>
        <div className="font-sans text-[11px] text-[#2E7D32]">{t('result.safeStrong')}</div>
      </div>
      <div className="rounded-2xl border border-[#CFD8DC] bg-[#ECEFF1] p-3">
        <div className="font-sans text-[12px] text-[#546E7A]">{t('result.grayZone')}</div>
        <div className="mt-0.5 font-sans text-[18px] font-semibold text-[#37474F]">
          {stats.unknown}
        </div>
        <div className="font-sans text-[11px] text-[#546E7A]">{t('result.unclearComponents')}</div>
      </div>
      <div className="rounded-2xl border border-[#FFE0B2] bg-[#FFF3E0] p-3">
        <div className="font-sans text-[12px] text-[#E65100]">{t('result.yellowZone')}</div>
        <div className="mt-0.5 font-sans text-[18px] font-semibold text-[#BF360C]">
          {stats.warning}
        </div>
        <div className="font-sans text-[11px] text-[#E65100]">{t('result.controversial')}</div>
      </div>
      <div className="bg-status-danger-light rounded-2xl border border-[#FFCDD2] p-3">
        <div className="font-sans text-[12px] text-[#C62828]">{t('result.redZone')}</div>
        <div className="mt-0.5 font-sans text-[18px] font-semibold text-[#B71C1C]">{stats.bad}</div>
        <div className="font-sans text-[11px] text-[#C62828]">{t('result.problemAreas')}</div>
      </div>
    </div>
  );
}
