import { Star, ChevronRight } from 'lucide-react';
import { useAppStore } from '../../../store';
import { useTranslation } from '../../../i18n';
import type { UserProfile, SubscriptionTier } from '../../../types';

const TIER_COLORS: Record<SubscriptionTier, string> = {
  free: 'bg-status-unknown-light text-status-unknown',
  premium: 'bg-primary-light text-primary',
};

type Translator = (key: string) => string;

interface Props {
  profile: UserProfile;
  t: Translator;
  onOpenPlans: () => void;
}

export function SubscriptionSection({ profile, onOpenPlans }: Props) {
  const { subscriptionTier, subscriptionExpiry } = useAppStore();
  const { t } = useTranslation(profile.language);
  const isExpired = subscriptionExpiry ? new Date(subscriptionExpiry) < new Date() : false;

  const TIER_LABELS: Record<SubscriptionTier, string> = {
    free: t('profile.tierFree'),
    premium: t('profile.tierPremium'),
  };

  return (
    <div className="mt-6">
      <h3 className="text-text-tertiary px-4 pb-2 font-sans text-[11px] font-semibold tracking-[1.4px] uppercase">
        {t('profile.subscription')}
      </h3>
      <div className="bg-surface border-border-main mx-4 overflow-hidden rounded-2xl border shadow-sm">
        <button
          onClick={() => {
            onOpenPlans();
          }}
          className="flex w-full items-center justify-between p-4 text-left transition-transform active:scale-[0.99]"
        >
          <div className="flex items-center space-x-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-full ${TIER_COLORS[subscriptionTier]}`}
            >
              <Star size={18} />
            </div>
            <div>
              <p className="text-text-primary font-sans text-[16px] font-semibold">
                {TIER_LABELS[subscriptionTier]}
              </p>
              {subscriptionTier !== 'free' && subscriptionExpiry && !isExpired && (
                <p className="text-text-secondary font-sans text-[12px]">
                  {t('profile.subscriptionValidUntil').replace(
                    '{{date}}',
                    new Date(subscriptionExpiry).toLocaleDateString(
                      profile.language === 'ru' ? 'ru-RU' : 'en-US',
                    ),
                  )}
                </p>
              )}
              {subscriptionTier !== 'free' && isExpired && (
                <p className="text-status-danger font-sans text-[12px]">
                  {t('profile.subscriptionExpired')}
                </p>
              )}
            </div>
          </div>
          <ChevronRight size={20} className="text-text-tertiary" />
        </button>
      </div>
    </div>
  );
}
