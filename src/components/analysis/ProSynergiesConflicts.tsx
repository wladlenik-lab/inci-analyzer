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
  const synergyCount = proAnalysis.synergiesConflicts.filter(
    (item) => item.type === 'synergy',
  ).length;
  const conflictCount = proAnalysis.synergiesConflicts.filter(
    (item) => item.type === 'conflict',
  ).length;

  if (!hasData) {
    return (
      <div className="px-4 pt-4">
        <div className="from-primary/5 border-primary/20 overflow-hidden rounded-2xl border bg-linear-to-br to-white">
          <div className="border-primary/10 border-b bg-white/50 px-4 py-3">
            <div className="flex items-center gap-2">
              <Link2 size={16} className="text-primary" />
              <span className="text-text-primary text-sm font-semibold">
                {t('result.pro.synergy.title')}
              </span>
              <span className="bg-primary/10 text-primary ml-auto rounded-full px-2 py-0.5 text-[10px]">
                PRO
              </span>
            </div>
          </div>

          <div className="p-4 text-center">
            <p className="text-text-secondary text-xs">{t('result.pro.synergy.empty')}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 pt-4">
      <div className="from-primary/5 border-primary/20 overflow-hidden rounded-2xl border bg-linear-to-br to-white">
        <div className="border-primary/10 border-b bg-white/50 px-4 py-3">
          <div className="flex items-center gap-2">
            <Link2 size={16} className="text-primary" />
            <span className="text-text-primary text-sm font-semibold">
              {t('result.pro.synergy.title')}
            </span>
            <span className="bg-primary/10 text-primary ml-auto rounded-full px-2 py-0.5 text-[10px]">
              PRO
            </span>
          </div>
        </div>

        <div className="space-y-3 p-4">
          <p className="text-text-secondary text-xs">{t('result.pro.synergy.desc')}</p>

          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] text-emerald-700">
              {t('result.pro.synergy.synergiesCount', { count: synergyCount })}
            </span>
            <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] text-rose-700">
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
                <div
                  key={idx}
                  className={`rounded-2xl border p-4 ${colors.split(' ')[1]} ${colors.split(' ')[2]} shadow-sm transition-all hover:shadow-md`}
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`h-10 w-10 rounded-xl ${isSynergy ? 'bg-emerald-100' : 'bg-rose-100'} flex shrink-0 items-center justify-center`}
                    >
                      <Icon
                        size={20}
                        className={isSynergy ? 'text-emerald-600' : 'text-rose-600'}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase ${isSynergy ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-700'}`}
                        >
                          {isSynergy
                            ? t('result.pro.synergy.synergyBadge')
                            : t('result.pro.synergy.conflictBadge')}
                        </span>
                        <span className="text-text-secondary border-border-light bg-surface rounded-full border px-2.5 py-0.5 text-[10px] font-medium shadow-xs">
                          {item.target}
                        </span>
                        {item.severity === 'high' && !isSynergy && (
                          <span className="animate-pulse rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            HIGH RISK
                          </span>
                        )}
                      </div>
                      <div className="text-text-primary mb-2 flex flex-wrap items-center gap-x-1.5 text-[15px] leading-tight">
                        <span className="font-bold underline decoration-current/20 decoration-2">
                          {item.ingredients[0]}
                        </span>
                        <span className="text-text-tertiary font-light italic">
                          {t('result.pro.synergy.and')}
                        </span>
                        <span className="font-bold underline decoration-current/20 decoration-2">
                          {item.ingredients[1]}
                        </span>
                      </div>

                      <div className="space-y-2">
                        <p className={`text-[13px] font-medium ${textAccent} leading-relaxed`}>
                          {item.benefit || item.description}
                        </p>

                        <div className="rounded-xl border border-white/40 bg-white/60 p-3">
                          <p className="text-text-secondary text-[12px] leading-relaxed">
                            <span className="text-text-primary mr-1 font-bold">
                              {t('result.pro.synergy.analysisLabel')}
                            </span>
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

          <div className="border-primary/10 mt-3 flex items-start gap-2 rounded-xl border bg-white/70 p-3">
            <Info size={14} className="text-primary mt-0.5 shrink-0" />
            <p className="text-text-secondary text-xs">{t('result.pro.synergy.methodology')}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
