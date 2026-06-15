/**
 * ExpertTipCard.tsx
 * 
 * Displays a personalized expert tip widget on the ResultScreen.
 * Integrates with the rule-based engine from constants/expertArticles.ts
 * and renders i18n strings via useTranslation.
 */

import React, { useMemo } from 'react';
import { Lightbulb, Sparkles, AlertTriangle, Sun, Shield } from 'lucide-react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import {
  type AnalysisContext,
  type AdviceCategory,
  pickExpertTip,
} from '../../constants/expertArticles';
import type { AnalysisResult } from '../../types';

interface ExpertTipCardProps {
  analysis: AnalysisResult;
}

const CATEGORY_META: Record<AdviceCategory, { icon: React.ReactNode; color: string; bgClass: string; borderClass: string }> = {
  ingredient_spotlight: {
    icon: <Sparkles size={16} />,
    color: 'text-indigo-600',
    bgClass: 'bg-indigo-50',
    borderClass: 'border-indigo-100',
  },
  routine_order: {
    icon: <Sun size={16} />,
    color: 'text-amber-600',
    bgClass: 'bg-amber-50',
    borderClass: 'border-amber-100',
  },
  safety_warning: {
    icon: <Shield size={16} />,
    color: 'text-red-600',
    bgClass: 'bg-red-50',
    borderClass: 'border-red-100',
  },
  personalization: {
    icon: <Lightbulb size={16} />,
    color: 'text-emerald-600',
    bgClass: 'bg-emerald-50',
    borderClass: 'border-emerald-100',
  },
  seasonal: {
    icon: <Sun size={16} />,
    color: 'text-sky-600',
    bgClass: 'bg-sky-50',
    borderClass: 'border-sky-100',
  },
  conflict_resolution: {
    icon: <AlertTriangle size={16} />,
    color: 'text-orange-600',
    bgClass: 'bg-orange-50',
    borderClass: 'border-orange-100',
  },
};

export function ExpertTipCard({ analysis }: ExpertTipCardProps) {
  const { profile, cosmeticBag } = useAppStore();
  const { t } = useTranslation(profile.language);

  const tip = useMemo(() => {
    const ctx: AnalysisContext = {
      detectedIngredients: analysis.ingredients.map((i) => i.name),
      warnings: analysis.warnings,
      isPregnant: !!profile.pregnancy,
      skinType: profile.skinType || 'normal',
      sensitivity: profile.sensitivity || 'low',
      concerns: profile.concerns || [],
      productType: analysis.productType,
      cosmeticBagTypes: cosmeticBag.map((item) => item.productType),
      comedogenic: analysis.comedogenic || [],
    };
    return pickExpertTip(ctx);
  }, [analysis, profile, cosmeticBag]);

  if (!tip) return null;

  const meta = CATEGORY_META[tip.category];
  const title = t(`expertTips.title.${tip.titleKey}` as any);
  const body = t(`expertTips.body.${tip.bodyKey}` as any);

  return (
    <div className="px-4 pt-3">
      <div className={`rounded-2xl border ${meta.borderClass} ${meta.bgClass} overflow-hidden`}>
        <div className="p-4">
          <div className="flex items-start gap-3">
            <div className={`w-8 h-8 rounded-xl ${meta.bgClass} flex items-center justify-center shrink-0 ${meta.color}`}>
              {meta.icon}
            </div>
            <div className="flex-1 min-w-0">
              <h3 className={`text-[13px] font-bold ${meta.color} mb-1`}>
                {title}
              </h3>
              <p className="text-[12px] text-text-secondary leading-relaxed">
                {body}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ExpertTipCard;