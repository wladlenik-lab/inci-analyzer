import { ChevronRight, Shield, FileText, MessageSquare, Star, Book, Gift } from 'lucide-react';
import type { UserProfile } from '../../../types';

type Translator = (key: string) => any;

interface Props {
  profile: UserProfile;
  t: Translator;
  onOpenLegal: (which: 'privacy' | 'terms') => void;
  onOpenFeedback: () => void;
  onOpenRating: () => void;
  onOpenKnowledgeBase: () => void;
  onOpenWhatsNew: () => void;
}

/**
 * "О приложении" group: privacy / terms / feedback / rate / KB / What's new.
 */
export function AboutSection({
  profile,
  t,
  onOpenLegal,
  onOpenFeedback,
  onOpenRating,
  onOpenKnowledgeBase,
  onOpenWhatsNew,
}: Props) {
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
          className="h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors cursor-pointer border-b border-[#F5F5F0]"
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
          className="h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors cursor-pointer border-b border-[#F5F5F0]"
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
          className="h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors cursor-pointer border-b border-[#F5F5F0]"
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
          className="h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors cursor-pointer border-b border-[#F5F5F0]"
        >
          <div className="flex items-center">
            <Star size={18} className="text-primary mr-2.5" />
            <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.rateApp')}</span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </div>

        <div
          onClick={() => {
            haptic();
            onOpenKnowledgeBase();
          }}
          className="h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors cursor-pointer border-b border-[#F5F5F0]"
        >
          <div className="flex items-center">
            <Book size={18} className="text-primary mr-2.5" />
            <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.knowledgeBase')}</span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </div>

        <div
          onClick={() => {
            haptic();
            onOpenWhatsNew();
          }}
          className="h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors cursor-pointer"
        >
          <div className="flex items-center">
            <Gift size={18} className="text-primary mr-2.5" />
            <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.whatsNew')}</span>
          </div>
          <ChevronRight size={16} className="text-[#CCCCCC]" />
        </div>
      </div>
    </div>
  );
}
