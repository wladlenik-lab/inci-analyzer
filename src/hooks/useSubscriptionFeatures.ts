import { useMemo } from 'react';
import { useAppStore } from '../store';

export function useSubscriptionFeatures() {
  const { subscriptionTier, subscriptionExpiry } = useAppStore();

  // Шаг 11: тариф Pro упразднён; исторические pro-проверки эквивалентны premium.
  const hasActiveProSubscription = useMemo(() => {
    if (subscriptionTier === 'free') return false;
    if (subscriptionExpiry) {
      const expiryDate = new Date(subscriptionExpiry);
      return expiryDate > new Date();
    }
    return subscriptionTier === 'premium';
  }, [subscriptionTier, subscriptionExpiry]);

  const hasActivePremiumSubscription = hasActiveProSubscription;

  return {
    hasActiveProSubscription,
    hasActivePremiumSubscription,
    subscriptionTier,
  };
}
