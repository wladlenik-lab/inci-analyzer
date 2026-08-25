import React from 'react';
import { Zap, Lock, ArrowRight, Sparkles, ShieldCheck, Target, BarChart3 } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useSubscriptionFeatures } from '../../hooks';
import { useNavigate } from 'react-router';
import { useAppStore } from '../../store/appStore';

interface ProFeatureProps {
  children: React.ReactNode;
  title?: string;
  description?: string;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
  featureType?: 'analysis' | 'safety' | 'details' | 'comparison';
}

type TranslateFn = (key: string, params?: Record<string, unknown>) => unknown;

/** Конфиг фич собирается из i18n-ключей result.pro.* (RU/EN паритет). */
function getFeatureConfig(
  featureType: NonNullable<ProFeatureProps['featureType']>,
  t: TranslateFn,
) {
  const label = (key: string) => {
    const res = t(`result.pro.${key}`);
    return typeof res === 'string' ? res : key;
  };
  const config: Record<
    NonNullable<ProFeatureProps['featureType']>,
    {
      icon: React.ComponentType<{ size?: number; className?: string }>;
      title: string;
      description: string;
      features: string[];
    }
  > = {
    analysis: {
      icon: Sparkles,
      title: label('analysisTitle'),
      description: label('analysisDesc'),
      features: [label('analysisF1'), label('analysisF2'), label('analysisF3')],
    },
    safety: {
      icon: ShieldCheck,
      title: label('safetyTitle'),
      description: label('safetyDesc'),
      features: [label('safetyF1'), label('safetyF2'), label('safetyF3')],
    },
    details: {
      icon: Target,
      title: label('detailsTitle'),
      description: label('detailsDesc'),
      features: [label('detailsF1'), label('detailsF2'), label('detailsF3')],
    },
    comparison: {
      icon: BarChart3,
      title: label('comparisonTitle'),
      description: label('comparisonDesc'),
      features: [label('comparisonF1'), label('comparisonF2'), label('comparisonF3')],
    },
  };
  return config[featureType];
}

export function ProFeature({
  children,
  title,
  description,
  icon: CustomIcon,
  featureType = 'analysis',
}: ProFeatureProps) {
  const { hasActiveProSubscription } = useSubscriptionFeatures();
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();

  if (hasActiveProSubscription) {
    return <>{children}</>;
  }

  const config = getFeatureConfig(featureType, t);
  const Icon = CustomIcon || config.icon;

  return (
    <div className="px-4 pt-4">
      <div className="from-primary/10 via-primary/5 to-primary/10 border-primary/20 overflow-hidden rounded-2xl border bg-linear-to-br">
        {/* Header with lock icon */}
        <div className="border-primary/10 flex items-center justify-between border-b bg-white/50 px-4 py-3 dark:bg-black/25">
          <div className="flex items-center gap-2">
            <Icon size={16} className="text-primary" />
            <span className="text-text-primary text-[14px] font-semibold">
              {title || config.title}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Lock size={12} className="text-primary" />
            <span className="text-primary bg-primary/10 rounded-full px-2 py-0.5 text-[11px] font-semibold">
              PRO
            </span>
          </div>
        </div>

        {/* Content preview */}
        <div className="space-y-3 p-4">
          <p className="text-text-secondary text-[13px] leading-relaxed">
            {description || config.description}
          </p>

          {/* Features list */}
          <div className="space-y-1.5">
            {config.features.map((feature, idx) => (
              <div key={idx} className="text-text-tertiary flex items-center gap-2 text-[12px]">
                <div className="bg-primary/40 h-1.5 w-1.5 rounded-full" />
                {feature}
              </div>
            ))}
          </div>

          {/* CTA Button */}
          <button
            onClick={() => navigate('/profile', { state: { openPlans: true } })}
            className="bg-primary hover:bg-primary/90 mt-2 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-[14px] font-semibold text-white transition-colors active:scale-[0.98]"
          >
            <Zap size={16} />
            {t('result.upgradeToPro')}
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
