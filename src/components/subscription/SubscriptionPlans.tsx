import { useState } from 'react';
import { Check, Star } from 'lucide-react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import type { SubscriptionPlan, SubscriptionTier } from '../../types';
import {
  isTelegramMiniApp,
  openInvoice,
  getBotLink,
  openLink,
  createInvoice,
  telegramLogin,
  type TelegramStarsTier,
} from '../../services/telegram';

/** Must match PRICE_MAP in the telegram-miniapp / telegram-webhook functions. */
const PREMIUM_PRICE = { month: 99, year: 990 } as const;
type Period = keyof typeof PREMIUM_PRICE;

export function SubscriptionPlans({ onClose }: { onClose: () => void }) {
  const { subscriptionTier, setSubscriptionTier, addToast, profile, isAuthenticated } =
    useAppStore();
  const { t } = useTranslation(profile.language);
  const [period, setPeriod] = useState<Period>('month');
  const [processing, setProcessing] = useState(false);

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
      priceStars: PREMIUM_PRICE[period],
      priceLabel: `${PREMIUM_PRICE[period]} ★`,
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

  const handleSelect = async (tier: SubscriptionTier) => {
    if (tier === 'free') {
      setSubscriptionTier('free');
      addToast(t('plans.freeActivated'), 'success');
      onClose();
      return;
    }

    // Premium — real Telegram Stars flow.
    if (!isTelegramMiniApp()) {
      // Billing only works inside Telegram; hand the user off to the bot.
      addToast(t('plans.openInTelegram'), 'info');
      const botLink = getBotLink('premium');
      if (botLink) openLink(botLink);
      return;
    }
    if (processing) return;

    setProcessing(true);
    addToast(t('plans.processing'), 'info');
    try {
      // Ensure the account is linked (telegram_id) so the webhook can grant
      // Premium after payment. Silent login normally did this on app open.
      if (!isAuthenticated) {
        await telegramLogin().catch(() => {});
      }

      const starsTier: TelegramStarsTier = period === 'year' ? 'premium_year' : 'premium_month';
      const { invoiceUrl, error } = await createInvoice(starsTier);
      if (error || !invoiceUrl) {
        addToast(t('plans.paymentFailed'), 'error');
        return;
      }

      const status = await openInvoice(invoiceUrl);
      if (status === 'paid') {
        // The webhook grants Premium in the DB; mirror it locally for instant
        // UI feedback (account.isPremium + badge update via setSubscriptionTier).
        const months = period === 'year' ? 12 : 1;
        const expiry = new Date(Date.now() + months * 30 * 24 * 60 * 60 * 1000).toISOString();
        setSubscriptionTier('premium', expiry);
        addToast(t('plans.paid'), 'success');
        onClose();
      } else if (status === 'cancelled') {
        addToast(t('plans.paymentCancelled'), 'info');
      } else {
        addToast(t('plans.paymentFailed'), 'error');
      }
    } finally {
      setProcessing(false);
    }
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
              className={`bg-surface relative rounded-3xl border p-5 transition-all ${
                plan.highlighted
                  ? 'border-primary shadow-primary/10 shadow-lg'
                  : 'border-border-main'
              } ${isActive ? 'ring-primary ring-2' : ''}`}
            >
              {plan.highlighted && (
                <div className="bg-primary text-text-on-primary absolute -top-3 left-5 rounded-full px-3 py-1 text-[11px] font-semibold tracking-wide uppercase">
                  {t('plans.popular')}
                </div>
              )}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="text-text-primary font-sans text-[18px] font-semibold">
                    {plan.label}
                  </h3>
                  <p className="text-text-secondary mt-0.5 font-sans text-[13px]">
                    {plan.description}
                  </p>
                </div>
                <div className="bg-surface-secondary flex shrink-0 items-center space-x-1 rounded-full px-3 py-1.5 whitespace-nowrap">
                  <Star size={14} className="text-primary shrink-0" />
                  <span className="text-text-primary font-sans text-[14px] font-semibold whitespace-nowrap">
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

              {plan.tier === 'premium' && (
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {(['month', 'year'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPeriod(p)}
                      className={`rounded-2xl border px-3 py-2 text-center font-sans transition-all ${
                        period === p
                          ? 'border-primary bg-primary/10'
                          : 'border-border-main bg-surface-secondary'
                      }`}
                    >
                      <span
                        className={`block text-[13px] font-semibold ${
                          period === p ? 'text-primary' : 'text-text-secondary'
                        }`}
                      >
                        {p === 'month' ? t('plans.periodMonth') : t('plans.periodYear')}
                        {p === 'year' && (
                          <span className="text-status-good ml-1 text-[11px] font-bold">
                            {t('plans.saveBadge')}
                          </span>
                        )}
                      </span>
                      <span className="text-text-tertiary mt-0.5 block text-[12px]">
                        {PREMIUM_PRICE[p]} ★
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <button
                onClick={() => handleSelect(plan.tier)}
                disabled={processing}
                className={`mt-5 h-12 w-full rounded-2xl font-sans text-[15px] font-semibold transition-transform active:scale-[0.98] disabled:opacity-60 ${
                  isActive
                    ? 'bg-status-good-light text-status-good border-status-good border'
                    : plan.highlighted
                      ? 'bg-primary text-text-on-primary'
                      : 'bg-surface-secondary text-text-primary border-border-main border'
                }`}
              >
                {isActive
                  ? t('plans.active')
                  : processing
                    ? t('plans.processing')
                    : plan.tier === 'premium'
                      ? t('plans.payStars', { stars: PREMIUM_PRICE[period] })
                      : t('plans.select')}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
