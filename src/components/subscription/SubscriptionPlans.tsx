import React from 'react';
import { Check, Star } from 'lucide-react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import type { SubscriptionPlan, SubscriptionTier } from '../../types';

export function SubscriptionPlans({ onClose }: { onClose: () => void }) {
  const { subscriptionTier, setSubscriptionTier, addToast, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  const PLANS: SubscriptionPlan[] = [
    {
      tier: 'free',
      label: t('profile.tierFree'),
      priceStars: 0,
      priceLabel: t('plans.free'),
      description: t('plans.freeDesc'),
      features: [t('plans.freeF1'), t('plans.freeF2'), t('plans.freeF3'), t('plans.freeF4')],
    },
    {
      tier: 'premium',
      label: 'Premium',
      priceStars: 250,
      priceLabel: '250 ★',
      description: t('plans.premiumDesc'),
      features: [
        t('plans.premiumF1'),
        t('plans.premiumF2'),
        t('plans.premiumF3'),
        t('plans.premiumF4'),
      ],
      highlighted: true,
    },
  ];

  const handleSelect = (tier: SubscriptionTier) => {
    if (tier === 'free') {
      setSubscriptionTier('free');
      addToast(t('plans.freeActivated'), 'success');
      onClose();
      return;
    }
    // Simulate Telegram Stars purchase flow
    addToast(t('plans.openStars').replace('{{tier}}', tier), 'info');
    // In production: call Bot API invoice or deep link
    setSubscriptionTier(tier, new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString());
    onClose();
  };

  return (
    <div className="momentum-scroll bg-background min-h-0 flex-1 overflow-y-auto pb-24">
      <div className="px-5 pt-6">
        <h2 className="text-text-primary font-serif text-[24px] font-bold">{t('plans.title')}</h2>
        <p className="text-text-secondary mt-1 font-sans text-[14px]">{t('plans.subtitle')}</p>
      </div>

      <div className="mt-6 space-y-4 px-5">
        {PLANS.map((plan) => {
          const isActive = subscriptionTier === plan.tier;
          return (
            <div
              key={plan.tier}
              className={`bg-surface rounded-6 relative border p-5 transition-all ${
                plan.highlighted
                  ? 'border-primary shadow-primary/10 shadow-lg'
                  : 'border-border-main'
              } ${isActive ? 'ring-primary ring-2' : ''}`}
            >
              {plan.highlighted && (
                <div className="bg-primary absolute -top-3 left-5 rounded-full px-3 py-1 text-[11px] font-semibold tracking-wide text-white uppercase">
                  {t('plans.popular')}
                </div>
              )}
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-text-primary font-sans text-[18px] font-semibold">
                    {plan.label}
                  </h3>
                  <p className="text-text-secondary mt-0.5 font-sans text-[13px]">
                    {plan.description}
                  </p>
                </div>
                <div className="bg-surface-secondary flex items-center space-x-1 rounded-full px-3 py-1.5">
                  <Star size={14} className="text-primary" />
                  <span className="text-text-primary font-sans text-[14px] font-semibold">
                    {plan.priceLabel}
                  </span>
                </div>
              </div>

              <ul className="mt-4 space-y-2">
                {plan.features.map((f, i) => (
                  <li key={i} className="flex items-center space-x-2">
                    <Check size={16} className="text-status-good shrink-0" />
                    <span className="text-text-secondary font-sans text-[14px]">{f}</span>
                  </li>
                ))}
              </ul>

              <button
                onClick={() => handleSelect(plan.tier)}
                className={`mt-5 h-12 w-full rounded-2xl font-sans text-[15px] font-semibold transition-transform active:scale-[0.98] ${
                  isActive
                    ? 'bg-status-good-light text-status-good border-status-good border'
                    : plan.highlighted
                      ? 'bg-primary text-white'
                      : 'bg-surface-secondary text-text-primary border-border-main border'
                }`}
              >
                {isActive ? t('plans.active') : t('plans.select')}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
