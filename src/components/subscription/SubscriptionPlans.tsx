import React from "react";
import { Check, Star } from "lucide-react";
import { useAppStore } from "../../store";
import type { SubscriptionPlan, SubscriptionTier } from "../../types";

const PLANS: SubscriptionPlan[] = [
  {
    tier: "free",
    label: "Базовый",
    priceStars: 0,
    priceLabel: "Бесплатно",
    description: "Для начинающих. 5 анализов в день.",
    features: [
      "5 анализов состава в день",
      "Базовая оценка ингредиентов",
      "История анализов",
      "Режим беременности",
    ],
  },
  {
    tier: "pro",
    label: "Pro",
    priceStars: 100,
    priceLabel: "100 ★",
    description: "Для энтузиастов. Безлимитные анализы.",
    features: [
      "Безлимитные анализы",
      "Детальные рекомендации",
      "Проверка косметички",
      "Сравнение продуктов",
    ],
    highlighted: true,
  },
  {
    tier: "premium",
    label: "Premium",
    priceStars: 250,
    priceLabel: "250 ★",
    description: "Всё включено. AI-ассистент.",
    features: [
      "Всё из Pro",
      "AI-ассистент Spirit",
      "Персональные рутины",
      "Приоритетная поддержка",
    ],
  },
];

export function SubscriptionPlans({ onClose }: { onClose: () => void }) {
  const { subscriptionTier, setSubscriptionTier, addToast } = useAppStore();

  const handleSelect = (tier: SubscriptionTier) => {
    if (tier === "free") {
      setSubscriptionTier("free");
      addToast("Базовый тариф активирован", "success");
      onClose();
      return;
    }
    // Simulate Telegram Stars purchase flow
    addToast(`Откройте Telegram Stars для оплаты ${tier}`, "info");
    // In production: call Bot API invoice or deep link
    setSubscriptionTier(tier, new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString());
    onClose();
  };

  return (
    <div className="flex-1 overflow-y-auto momentum-scroll bg-background pb-24 min-h-0">
      <div className="pt-safe pt-6 px-5">
        <h2 className="font-serif font-bold text-[24px] text-text-primary">Подписки</h2>
        <p className="font-sans text-[14px] text-text-secondary mt-1">Выберите тариф, который подходит вам</p>
      </div>

      <div className="mt-6 px-5 space-y-4">
        {PLANS.map((plan) => {
          const isActive = subscriptionTier === plan.tier;
          return (
            <div
              key={plan.tier}
              className={`relative bg-surface border rounded-[24px] p-5 transition-all ${
                plan.highlighted
                  ? "border-primary shadow-lg shadow-primary/10"
                  : "border-border-main"
              } ${isActive ? "ring-2 ring-primary" : ""}`}
            >
              {plan.highlighted && (
                <div className="absolute -top-3 left-5 bg-primary text-white text-[11px] font-semibold px-3 py-1 rounded-full uppercase tracking-wide">
                  Популярный
                </div>
              )}
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-sans font-semibold text-[18px] text-text-primary">{plan.label}</h3>
                  <p className="font-sans text-[13px] text-text-secondary mt-0.5">{plan.description}</p>
                </div>
                <div className="flex items-center space-x-1 bg-surface-secondary px-3 py-1.5 rounded-full">
                  <Star size={14} className="text-primary" />
                  <span className="font-sans font-semibold text-[14px] text-text-primary">{plan.priceLabel}</span>
                </div>
              </div>

              <ul className="mt-4 space-y-2">
                {plan.features.map((f, i) => (
                  <li key={i} className="flex items-center space-x-2">
                    <Check size={16} className="text-status-good shrink-0" />
                    <span className="font-sans text-[14px] text-text-secondary">{f}</span>
                  </li>
                ))}
              </ul>

              <button
                onClick={() => handleSelect(plan.tier)}
                className={`w-full mt-5 h-12 rounded-2xl font-sans font-semibold text-[15px] transition-transform active:scale-[0.98] ${
                  isActive
                    ? "bg-status-good-light text-status-good border border-status-good"
                    : plan.highlighted
                      ? "bg-primary text-white"
                      : "bg-surface-secondary text-text-primary border border-border-main"
                }`}
              >
                {isActive ? "Активно" : "Выбрать"}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
