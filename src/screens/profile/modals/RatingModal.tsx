import { Star } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { openAppStoreReview } from '../../../config/store';
import type { UserProfile } from '../../../types';

type Translator = (key: string) => any;

interface Props {
  open: boolean;
  onClose: () => void;
  onOpenFeedback: () => void;
  profile: UserProfile;
  t: Translator;
}

/**
 * Modal asking the user whether they enjoy the app.
 *
 * - "Yes" opens the App Store review flow (or apple's main store as
 *   fallback if the helper returns false).
 * - "No" routes to the feedback form so the user can tell us what's
 *   wrong instead.
 */
export function RatingModal({ open, onClose, onOpenFeedback, profile, t }: Props) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/40 z-[70] backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="fixed top-1/2 left-8 right-8 -translate-y-1/2 bg-surface rounded-3xl z-[80] p-6 shadow-xl text-center"
          >
            <div className="w-16 h-16 bg-primary-light rounded-full flex items-center justify-center mx-auto mb-4">
              <Star size={32} className="text-primary fill-primary" />
            </div>
            <h3 className="font-sans font-semibold text-[20px] text-text-primary mb-2">{t('profile.ratingTitle')}</h3>
            <p className="font-sans text-[14px] text-text-secondary mb-6">{t('profile.ratingDesc')}</p>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
                  onClose();
                  onOpenFeedback();
                }}
                className="flex-1 h-[52px] bg-surface-secondary text-text-primary rounded-2xl font-sans font-semibold text-[16px] active:scale-95 transition-transform"
              >
                {t('profile.ratingNo')}
              </button>
              <button
                onClick={() => {
                  if (profile.haptics && navigator.vibrate) navigator.vibrate([10, 30, 10]);
                  onClose();
                  const opened = openAppStoreReview();
                  if (!opened) {
                    window.open('https://apps.apple.com/', '_blank', 'noopener,noreferrer');
                  }
                }}
                className="flex-1 h-[52px] bg-primary text-white rounded-2xl font-sans font-semibold text-[16px] active:scale-95 transition-transform"
              >
                {t('profile.ratingYes')}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
