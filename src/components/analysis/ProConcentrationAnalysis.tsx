import { TrendingUp, AlertCircle, Target, Sparkles, Info } from 'lucide-react';
import { clsx } from 'clsx';
import { useAppStore } from '../../store';
import { getProAnalysis } from '../../services/proAnalysisService';
import { useTranslation } from '../../i18n';
import { MetricConfidenceBadge } from './MetricConfidenceBadge';

export function ProConcentrationAnalysis() {
  const { currentAnalysis } = useAppStore();
  const storeLanguage = useAppStore((s) =>
    (s as { profile?: { language?: 'ru' | 'en' } } | undefined)?.profile?.language,
  );
  const { t } = useTranslation(storeLanguage === 'en' ? 'en' : 'ru');

  if (!currentAnalysis) return null;
  
  const proAnalysis = getProAnalysis(currentAnalysis);
  const activeProfiles = proAnalysis.activeProfiles.slice(0, 5);
  const weakSignals = proAnalysis.weakSignals;
  const activeCoverage = proAnalysis.activeCoverage;
  
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'effective': return TrendingUp;
      case 'low': return AlertCircle;
      case 'marketing': return Target;
      default: return Sparkles;
    }
  };
  
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'effective': return 'text-emerald-700 bg-emerald-50 border-emerald-100';
      case 'low': return 'text-amber-700 bg-amber-50 border-amber-100';
      case 'marketing': return 'text-rose-700 bg-rose-50 border-rose-100';
      default: return 'text-text-secondary bg-surface border-border-light';
    }
  };
  
  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'effective': return t('result.pro.concentration.statusEffective');
      case 'low': return t('result.pro.concentration.statusLow');
      case 'marketing': return t('result.pro.concentration.statusMarketing');
      default: return t('result.pro.concentration.statusUnknown');
    }
  };
  
  const getCoverageColor = (label?: string) => {
    switch (label) {
      case 'strong': return 'text-emerald-700 bg-emerald-50 border-emerald-200';
      case 'moderate': return 'text-amber-700 bg-amber-50 border-amber-200';
      case 'limited': return 'text-orange-700 bg-orange-50 border-orange-200';
      default: return 'text-rose-700 bg-rose-50 border-rose-200';
    }
  };

  const getCoverageLabel = (label?: string) => {
    switch (label) {
      case 'strong': return t('result.pro.concentration.coverageStrong');
      case 'moderate': return t('result.pro.concentration.coverageModerate');
      case 'limited': return t('result.pro.concentration.coverageLimited');
      default: return t('result.pro.concentration.coverageMinimal');
    }
  };
  
  return (
    <div className="px-4 pt-4">
      <div className="bg-linear-to-br from-primary/5 to-white border border-primary/20 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-primary/10 bg-white/50">
          <div className="flex items-center gap-2">
            <TrendingUp size={16} className="text-primary" />
            <span className="text-sm font-semibold text-text-primary">{t('result.pro.concentration.title')}</span>
            <span className="bg-primary/10 text-primary text-[10px] px-2 py-0.5 rounded-full ml-auto">PRO</span>
          </div>
        </div>
        
        <div className="p-4 space-y-3">
          <div className="flex flex-col gap-2">
            <p className="text-xs text-text-secondary">
              {t('result.pro.concentration.desc')}
            </p>
            <MetricConfidenceBadge confidence={currentAnalysis.analysisConfidence} />
            {activeCoverage && (
              <div className="p-3 rounded-xl border bg-white/80 border-primary/10">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-text-tertiary">
                      {t('result.pro.concentration.coverageTitle')}
                    </div>
                    <p className="text-xs text-text-primary mt-1 leading-relaxed">
                      {activeCoverage.summary}
                    </p>
                  </div>
                  <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${getCoverageColor(activeCoverage.coverageLabel)}`}>
                    {getCoverageLabel(activeCoverage.coverageLabel)} · {activeCoverage.coverageScore}/100
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 mt-2 text-[11px] text-text-tertiary">
                  <span>{t('result.pro.concentration.confirmed', { count: activeCoverage.supportiveActives })}</span>
                  <span>{t('result.pro.concentration.workingRange', { count: activeCoverage.workingRangeActives })}</span>
                  <span>{t('result.pro.concentration.weakSignalsCount', { count: activeCoverage.weakSignals })}</span>
                </div>
                {activeCoverage.gaps.length > 0 && (
                  <p className="text-[11px] text-text-secondary mt-2 leading-relaxed">
                    {t('result.pro.concentration.limitations', { text: activeCoverage.gaps[0] })}
                  </p>
                )}
              </div>
            )}
          </div>
          
          {activeProfiles.length > 0 ? (
            <div className="space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-widest text-text-tertiary flex items-center gap-2">
                <Sparkles size={12} />
                {t('result.pro.concentration.bestConfirmed')}
              </div>
              {activeProfiles.map((item, idx) => {
                const isHigh = item.tier === 'high';
                return (
                  <div key={`active-${idx}`} className={clsx(
                    "p-4 rounded-2xl border bg-white shadow-sm transition-all hover:shadow-md",
                    isHigh ? 'border-emerald-200' : 'border-amber-200'
                  )}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="text-[16px] font-bold text-text-primary">{item.name}</span>
                          <span className={clsx(
                            "text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider border",
                            isHigh
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          )}>
                            {item.verdict}
                          </span>
                        </div>
                        
                        <div className="flex items-center gap-2 mb-3">
                          <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div 
                              className={clsx("h-full rounded-full transition-all duration-1000", isHigh ? 'bg-emerald-500' : 'bg-amber-500')}
                              style={{ width: isHigh ? '85%' : '55%' }}
                            />
                          </div>
                          <span className="text-[11px] font-bold text-text-secondary whitespace-nowrap">
                            {item.concentration}
                          </span>
                        </div>

                        <div className="bg-surface-secondary/50 rounded-xl p-3 border border-border-light">
                          <div className="flex items-center gap-1.5 mb-1">
                            <Target size={12} className="text-primary" />
                            <span className="text-[12px] font-bold text-text-primary">{item.effect}</span>
                          </div>
                          <p className="text-[12px] text-text-secondary leading-relaxed">
                            {item.scientificEvidence}
                          </p>
                        </div>
                        
                        <div className="mt-2 flex items-start gap-1.5 px-1">
                          <Info size={12} className="text-text-tertiary shrink-0 mt-0.5" />
                          <p className="text-[11px] text-text-tertiary leading-snug italic">
                            {item.verdict === 'Выше рабочего порога'
                              ? t('result.pro.concentration.strongSignalNote')
                              : t('result.pro.concentration.moderateSignalNote')}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-3 rounded-xl border bg-white/70 border-primary/10">
              <p className="text-xs text-text-secondary leading-relaxed">
                {t('result.pro.concentration.noActives')}
              </p>
            </div>
          )}

          {weakSignals.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-text-tertiary">
                {t('result.pro.concentration.weakSignalsTitle')}
              </div>
              {weakSignals.map((item, idx) => {
              const Icon = getStatusIcon(item.status);
              const statusClasses = getStatusColor(item.status);
              
              return (
                <div key={idx} className={`p-3 rounded-xl border ${statusClasses}`}>
                  <div className="flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 truncate">
                          <Icon size={14} className="shrink-0" />
                          <span className="text-sm font-bold text-text-primary truncate">
                            {item.ingredient}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-mono text-text-tertiary">
                            #{item.position + 1}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/50 border border-current opacity-80">
                            {getStatusLabel(item.status)}
                          </span>
                        </div>
                      </div>
                      <div className="text-[11px] text-text-tertiary mt-1 font-medium">
                        {item.role} · {item.evidenceLabel}
                      </div>
                      {item.estimatedConcentration && (
                        <div className="text-[11px] text-text-tertiary mt-1">
                          {t('result.pro.concentration.estimatedConcentration')} <span className="text-text-secondary font-semibold">{item.estimatedConcentration}</span>
                        </div>
                      )}
                      <p className="text-xs text-text-primary mt-2 leading-relaxed">
                        {item.whyItMatters}
                      </p>
                      <p className="text-xs text-text-secondary mt-1 leading-relaxed opacity-90">
                        {item.intensitySummary}
                      </p>
                    </div>
                  </div>
                </div>
              );
              })}
            </div>
          )}
          
          <div className="flex items-start gap-2 mt-3 p-3 bg-white/70 rounded-xl border border-primary/10">
            <Info size={14} className="text-primary shrink-0 mt-0.5" />
            <p className="text-xs text-text-secondary">
              {t('result.pro.concentration.methodology')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
