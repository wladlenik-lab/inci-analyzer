import React from 'react';
import { clsx } from 'clsx';
import {
  Droplets,
  Shield,
  Sparkles,
  Zap,
  Target,
  Sun,
  FlaskConical,
  Leaf,
  Heart,
  type LucideIcon,
} from 'lucide-react';
import { useAppStore } from '../../store';
import type { ProductActionAxis } from '../../types';
import { getDominantAction } from '../../services/productActions';

/**
 * Compact goal badge chip — shows the dominant product action axis
 * so the user immediately knows what this product actually does.
 */

const AXIS_ICON_MAP: Record<ProductActionAxis, LucideIcon> = {
  hydration: Droplets,
  barrier: Shield,
  antioxidant: Leaf,
  soothing: Heart,
  brightening: Sparkles,
  exfoliation: FlaskConical,
  anti_aging: Zap,
  sebum_control: Target,
  sun_protection: Sun,
  anti_acne: Target,
};

const AXIS_COLOR_MAP: Record<ProductActionAxis, string> = {
  hydration: 'bg-sky-100 text-sky-700 border-sky-200',
  barrier: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  antioxidant: 'bg-lime-100 text-lime-700 border-lime-200',
  soothing: 'bg-teal-100 text-teal-700 border-teal-200',
  brightening: 'bg-amber-100 text-amber-700 border-amber-200',
  exfoliation: 'bg-orange-100 text-orange-700 border-orange-200',
  anti_aging: 'bg-violet-100 text-violet-700 border-violet-200',
  sebum_control: 'bg-rose-100 text-rose-700 border-rose-200',
  sun_protection: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  anti_acne: 'bg-rose-100 text-rose-700 border-rose-200',
};

// Fallback regex-based maps for when actions are unavailable
const GOAL_ICON_MAP: Record<string, LucideIcon> = {
  увлажн: Droplets,
  hydrat: Droplets,
  moisture: Droplets,
  barrier: Shield,
  восстан: Shield,
  repair: Shield,
  brightening: Sparkles,
  осветл: Sparkles,
  radiance: Sparkles,
  'anti.*aging': Zap,
  антивозр: Zap,
  age: Zap,
  'anti.*acne': Target,
  acne: Target,
  пробл: Target,
  akne: Target,
  exfoliat: FlaskConical,
  кислот: FlaskConical,
  acid: FlaskConical,
  soothing: Heart,
  успок: Heart,
  calm: Heart,
  spf: Sun,
  солнц: Sun,
  sun: Sun,
  nourish: Leaf,
  питат: Leaf,
  rich: Leaf,
  treatment: FlaskConical,
  терап: FlaskConical,
  treat: FlaskConical,
  gentle: Heart,
  мягк: Heart,
  deep: FlaskConical,
  глубок: FlaskConical,
  cleanse: FlaskConical,
  очищ: FlaskConical,
  makeup: Sparkles,
  demak: Sparkles,
  снят: Sparkles,
  ph: Shield,
  balance: Shield,
  баланс: Shield,
  astringent: Target,
  суж: Target,
};

function resolveGoalIcon(archetype: string): LucideIcon {
  const lower = archetype.toLowerCase();
  for (const [pattern, icon] of Object.entries(GOAL_ICON_MAP)) {
    const regex = new RegExp(pattern, 'i');
    if (regex.test(lower)) return icon;
  }
  return FlaskConical;
}

const GOAL_COLORS: Record<string, string> = {
  увлажн: 'bg-sky-100 text-sky-700 border-sky-200',
  hydrat: 'bg-sky-100 text-sky-700 border-sky-200',
  moisture: 'bg-sky-100 text-sky-700 border-sky-200',
  barrier: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  восстан: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  repair: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  brightening: 'bg-amber-100 text-amber-700 border-amber-200',
  осветл: 'bg-amber-100 text-amber-700 border-amber-200',
  radiance: 'bg-amber-100 text-amber-700 border-amber-200',
  'anti.*aging': 'bg-violet-100 text-violet-700 border-violet-200',
  антивозр: 'bg-violet-100 text-violet-700 border-violet-200',
  age: 'bg-violet-100 text-violet-700 border-violet-200',
  'anti.*acne': 'bg-rose-100 text-rose-700 border-rose-200',
  acne: 'bg-rose-100 text-rose-700 border-rose-200',
  пробл: 'bg-rose-100 text-rose-700 border-rose-200',
  akne: 'bg-rose-100 text-rose-700 border-rose-200',
  exfoliat: 'bg-orange-100 text-orange-700 border-orange-200',
  кислот: 'bg-orange-100 text-orange-700 border-orange-200',
  acid: 'bg-orange-100 text-orange-700 border-orange-200',
  soothing: 'bg-teal-100 text-teal-700 border-teal-200',
  успок: 'bg-teal-100 text-teal-700 border-teal-200',
  calm: 'bg-teal-100 text-teal-700 border-teal-200',
  spf: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  солнц: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  sun: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  nourish: 'bg-lime-100 text-lime-700 border-lime-200',
  питат: 'bg-lime-100 text-lime-700 border-lime-200',
  rich: 'bg-lime-100 text-lime-700 border-lime-200',
  treatment: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  терап: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  treat: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  gentle: 'bg-teal-100 text-teal-700 border-teal-200',
  мягк: 'bg-teal-100 text-teal-700 border-teal-200',
  deep: 'bg-blue-100 text-blue-700 border-blue-200',
  глубок: 'bg-blue-100 text-blue-700 border-blue-200',
  cleanse: 'bg-blue-100 text-blue-700 border-blue-200',
  очищ: 'bg-blue-100 text-blue-700 border-blue-200',
  makeup: 'bg-pink-100 text-pink-700 border-pink-200',
  demak: 'bg-pink-100 text-pink-700 border-pink-200',
  снят: 'bg-pink-100 text-pink-700 border-pink-200',
  ph: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  balance: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  баланс: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  astringent: 'bg-orange-100 text-orange-700 border-orange-200',
  суж: 'bg-orange-100 text-orange-700 border-orange-200',
};

function resolveGoalColors(archetype: string): string {
  const lower = archetype.toLowerCase();
  for (const [pattern, colors] of Object.entries(GOAL_COLORS)) {
    const regex = new RegExp(pattern, 'i');
    if (regex.test(lower)) return colors;
  }
  return 'bg-gray-100 text-gray-700 border-gray-200';
}

export function GoalBadge() {
  const { currentAnalysis, profile } = useAppStore();

  if (!currentAnalysis) return null;

  // 1. Prefer dominant action axis from productProfile.actions (ground truth).
  // Deterministic selection by continuous weight (see productActions.ts) so a
  // vitamin-C serum surfaces "Осветление" rather than an arbitrary tied axis.
  const dominant = currentAnalysis.productProfile
    ? getDominantAction(currentAnalysis.productProfile.actions)
    : null;

  if (dominant) {
    const Icon = AXIS_ICON_MAP[dominant.axis] || FlaskConical;
    const colorClass = AXIS_COLOR_MAP[dominant.axis] || 'bg-gray-100 text-gray-700 border-gray-200';
    return (
      <div className="flex justify-center px-4 pt-3">
        <div
          className={clsx(
            'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-semibold shadow-sm',
            colorClass,
          )}
        >
          <Icon size={14} />
          <span>{dominant.labelRu}</span>
        </div>
      </div>
    );
  }

  // 2. Fallback: localized archetype string
  const isEn = profile.language === 'en';
  const archetype =
    (isEn && currentAnalysis.productProfile?.archetypeLabelEn) ||
    currentAnalysis.productProfile?.archetypeLabelRu ||
    currentAnalysis.algorithmVerdict;

  if (!archetype) return null;

  const Icon = resolveGoalIcon(archetype);
  const colorClass = resolveGoalColors(archetype);

  return (
    <div className="flex justify-center px-4 pt-3">
      <div
        className={clsx(
          'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-semibold shadow-sm',
          colorClass,
        )}
      >
        <Icon size={14} />
        <span>{archetype}</span>
      </div>
    </div>
  );
}
