import { ChevronRight, Shield, FileText, MessageSquare, Star } from 'lucide-react';
import type { UserProfile } from '../../../types';

type Translator = (key: string) => any;

interface Props {
  profile: UserProfile;
  t: Translator;
  onOpenLegal: (which: 'privacy' | 'terms') => void;
  onOpenFeedback: () => void;
  onOpenRating: () => void;
}

/**
 * "О приложении" group: privacy / terms / feedback / rate.
 *
 * "База знаний" was removed — it now lives as a pinned shortcut in the
 * Spirit chat (PR-K).  "Что нового" was removed — release notes show
 * once as a splash on first launch after an update (PR-K).
 */
export function AboutSection({ profile, t, onOpenLegal, onOpenFeedback, onOpenRating }: Props) {
  const haptic = (ms: number = 10) => {
    if (profile.haptics && navigator.vibrate) navigator.vibrate(ms);
  };

  return (
    <div className="mt-6">
      <h3 className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1.4px] uppercase px-4 pb-2">
        {t('profile.aboutApp')}
      </h3>
      <div className="mx-4 bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
        <div
          onClick={() => {
            haptic();
            onOpenLegal('privacy');
          }}
          className="h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors cursor-pointer border-b border-border-light"
        >
          <div className="flex items-center">
            <Shield size={18} className="text-primary mr-2.5" />
            <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.privacyPolicy')}</span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </div>

        <div
          onClick={() => {
            haptic();
            onOpenLegal('terms');
          }}
          className="h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors cursor-pointer border-b border-border-light"
        >
          <div className="flex items-center">
            <FileText size={18} className="text-primary mr-2.5" />
            <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.termsOfService')}</span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </div>

        <div
          onClick={() => {
            haptic();
            onOpenFeedback();
          }}
          className="h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors cursor-pointer border-b border-border-light"
        >
          <div className="flex items-center">
            <MessageSquare size={18} className="text-primary mr-2.5" />
            <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.sendFeedback')}</span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </div>

        <div
          onClick={() => {
            haptic();
            onOpenRating();
          }}
          className="h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors cursor-pointer"
        >
          <div className="flex items-center">
            <Star size={18} className="text-primary mr-2.5" />
            <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.rateApp')}</span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </div>
      </div>
    </div>
  );
}
