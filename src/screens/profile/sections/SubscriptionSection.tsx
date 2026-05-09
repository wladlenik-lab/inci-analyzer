import { Star } from 'lucide-react';
import type { UserProfile } from '../../../types';

const TELEGRAM_URL = 'https://t.me/your_telegram_username';

type Translator = (key: string) => any;

interface Props {
  profile: UserProfile;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  t: Translator;
}

/**
 * "Управление подпиской" group: Premium upgrade button (Telegram).
 *
 * The previous "leaving the app" warning modal was removed — tapping
 * the CTA now jumps straight to Telegram via ``window.open``.  Modal
 * leave-confirmations are an anti-pattern for outbound links and the
 * audit (TZ §2) explicitly called for inline navigation here.
 */
export function SubscriptionSection({ profile }: Props) {
  return (
    <div className="mt-6">
      <h3 className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1.4px] uppercase px-4 pb-2">
        Управление подпиской
      </h3>
      <div className="mx-4 bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
        <div className="p-4">
          <div className="flex items-center mb-2">
            <Star size={20} className="text-[#FFC107] mr-2 fill-[#FFC107]" />
            <span className="font-sans font-semibold text-[16px] text-text-primary">INCI Premium</span>
          </div>
          <p className="font-sans text-[14px] text-text-secondary mb-4 leading-relaxed">
            Безлимитный AI-анализ, сохранение истории и персональная умная косметичка.
          </p>

          <button
            onClick={() => {
              if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
              window.open(TELEGRAM_URL, '_blank', 'noopener,noreferrer');
            }}
            className="w-full h-[52px] bg-primary text-white rounded-2xl flex flex-row items-center justify-center gap-2 active:scale-95 transition-transform"
          >
            <span className="font-sans font-medium text-[15px]">Оформить через Telegram</span>
          </button>
        </div>
      </div>
    </div>
  );
}
