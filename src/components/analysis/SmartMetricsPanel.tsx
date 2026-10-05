import React from 'react';
import { clsx } from 'clsx';
import {
  BarChart3,
  Droplets,
  FlaskConical,
  Heart,
  Info,
  Shield,
  Sparkles,
  Sun,
  Target,
  TrendingDown,
  TrendingUp,
  Weight,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import type { AnalysisResult, ScoreBreakdownItem } from '../../types';

interface SmartMetric {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  explanation: string;
  impact: 'positive' | 'mixed' | 'negative';
  weight?: number;
  icon: LucideIcon;
}

const SCORE_ICON_MAP: Record<string, LucideIcon> = {
  overall: BarChart3,
  safety: Shield,
  efficacy: Sparkles,
  quality: Droplets,
  transparency: Info,
  concentration: FlaskConical,
  actives_concentration: FlaskConical,
  actives_compatibility: Sparkles,
  penetration: Target,
  stability: Shield,
  hydration: Droplets,
  barrier: Shield,
  barrier_repair: Shield,
  brightening: Sun,
  soothing: Heart,
  exfoliation: FlaskConical,
  anti_aging: Sparkles,
  sebum_control: Target,
  sun_protection: Sun,
};

const impactConfig: Record<
  SmartMetric['impact'],
  { bar: string; text: string; bg: string; icon: LucideIcon }
> = {
  positive: {
    bar: 'bg-emerald-500',
    text: 'text-emerald-600',
    bg: 'bg-emerald-50',
    icon: TrendingUp,
  },
  mixed: { bar: 'bg-amber-500', text: 'text-amber-600', bg: 'bg-amber-50', icon: Info },
  negative: { bar: 'bg-rose-500', text: 'text-rose-600', bg: 'bg-rose-50', icon: TrendingDown },
};

function inferImpact(score: number, maxScore: number): SmartMetric['impact'] {
  const ratio = maxScore > 0 ? score / maxScore : 0;
  if (ratio >= 0.7) return 'positive';
  if (ratio >= 0.4) return 'mixed';
  return 'negative';
}

function sortMetrics(items: SmartMetric[]): SmartMetric[] {
  return [...items].sort((left, right) => {
    const leftWeight = left.weight ?? 0;
    const rightWeight = right.weight ?? 0;
    if (rightWeight !== leftWeight) {
      return rightWeight - leftWeight;
    }
    if (right.score !== left.score) {
      return right.score - left.score;
    }
    return left.label.localeCompare(right.label);
  });
}

function buildMetricsFromBreakdown(items: ScoreBreakdownItem[]): SmartMetric[] {
  return items
    .filter((item) => item.id !== 'overall')
    .map((item) => ({
      id: item.id,
      label: item.title,
      score: item.score,
      maxScore: 10,
      explanation: item.summary,
      impact: item.impact,
      weight: item.weight,
      icon: SCORE_ICON_MAP[item.id] ?? BarChart3,
    }));
}

function buildMetricsFromScales(analysis: AnalysisResult): SmartMetric[] {
  return (analysis.scales || []).map((scale) => ({
    id: scale.id,
    label: scale.name,
    score: Math.round(scale.score),
    maxScore: scale.maxScore || 10,
    explanation: scale.description,
    impact: inferImpact(scale.score, scale.maxScore || 10),
    weight: scale.weight,
    icon: SCORE_ICON_MAP[scale.id] ?? BarChart3,
  }));
}

function buildMetrics(analysis: AnalysisResult | null | undefined): SmartMetric[] {
  if (!analysis) return [];

  const breakdownMetrics = analysis.scoreBreakdown?.length
    ? buildMetricsFromBreakdown(analysis.scoreBreakdown)
    : [];

  const source = breakdownMetrics.length > 0 ? breakdownMetrics : buildMetricsFromScales(analysis);
  return sortMetrics(source).slice(0, 4);
}

export function SmartMetricsPanel() {
  const { profile, currentAnalysis } = useAppStore();
  const { tt } = useTranslation(profile.language);

  const metrics = buildMetrics(currentAnalysis);

  if (metrics.length === 0) return null;

  return (
    <div className="px-4 pt-4">
      <div className="bg-surface border-border-main overflow-hidden rounded-2xl border">
        <div className="border-border-light flex items-center gap-2 border-b px-4 py-3">
          <BarChart3 size={16} className="text-primary" />
          <div className="min-w-0">
            <span className="text-text-primary block text-[14px] font-semibold">
              {tt('result.keyScores', 'Ключевые оценки')}
            </span>
            <span className="text-text-tertiary block text-[11px]">
              {tt('result.keyScoresSubtitle', 'Это параметры, которые формируют итоговую оценку.')}
            </span>
          </div>
        </div>

        <div className="space-y-4 p-4">
          {metrics.map((metric) => {
            const colors = impactConfig[metric.impact];
            const StatusIcon = colors.icon;
            const MetricIcon = metric.icon;
            const percent = Math.round((metric.score / metric.maxScore) * 100);
            const hasWeight = metric.weight !== undefined && metric.weight > 0;

            return (
              <div key={metric.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <div
                      className={clsx(
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                        colors.bg,
                      )}
                    >
                      <MetricIcon size={14} className={colors.text} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-text-primary truncate font-sans text-[14px] font-medium">
                          {metric.label}
                        </span>
                        <StatusIcon size={12} className={colors.text} />
                        {hasWeight && (
                          <span className="text-text-tertiary inline-flex shrink-0 items-center gap-0.5 rounded bg-gray-100 px-1.5 py-0.5 text-[10px]">
                            <Weight size={9} />
                            {Math.round(metric.weight! * 100)}%
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <span className={clsx('shrink-0 font-sans text-[15px] font-bold', colors.text)}>
                    {metric.score}
                    <span className="text-text-tertiary text-[12px] font-normal">
                      /{metric.maxScore}
                    </span>
                  </span>
                </div>

                <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${percent}%` }}
                    transition={{ duration: 0.7, ease: 'easeOut' }}
                    className={clsx('h-full rounded-full', colors.bar)}
                  />
                </div>

                {metric.explanation && (
                  <p className="text-text-tertiary text-[12px] leading-snug">
                    {metric.explanation}
                  </p>
                )}
              </div>
            );
          })}

          <div className="border-border-light bg-surface-secondary/40 rounded-xl border px-3 py-2">
            <p className="text-text-tertiary text-[11px] leading-snug">
              {tt(
                'result.keyScoresFootnote',
                'Блок показывает не общие обещания средства, а реальные измерения, из которых собрана итоговая оценка.',
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
