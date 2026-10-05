import React from 'react';
import { clsx } from 'clsx';
import { BarChart3, TrendingUp, TrendingDown, Minus, Weight } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';

const scoreImpactConfig: Record<string, { bar: string; text: string; icon: typeof TrendingUp }> = {
  positive: { bar: 'bg-emerald-500', text: 'text-emerald-600', icon: TrendingUp },
  mixed: { bar: 'bg-amber-500', text: 'text-amber-600', icon: Minus },
  negative: { bar: 'bg-rose-500', text: 'text-rose-600', icon: TrendingDown },
};

export function ScoreBreakdownSection() {
  const { currentAnalysis, profile } = useAppStore();
  const { tt } = useTranslation(profile.language);

  if (!currentAnalysis?.scoreBreakdown || currentAnalysis.scoreBreakdown.length === 0) {
    return null;
  }

  // Separate overall from dimensions
  const overallItem = currentAnalysis.scoreBreakdown.find((item) => item.id === 'overall');
  const dimensionItems = currentAnalysis.scoreBreakdown
    .filter((item) => item.id !== 'overall')
    .sort((a, b) => b.score - a.score);

  if (dimensionItems.length === 0 && !overallItem) return null;

  return (
    <div className="px-4 pt-4">
      <div className="bg-surface border-border-main overflow-hidden rounded-2xl border">
        <div className="border-border-light flex items-center gap-2 border-b px-4 py-3">
          <BarChart3 size={18} className="text-primary" />
          <span className="text-text-primary text-sm font-semibold">
            {tt('result.whyScore', 'Разбор оценки')}
          </span>
        </div>

        {/* Overall summary (if present) */}
        {overallItem && (
          <div className="bg-primary/5 border-border-light border-b px-4 py-2.5">
            <p className="text-text-secondary font-sans text-[12px] leading-snug">
              {overallItem.summary}
            </p>
          </div>
        )}

        <div className="space-y-4 p-4">
          {dimensionItems.map((item) => {
            const config = scoreImpactConfig[item.impact] || scoreImpactConfig.mixed;
            const Icon = config.icon;
            const percentage = Math.round((item.score / 10) * 100);
            const hasWeight = item.weight !== undefined && item.weight > 0;

            return (
              <div key={item.id} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Icon size={12} className={config.text} />
                    <span className="text-text-primary font-sans text-[13px] font-medium">
                      {item.title}
                    </span>
                    {hasWeight && (
                      <span className="text-text-tertiary inline-flex items-center gap-0.5 rounded bg-gray-100 px-1.5 py-0.5 text-[10px]">
                        <Weight size={9} />
                        {Math.round(item.weight! * 100)}%
                      </span>
                    )}
                  </div>
                  <span className={clsx('font-sans text-[13px] font-semibold', config.text)}>
                    {item.score}/10
                  </span>
                </div>

                {/* Progress bar */}
                <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                  <div
                    className={clsx('h-full rounded-full transition-all duration-700', config.bar)}
                    style={{ width: `${percentage}%` }}
                  />
                </div>

                <p className="text-text-secondary font-sans text-[12px] leading-snug">
                  {item.summary}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
