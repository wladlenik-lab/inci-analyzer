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
      case 'active_backbone': return Zap;
      case 'support_system': return Droplets;
      case 'tolerance': return ShieldCheck;
      case 'delivery': return Orbit;
      default: return Droplets;
    }
  };
  
  const getCategoryLabel = (category: string) => {
    switch (category) {
      case 'active_backbone': return t('result.pro.formula.catActiveBackbone');
      case 'support_system': return t('result.pro.formula.catSupportSystem');
      case 'tolerance': return t('result.pro.formula.catTolerance');
      case 'delivery': return t('result.pro.formula.catDelivery');
      default: return category;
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
      <div className="bg-white border border-border-main rounded-2xl overflow-hidden shadow-sm">
        <div className="px-4 py-3 border-b border-border-light bg-surface-secondary/30 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-primary" />
            <span className="text-[13px] font-bold text-text-primary">{t('result.pro.formula.title')}</span>
          </div>
          <span className="bg-primary/10 text-primary text-[10px] px-2 py-0.5 rounded-full font-bold">PRO</span>
        </div>
        
        <div className="p-4 space-y-4">
          <p className="text-[12px] text-text-secondary leading-relaxed">
            {t('result.pro.formula.desc')}
          </p>
          
          <div className="space-y-3">
            {proAnalysis.formulaQuality.map((item, idx) => {
              const Icon = getCategoryIcon(item.category);
              const scoreClasses = getScoreColor(item.score);
              const progressColor = getProgressColor(item.score);
              
              return (
                <div key={idx} className={clsx("p-3 rounded-xl border", scoreClasses)}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon size={14} className="shrink-0 opacity-70" />
                      <span className="text-[12px] font-bold text-text-primary truncate">
                        {getCategoryLabel(item.category)}
                      </span>
                    </div>
                    <span className="text-[12px] font-bold">
                      {item.score}/10
                    </span>
                  </div>
                  
                  <div className="h-1.5 bg-black/5 rounded-full overflow-hidden mb-2">
                    <div 
                      className={clsx("h-full transition-all duration-700", progressColor)}
                      style={{ width: `${item.score * 10}%` }}
                    />
                  </div>
                  
                  <p className="text-[11px] text-text-secondary leading-snug mb-2">
                    {item.comment}
                  </p>
                  
                  {item.ingredients.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {item.ingredients.slice(0, 4).map((ing, i) => (
                        <span key={i} className="text-[9px] px-2 py-0.5 bg-white/60 rounded-full text-text-secondary border border-black/5">
                          {ing}
                        </span>
                      ))}
                      {item.ingredients.length > 4 && (
                        <span className="text-[9px] px-2 py-0.5 bg-white/30 rounded-full text-text-tertiary">
                          +{item.ingredients.length - 4}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          
          <div className="flex items-start gap-2 mt-2 p-3 bg-white/70 rounded-xl border border-primary/10">
            <Info size={14} className="text-primary shrink-0 mt-0.5" />
            <p className="text-xs text-text-secondary">
              {t('result.pro.formula.methodology')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
