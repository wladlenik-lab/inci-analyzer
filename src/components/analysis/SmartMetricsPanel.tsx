import React from "react";
import { clsx } from "clsx";
import {
  Shield,
  Zap,
  Droplets,
  AlertTriangle,
  Sparkles,
  FlaskConical,
  Target,
  Heart,
  Info,
  Sun,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { motion } from "motion/react";
import { useTranslation } from "../../i18n";
import { useAppStore } from "../../store";
import {
  getHydrationExplanation,
  getAntiAgeExplanation,
  getBarrierRepairExplanation,
  getBrighteningExplanation,
  getSoothingExplanation,
  getSebumControlExplanation,
  getExfoliationExplanation,
  getSafetyExplanation,
  getComedogenicExplanation,
  getAntiAcneExplanation,
  getAntioxidantExplanation,
  getSunProtectionExplanation,
  getDandruffControlExplanation,
  getStrengtheningExplanation,
} from "../../services/metricExplanations";

interface SmartMetric {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  inverted?: boolean;
  icon: LucideIcon;
  explanation: string;
}

const METRIC_ICONS: Record<string, LucideIcon> = {
  safety: Shield,
  comedogenic: AlertTriangle,
  hydration: Droplets,
  anti_aging: Zap,
  barrier: Shield,
  brightening: Sparkles,
  soothing: Heart,
  sebum_control: Target,
  exfoliation: FlaskConical,
  anti_acne: Target,
  antioxidant: Sun,
  sun_protection: Sun,
  dandruff_control: ShieldCheck,
  strengthening: ShieldCheck,
};

function getBarColor(score: number, maxScore: number, inverted: boolean) {
  const ratio = score / maxScore;
  const effectiveRatio = inverted ? 1 - ratio : ratio;
  
  if (effectiveRatio >= 0.7) return { bar: "bg-emerald-500", text: "text-emerald-600", bg: "bg-emerald-50" };
  if (effectiveRatio >= 0.4) return { bar: "bg-amber-500", text: "text-amber-600", bg: "bg-amber-50" };
  return { bar: "bg-rose-500", text: "text-rose-600", bg: "bg-rose-50" };
}

function detectRelevantMetrics(): SmartMetric[] {
  const { currentAnalysis, profile } = useAppStore.getState();
  if (!currentAnalysis) return [];

  const metrics: SmartMetric[] = [];
  const actions = currentAnalysis.productProfile?.actions || [];

  // ALWAYS show: Safety (calculate if not in scales)
  let safetyScore = currentAnalysis.scales?.find(s => s.id === 'safety')?.score;
  
  // Calculate safety score if not available
  if (safetyScore === undefined) {
    const badCount = currentAnalysis.ingredients.filter(i => i.rating === 'bad').length;
    const warningCount = currentAnalysis.ingredients.filter(i => i.rating === 'warning').length;
    safetyScore = Math.max(0, 100 - badCount * 20 - warningCount * 10);
  }
  
  metrics.push({
    id: 'safety',
    label: 'Безопасность',
    score: safetyScore,
    maxScore: 100,
    icon: METRIC_ICONS.safety,
    explanation: getSafetyExplanation(currentAnalysis),
  });

  // ALWAYS show: Comedogenic (0-5 scale, inverted - lower is better)
  const comedogenicScore = currentAnalysis.comedogenicIndex ?? 0;
  metrics.push({
    id: 'comedogenic',
    label: 'Комедоногенность',
    score: comedogenicScore,
    maxScore: 5,
    inverted: true,
    icon: METRIC_ICONS.comedogenic,
    explanation: getComedogenicExplanation(currentAnalysis),
  });

  // ADAPTIVE: Show based on detected actions
  const hasAction = (axis: string, minStrength: number = 1) => 
    actions.some(a => a.axis === axis && a.strength >= minStrength);

  if (hasAction('hydration')) {
    metrics.push({
      id: 'hydration',
      label: 'Увлажнение',
      score: calculateMetricScore(currentAnalysis, 'hydration'),
      maxScore: 10,
      icon: METRIC_ICONS.hydration,
      explanation: getHydrationExplanation(currentAnalysis),
    });
  }

  if (hasAction('anti_aging')) {
    metrics.push({
      id: 'anti_aging',
      label: 'Anti-Age эффект',
      score: calculateMetricScore(currentAnalysis, 'anti_aging'),
      maxScore: 10,
      icon: METRIC_ICONS.anti_aging,
      explanation: getAntiAgeExplanation(currentAnalysis),
    });
  }

  if (hasAction('barrier')) {
    metrics.push({
      id: 'barrier',
      label: 'Восстановление барьера',
      score: calculateMetricScore(currentAnalysis, 'barrier'),
      maxScore: 10,
      icon: METRIC_ICONS.barrier,
      explanation: getBarrierRepairExplanation(currentAnalysis),
    });
  }

  if (hasAction('brightening')) {
    metrics.push({
      id: 'brightening',
      label: 'Осветление',
      score: calculateMetricScore(currentAnalysis, 'brightening'),
      maxScore: 10,
      icon: METRIC_ICONS.brightening,
      explanation: getBrighteningExplanation(currentAnalysis),
    });
  }

  if (hasAction('soothing')) {
    metrics.push({
      id: 'soothing',
      label: 'Успокоение',
      score: calculateMetricScore(currentAnalysis, 'soothing'),
      maxScore: 10,
      icon: METRIC_ICONS.soothing,
      explanation: getSoothingExplanation(currentAnalysis),
    });
  }

  if (hasAction('sebum_control')) {
    metrics.push({
      id: 'sebum_control',
      label: 'Контроль жирности',
      score: calculateMetricScore(currentAnalysis, 'sebum_control'),
      maxScore: 10,
      icon: METRIC_ICONS.sebum_control,
      explanation: getSebumControlExplanation(currentAnalysis),
    });
  }

  if (hasAction('exfoliation')) {
    metrics.push({
      id: 'exfoliation',
      label: 'Отшелушивание',
      score: calculateMetricScore(currentAnalysis, 'exfoliation'),
      maxScore: 10,
      icon: METRIC_ICONS.exfoliation,
      explanation: getExfoliationExplanation(currentAnalysis),
    });
  }

  if (hasAction('anti_acne')) {
    metrics.push({
      id: 'anti_acne',
      label: 'Против акне',
      score: calculateMetricScore(currentAnalysis, 'anti_acne'),
      maxScore: 10,
      icon: METRIC_ICONS.anti_acne,
      explanation: getAntiAcneExplanation(currentAnalysis),
    });
  }

  if (hasAction('sun_protection')) {
    metrics.push({
      id: 'sun_protection',
      label: 'Солнцезащита',
      score: calculateMetricScore(currentAnalysis, 'sun_protection'),
      maxScore: 10,
      icon: METRIC_ICONS.sun_protection,
      explanation: getSunProtectionExplanation(currentAnalysis),
    });
  }

  if (hasAction('dandruff_control')) {
    metrics.push({
      id: 'dandruff_control',
      label: 'Против перхоти',
      score: calculateMetricScore(currentAnalysis, 'dandruff_control'),
      maxScore: 10,
      icon: METRIC_ICONS.dandruff_control,
      explanation: getDandruffControlExplanation(currentAnalysis),
    });
  }

  if (hasAction('strengthening')) {
    metrics.push({
      id: 'strengthening',
      label: 'Укрепление',
      score: calculateMetricScore(currentAnalysis, 'strengthening'),
      maxScore: 10,
      icon: METRIC_ICONS.strengthening,
      explanation: getStrengtheningExplanation(currentAnalysis),
    });
  }

  if (hasAction('antioxidant')) {
    metrics.push({
      id: 'antioxidant',
      label: 'Антиоксидантная защита',
      score: calculateMetricScore(currentAnalysis, 'antioxidant'),
      maxScore: 10,
      icon: METRIC_ICONS.antioxidant,
      explanation: getAntioxidantExplanation(currentAnalysis),
    });
  }

  return metrics;
}

function calculateMetricScore(analysis: any, axis: string): number {
  const actions = analysis.productProfile?.actions || [];
  const action = actions.find((a: any) => a.axis === axis);
  
  if (!action || !action.strength) return 0;
  
  // Convert strength (0-3) to 0-10 scale
  const score = Math.round((action.strength / 3) * 10 * 10) / 10;
  
  // Clamp to valid range
  return Math.max(0, Math.min(10, score));
}

export function SmartMetricsPanel() {
  const { profile, currentAnalysis } = useAppStore();
  const { t } = useTranslation(profile.language);

  const metrics = detectRelevantMetrics();
  
  // DEBUG: Log detected metrics
  console.log('🔍 SmartMetricsPanel - Detected metrics:', metrics.map(m => ({id: m.id, label: m.label, score: m.score})));
  console.log('🔍 SmartMetricsPanel - Actions:', currentAnalysis?.productProfile?.actions?.map(a => ({axis: a.axis, strength: a.strength})));
  
  if (metrics.length === 0) return null;

  return (
    <div className="px-4 pt-4">
      <div className="bg-surface border border-border-main rounded-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-border-light flex items-center gap-2">
          <Zap size={16} className="text-primary" />
          <span className="text-[14px] font-semibold text-text-primary">
            {t("result.smartMetrics") || "Что делает это средство"}
          </span>
        </div>

        {/* Metrics */}
        <div className="p-4 space-y-4">
          {metrics.map((metric) => {
            const Icon = metric.icon;
            const colors = getBarColor(metric.score, metric.maxScore, metric.inverted || false);
            const pct = Math.round((metric.score / metric.maxScore) * 100);

            return (
              <div key={metric.id} className="space-y-1.5">
                {/* Row: icon + name ... score */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className={clsx("w-7 h-7 rounded-lg flex items-center justify-center", colors.bg)}>
                      <Icon size={14} className={colors.text} />
                    </div>
                    <span className="font-sans font-medium text-[14px] text-text-primary">
                      {metric.label}
                    </span>
                    {metric.inverted && (
                      <Info size={12} className="text-text-tertiary" aria-label="Меньше = лучше" />
                    )}
                  </div>
                  <span className={clsx("font-sans font-bold text-[15px]", colors.text)}>
                    {metric.score}
                    <span className="text-text-tertiary font-normal text-[12px]">/{metric.maxScore}</span>
                  </span>
                </div>

                {/* Horizontal progress bar */}
                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.7, ease: "easeOut" }}
                    className={clsx("h-full rounded-full", colors.bar)}
                  />
                </div>

                {/* Smart explanation */}
                {metric.explanation && (
                  <p className="text-[12px] text-text-tertiary leading-snug">
                    {metric.explanation}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
