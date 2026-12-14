import { TrendingUp, AlertCircle, Target, Sparkles, Info } from 'lucide-react';
import { clsx } from 'clsx';
import { useAppStore } from '../../store';
import { getProAnalysis } from '../../services/proAnalysisService';
import { useTranslation } from '../../i18n';
import { MetricConfidenceBadge } from './MetricConfidenceBadge';

export function ProConcentrationAnalysis() {
  const { currentAnalysis } = useAppStore();
  const storeLanguage = useAppStore(
    (s) => (s as { profile?: { language?: 'ru' | 'en' } } | undefined)?.profile?.language,
  );
  const { t } = useTranslation(storeLanguage === 'en' ? 'en' : 'ru');

  if (!currentAnalysis) return null;

  const proAnalysis = getProAnalysis(currentAnalysis);
  const activeProfiles = proAnalysis.activeProfiles.slice(0, 5);
  const weakSignals = proAnalysis.weakSignals;
  const activeCoverage = proAnalysis.activeCoverage;

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'effective':
        return TrendingUp;
      case 'low':
        return AlertCircle;
      case 'marketing':
        return Target;
      default:
        return Sparkles;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'effective':
        return 'text-emerald-700 bg-emerald-50 border-emerald-100';
      case 'low':
        return 'text-amber-700 bg-amber-50 border-amber-100';
      case 'marketing':
        return 'text-rose-700 bg-rose-50 border-rose-100';
      default:
        return 'text-text-secondary bg-surface border-border-light';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'effective':
        return t('result.pro.concentration.statusEffective');
      case 'low':
        return t('result.pro.concentration.statusLow');
      case 'marketing':
        return t('result.pro.concentration.statusMarketing');
      default:
        return t('result.pro.concentration.statusUnknown');
    }
  };

  const getCoverageColor = (label?: string) => {
    switch (label) {
      case 'strong':
        return 'text-emerald-700 bg-emerald-50 border-emerald-200';
      case 'moderate':
        return 'text-amber-700 bg-amber-50 border-amber-200';
      case 'limited':
        return 'text-orange-700 bg-orange-50 border-orange-200';
      default:
        return 'text-rose-700 bg-rose-50 border-rose-200';
    }
  };

  const getCoverageLabel = (label?: string) => {
    switch (label) {
      case 'strong':
        return t('result.pro.concentration.coverageStrong');
      case 'moderate':
        return t('result.pro.concentration.coverageModerate');
      case 'limited':
        return t('result.pro.concentration.coverageLimited');
      default:
        return t('result.pro.concentration.coverageMinimal');
    }
  };

  return (
    <div className="px-4 pt-4">
      <div className="from-primary/5 border-primary/20 overflow-hidden rounded-2xl border bg-linear-to-br to-white">
        <div className="border-primary/10 border-b bg-white/50 px-4 py-3">
          <div className="flex items-center gap-2">
            <TrendingUp size={16} className="text-primary" />
            <span className="text-text-primary text-sm font-semibold">
              {t('result.pro.concentration.title')}
            </span>
            <span className="bg-primary/10 text-primary ml-auto rounded-full px-2 py-0.5 text-[10px]">
              PRO
            </span>
          </div>
        </div>

        <div className="space-y-3 p-4">
          <div className="flex flex-col gap-2">
            <p className="text-text-secondary text-xs">{t('result.pro.concentration.desc')}</p>
            <MetricConfidenceBadge confidence={currentAnalysis.analysisConfidence} />
            {activeCoverage && (
              <div className="border-primary/10 rounded-xl border bg-white/80 p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-text-tertiary text-[11px] font-semibold tracking-wide uppercase">
                      {t('result.pro.concentration.coverageTitle')}
                    </div>
                    <p className="text-text-primary mt-1 text-xs leading-relaxed">
                      {activeCoverage.summary}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${getCoverageColor(activeCoverage.coverageLabel)}`}
                  >
                    {getCoverageLabel(activeCoverage.coverageLabel)} ·{' '}
                    {activeCoverage.coverageScore}/100
                  </span>
                </div>
                <div className="text-text-tertiary mt-2 flex flex-wrap gap-2 text-[11px]">
                  <span>
                    {t('result.pro.concentration.confirmed', {
                      count: activeCoverage.supportiveActives,
                    })}
                  </span>
                  <span>
                    {t('result.pro.concentration.workingRange', {
                      count: activeCoverage.workingRangeActives,
                    })}
                  </span>
                  <span>
                    {t('result.pro.concentration.weakSignalsCount', {
                      count: activeCoverage.weakSignals,
                    })}
                  </span>
                </div>
                {activeCoverage.gaps.length > 0 && (
                  <p className="text-text-secondary mt-2 text-[11px] leading-relaxed">
                    {t('result.pro.concentration.limitations', { text: activeCoverage.gaps[0] })}
                  </p>
                )}
              </div>
            )}
          </div>

          {activeProfiles.length > 0 ? (
            <div className="space-y-3">
              <div className="text-text-tertiary flex items-center gap-2 text-[11px] font-bold tracking-widest uppercase">
                <Sparkles size={12} />
                {t('result.pro.concentration.bestConfirmed')}
              </div>
              {activeProfiles.map((item, idx) => {
                const isHigh = item.tier === 'high';
                return (
                  <div
                    key={`active-${idx}`}
                    className={clsx(
                      'bg-surface rounded-2xl border p-4 shadow-sm transition-all hover:shadow-md',
                      isHigh ? 'border-emerald-200' : 'border-amber-200',
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center gap-2">
                          <span className="text-text-primary text-[16px] font-bold">
                            {item.name}
                          </span>
                          <span
                            className={clsx(
                              'rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase',
                              isHigh
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-amber-200 bg-amber-50 text-amber-700',
                            )}
                          >
                            {item.verdict}
                          </span>
                        </div>

                        <div className="mb-3 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100">
                            <div
                              className={clsx(
                                'h-full rounded-full transition-all duration-1000',
                                isHigh ? 'bg-emerald-500' : 'bg-amber-500',
                              )}
                              style={{ width: isHigh ? '85%' : '55%' }}
                            />
                          </div>
                          <span className="text-text-secondary text-[11px] font-bold whitespace-nowrap">
                            {item.concentration}
                          </span>
                        </div>

                        <div className="bg-surface-secondary/50 border-border-light rounded-xl border p-3">
                          <div className="mb-1 flex items-center gap-1.5">
                            <Target size={12} className="text-primary" />
                            <span className="text-text-primary text-[12px] font-bold">
                              {item.effect}
                            </span>
                          </div>
                          <p className="text-text-secondary text-[12px] leading-relaxed">
                            {item.scientificEvidence}
                          </p>
                        </div>

                        <div className="mt-2 flex items-start gap-1.5 px-1">
                          <Info size={12} className="text-text-tertiary mt-0.5 shrink-0" />
                          <p className="text-text-tertiary text-[11px] leading-snug italic">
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
            <div className="border-primary/10 rounded-xl border bg-white/70 p-3">
              <p className="text-text-secondary text-xs leading-relaxed">
                {t('result.pro.concentration.noActives')}
              </p>
            </div>
          )}

          {weakSignals.length > 0 && (
            <div className="space-y-2">
              <div className="text-text-tertiary text-[11px] font-semibold tracking-wide uppercase">
                {t('result.pro.concentration.weakSignalsTitle')}
              </div>
              {weakSignals.map((item, idx) => {
                const Icon = getStatusIcon(item.status);
                const statusClasses = getStatusColor(item.status);

                return (
                  <div key={idx} className={`rounded-xl border p-3 ${statusClasses}`}>
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 truncate">
                            <Icon size={14} className="shrink-0" />
                            <span className="text-text-primary truncate text-sm font-bold">
                              {item.ingredient}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="text-text-tertiary font-mono text-[10px]">
                              #{item.position + 1}
                            </span>
                            <span className="rounded-full border border-current bg-white/50 px-2 py-0.5 text-[10px] font-bold opacity-80">
                              {getStatusLabel(item.status)}
                            </span>
                          </div>
                        </div>
                        <div className="text-text-tertiary mt-1 text-[11px] font-medium">
                          {item.role} · {item.evidenceLabel}
                        </div>
                        {item.estimatedConcentration && (
                          <div className="text-text-tertiary mt-1 text-[11px]">
                            {t('result.pro.concentration.estimatedConcentration')}{' '}
                            <span className="text-text-secondary font-semibold">
                              {item.estimatedConcentration}
                            </span>
                          </div>
                        )}
                        <p className="text-text-primary mt-2 text-xs leading-relaxed">
                          {item.whyItMatters}
                        </p>
                        <p className="text-text-secondary mt-1 text-xs leading-relaxed opacity-90">
                          {item.intensitySummary}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="border-primary/10 mt-3 flex items-start gap-2 rounded-xl border bg-white/70 p-3">
            <Info size={14} className="text-primary mt-0.5 shrink-0" />
            <p className="text-text-secondary text-xs">
              {t('result.pro.concentration.methodology')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
