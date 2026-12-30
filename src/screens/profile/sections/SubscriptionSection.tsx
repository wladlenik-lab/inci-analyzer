import { Star } from 'lucide-react';
import { Row, RowGroup, SectionTitle } from '../../../components/ui';
import { useAppStore } from '../../../store';
import { useTranslation } from '../../../i18n';
import type { UserProfile, SubscriptionTier } from '../../../types';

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

  const hint =
    subscriptionTier === 'free' || !subscriptionExpiry
      ? undefined
      : isExpired
        ? t('profile.subscriptionExpired')
        : t('profile.subscriptionValidUntil').replace(
            '{{date}}',
            new Date(subscriptionExpiry).toLocaleDateString(
              profile.language === 'ru' ? 'ru-RU' : 'en-US',
            ),
          );

  return (
    <section className="space-y-3">
      <SectionTitle>{t('profile.subscription')}</SectionTitle>
      <RowGroup>
        <Row
          icon={Star}
          title={TIER_LABELS[subscriptionTier]}
          hint={hint}
          onClick={() => onOpenPlans()}
        />
      </RowGroup>
    </section>
  );
}
