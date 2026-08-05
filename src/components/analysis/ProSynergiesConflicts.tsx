import { Link2, AlertTriangle, Info } from 'lucide-react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import { getProAnalysis } from '../../services/proAnalysisService';

export function ProSynergiesConflicts() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  if (!currentAnalysis) return null;
  
  const proAnalysis = getProAnalysis(currentAnalysis);
  const hasData = proAnalysis.synergiesConflicts.length > 0;
  const synergyCount = proAnalysis.synergiesConflicts.filter((item) => item.type === 'synergy').length;
  const conflictCount = proAnalysis.synergiesConflicts.filter((item) => item.type === 'conflict').length;
  
  if (!hasData) {
    return (
      <div className="px-4 pt-4">
        <div className="bg-linear-to-br from-primary/5 to-white border border-primary/20 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-primary/10 bg-white/50">
            <div className="flex items-center gap-2">
              <Link2 size={16} className="text-primary" />
              <span className="text-sm font-semibold text-text-primary">{t('result.pro.synergy.title')}</span>
              <span className="bg-primary/10 text-primary text-[10px] px-2 py-0.5 rounded-full ml-auto">PRO</span>
            </div>
          </div>
          
          <div className="p-4 text-center">
            <p className="text-xs text-text-secondary">
              {t('result.pro.synergy.empty')}
            </p>
          </div>
        </div>
      </div>
    );
  }
  
  return (
    <div className="px-4 pt-4">
      <div className="bg-linear-to-br from-primary/5 to-white border border-primary/20 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-primary/10 bg-white/50">
          <div className="flex items-center gap-2">
            <Link2 size={16} className="text-primary" />
            <span className="text-sm font-semibold text-text-primary">{t('result.pro.synergy.title')}</span>
            <span className="bg-primary/10 text-primary text-[10px] px-2 py-0.5 rounded-full ml-auto">PRO</span>
          </div>
        </div>
        
        <div className="p-4 space-y-3">
          <p className="text-xs text-text-secondary">
            {t('result.pro.synergy.desc')}
          </p>

          <div className="flex flex-wrap gap-1.5">
            <span className="text-[11px] px-2 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              {t('result.pro.synergy.synergiesCount', { count: synergyCount })}
            </span>
            <span className="text-[11px] px-2 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
              {t('result.pro.synergy.conflictsCount', { count: conflictCount })}
            </span>
          </div>
          
          <div className="space-y-2">
            {proAnalysis.synergiesConflicts.map((item, idx) => {
              const Icon = item.type === 'synergy' ? Link2 : AlertTriangle;
              const isSynergy = item.type === 'synergy';
              const colors = isSynergy 
                ? 'text-emerald-600 bg-emerald-50 border-emerald-200 shadow-emerald-100/20' 
                : 'text-rose-600 bg-rose-50 border-rose-200 shadow-rose-100/20';
              
              const textAccent = isSynergy ? 'text-emerald-700' : 'text-rose-700';

              return (
                <div key={idx} className={`p-4 rounded-2xl border ${colors.split(' ')[1]} ${colors.split(' ')[2]} shadow-sm transition-all hover:shadow-md`}>
                  <div className="flex items-start gap-4">
                    <div className={`w-10 h-10 rounded-xl ${isSynergy ? 'bg-emerald-100' : 'bg-rose-100'} flex items-center justify-center shrink-0`}>
                      <Icon size={20} className={isSynergy ? 'text-emerald-600' : 'text-rose-600'} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider border ${isSynergy ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
                          {isSynergy ? t('result.pro.synergy.synergyBadge') : t('result.pro.synergy.conflictBadge')}
                        </span>
                        <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-white text-text-secondary border border-border-light font-medium shadow-xs">
                          {item.target}
                        </span>
                        {item.severity === 'high' && !isSynergy && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-600 text-white font-bold animate-pulse">
                            HIGH RISK
                          </span>
                        )}
                      </div>
                      <div className="text-[15px] text-text-primary mb-2 flex items-center flex-wrap gap-x-1.5 leading-tight">
                        <span className="font-bold underline decoration-2 decoration-current/20">{item.ingredients[0]}</span>
                        <span className="text-text-tertiary font-light italic">{t('result.pro.synergy.and')}</span>
                        <span className="font-bold underline decoration-2 decoration-current/20">{item.ingredients[1]}</span>
                      </div>
                      
                      <div className="space-y-2">
                        <p className={`text-[13px] font-medium ${textAccent} leading-relaxed`}>
                          {item.benefit || item.description}
                        </p>
                        
                        <div className="bg-white/60 rounded-xl p-3 border border-white/40">
                          <p className="text-[12px] text-text-secondary leading-relaxed">
                            <span className="font-bold text-text-primary mr-1">{t('result.pro.synergy.analysisLabel')}</span> 
                            {item.whyItMatters}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          
          <div className="flex items-start gap-2 mt-3 p-3 bg-white/70 rounded-xl border border-primary/10">
            <Info size={14} className="text-primary shrink-0 mt-0.5" />
            <p className="text-xs text-text-secondary">
              {t('result.pro.synergy.methodology')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
