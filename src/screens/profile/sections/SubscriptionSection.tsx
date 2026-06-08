import { Star, ChevronRight } from 'lucide-react';
import { useAppStore } from '../../../store';
import { useTranslation } from '../../../i18n';
import type { UserProfile, SubscriptionTier } from '../../../types';

const TIER_COLORS: Record<SubscriptionTier, string> = {
  free: "bg-status-unknown-light text-status-unknown",
  pro: "bg-primary-light text-primary",
  premium: "bg-status-warning-light text-status-warning",
};

type Translator = (key: string) => any;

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
    pro: t('profile.tierPro'),
    premium: t('profile.tierPremium'),
  };

  return (
    <div className="mt-6">
      <h3 className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1.4px] uppercase px-4 pb-2">
        {t('profile.subscription')}
      </h3>
      <div className="mx-4 bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
        <button
          onClick={() => {
            if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
            onOpenPlans();
          }}
          className="w-full p-4 flex items-center justify-between text-left active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center space-x-3">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center ${TIER_COLORS[subscriptionTier]}`}>
              <Star size={18} />
            </div>
            <div>
              <p className="font-sans font-semibold text-[16px] text-text-primary">{TIER_LABELS[subscriptionTier]}</p>
              {subscriptionTier !== "free" && subscriptionExpiry && !isExpired && (
                <p className="font-sans text-[12px] text-text-secondary">
                  {t('profile.subscriptionValidUntil').replace('{{date}}', new Date(subscriptionExpiry).toLocaleDateString(profile.language === 'ru' ? 'ru-RU' : 'en-US'))}
                </p>
              )}
              {subscriptionTier !== "free" && isExpired && (
                <p className="font-sans text-[12px] text-status-danger">{t('profile.subscriptionExpired')}</p>
              )}
            </div>
          </div>
          <ChevronRight size={20} className="text-text-tertiary" />
        </button>
      </div>
    </div>
  );
}
