import { Droplets, ShieldCheck, Zap, Info, Orbit } from 'lucide-react';
import { clsx } from 'clsx';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import { getProAnalysis } from '../../services/proAnalysisService';

export function ProFormulaQuality() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis) return null;

  const proAnalysis = getProAnalysis(currentAnalysis);

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'active_backbone':
        return Zap;
      case 'support_system':
        return Droplets;
      case 'tolerance':
        return ShieldCheck;
      case 'delivery':
        return Orbit;
      default:
        return Droplets;
    }
  };

  const getCategoryLabel = (category: string) => {
    switch (category) {
      case 'active_backbone':
        return t('result.pro.formula.catActiveBackbone');
      case 'support_system':
        return t('result.pro.formula.catSupportSystem');
      case 'tolerance':
        return t('result.pro.formula.catTolerance');
      case 'delivery':
        return t('result.pro.formula.catDelivery');
      default:
        return category;
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 7) return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    if (score >= 4) return 'text-amber-700 bg-amber-50 border-amber-200';
    return 'text-rose-700 bg-rose-50 border-rose-200';
  };

  const getProgressColor = (score: number) => {
    if (score >= 7) return 'bg-emerald-500';
    if (score >= 4) return 'bg-amber-500';
    return 'bg-rose-500';
  };

  return (
    <div className="px-4 pt-4">
      <div className="border-border-main bg-surface overflow-hidden rounded-2xl border shadow-sm">
        <div className="border-border-light bg-surface-secondary/30 flex items-center justify-between border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-primary" />
            <span className="text-text-primary text-[13px] font-bold">
              {t('result.pro.formula.title')}
            </span>
          </div>
          <span className="bg-primary/10 text-primary rounded-full px-2 py-0.5 text-[10px] font-bold">
            PRO
          </span>
        </div>

        <div className="space-y-4 p-4">
          <p className="text-text-secondary text-[12px] leading-relaxed">
            {t('result.pro.formula.desc')}
          </p>

          <div className="space-y-3">
            {proAnalysis.formulaQuality.map((item, idx) => {
              const Icon = getCategoryIcon(item.category);
              const scoreClasses = getScoreColor(item.score);
              const progressColor = getProgressColor(item.score);

              return (
                <div key={idx} className={clsx('rounded-xl border p-3', scoreClasses)}>
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex min-w-0 items-center gap-2">
                      <Icon size={14} className="shrink-0 opacity-70" />
                      <span className="text-text-primary truncate text-[12px] font-bold">
                        {getCategoryLabel(item.category)}
                      </span>
                    </div>
                    <span className="text-[12px] font-bold">{item.score}/10</span>
                  </div>

                  <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-black/5">
                    <div
                      className={clsx('h-full transition-all duration-700', progressColor)}
                      style={{ width: `${item.score * 10}%` }}
                    />
                  </div>

                  <p className="text-text-secondary mb-2 text-[11px] leading-snug">
                    {item.comment}
                  </p>

                  {item.ingredients.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {item.ingredients.slice(0, 4).map((ing, i) => (
                        <span
                          key={i}
                          className="text-text-secondary rounded-full border border-black/5 bg-white/60 px-2 py-0.5 text-[9px]"
                        >
                          {ing}
                        </span>
                      ))}
                      {item.ingredients.length > 4 && (
                        <span className="text-text-tertiary rounded-full bg-white/30 px-2 py-0.5 text-[9px]">
                          +{item.ingredients.length - 4}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="border-primary/10 mt-2 flex items-start gap-2 rounded-xl border bg-white/70 p-3">
            <Info size={14} className="text-primary mt-0.5 shrink-0" />
            <p className="text-text-secondary text-xs">{t('result.pro.formula.methodology')}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
