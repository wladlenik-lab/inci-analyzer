import { useState } from 'react';
import { ArrowRight, Star } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import { Mascot } from '../mascot/Mascot';
import { PREMIUM_PRICE } from './premiumPrice';

/** Искры на фоне: координаты подобраны руками, чтобы не спорить с текстом. */
const SPARKS = [
  [31, 74, 0.9, 0],
  [46, 12, 0.8, 1.2],
  [58, 78, 1, 0.6],
  [70, 20, 1.3, 1.8],
  [96, 70, 0.9, 0.9],
] as const;

/** Вход в Premium: Инка в короне выглядывает из карточки и подпрыгивает, если её тронуть. */
export function PremiumCard({ onOpen }: { onOpen: () => void }) {
  const language = useAppStore((s) => s.profile.language);
  const tier = useAppStore((s) => s.subscriptionTier);
  const expiry = useAppStore((s) => s.subscriptionExpiry);
  const { t } = useTranslation(language);
  const [hop, setHop] = useState(0);
  const until = expiry ? new Date(expiry) : null;
  const active = tier === 'premium' && (!until || until > new Date());

  return (
    <button
      type="button"
      data-testid="profile-premium"
      onPointerDown={() => setHop((n) => n + 1)}
      onClick={onOpen}
      className="premium-card relative mt-4 flex min-h-25 w-full items-center rounded-3xl py-4 pr-32 pl-5 text-left"
    >
      <span aria-hidden className="absolute inset-0 overflow-hidden rounded-3xl">
        <span className="premium-glow absolute -top-10 -right-6 h-44 w-44 rounded-full" />
        {SPARKS.map(([left, top, scale, delay]) => (
          <svg
            key={left}
            viewBox="0 0 20 20"
            className="premium-spark absolute h-3.5 w-3.5"
            style={{
              left: `${left}%`,
              top: `${top}%`,
              scale: `${scale}`,
              animationDelay: `${delay}s`,
            }}
          >
            <path
              d="M10 0c.8 6 3.200 9.200 10 10-6.800.8-9.200 4-10 10-.8-6-3.200-9.200-10-10 6.800-.8 9.200-4 10-10Z"
              fill="#ffe3a1"
            />
          </svg>
        ))}
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="block font-serif text-[23px] leading-tight font-bold text-white">
          Premium
        </span>
        <span className="mt-1 block text-[14px] leading-snug text-white/85">
          {active
            ? until
              ? t('premiumCard.until', {
                  date: until.toLocaleDateString(language === 'en' ? 'en-US' : 'ru-RU', {
                    day: 'numeric',
                    month: 'long',
                  }),
                })
              : t('premiumCard.active')
            : t('premiumCard.text')}
        </span>
        {!active && (
          <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#ffd98a] px-3.5 py-1.5 text-[14px] leading-none font-bold text-[#4a3200]">
            {t('premiumCard.from', { price: PREMIUM_PRICE.month })}
            <Star size={14} aria-hidden fill="currentColor" strokeWidth={0} />
            <ArrowRight size={15} aria-hidden />
          </span>
        )}
      </span>
      <span
        key={hop}
        aria-hidden
        className={hop ? 'mascot-hop absolute right-2 bottom-1' : 'absolute right-2 bottom-1'}
      >
        <Mascot pose="crown" className="h-31 w-30" />
      </span>
    </button>
  );
}
