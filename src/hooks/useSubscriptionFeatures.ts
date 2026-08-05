import { useMemo } from 'react';
import { useAppStore } from '../store';

export function useSubscriptionFeatures() {
  const { subscriptionTier, subscriptionExpiry } = useAppStore();

  const hasActiveProSubscription = useMemo(() => {
    if (subscriptionTier === 'free') return false;
    if (subscriptionExpiry) {
      const expiryDate = new Date(subscriptionExpiry);
      return expiryDate > new Date();
    }
    return subscriptionTier === 'pro' || subscriptionTier === 'premium';
  }, [subscriptionTier, subscriptionExpiry]);

  const hasActivePremiumSubscription = useMemo(() => {
    if (subscriptionTier === 'free' || subscriptionTier === 'pro') return false;
    if (subscriptionExpiry) {
      const expiryDate = new Date(subscriptionExpiry);
      return expiryDate > new Date();
    }
    return subscriptionTier === 'premium';
  }, [subscriptionTier, subscriptionExpiry]);

  return {
    hasActiveProSubscription,
    hasActivePremiumSubscription,
    subscriptionTier,
  };
}
