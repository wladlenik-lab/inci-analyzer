import { motion, AnimatePresence } from 'motion/react';
import type { UserProfile } from '../../../types';

type Translator = (key: string) => any;

interface Props {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  profile: UserProfile;
  t: Translator;
}

/**
 * Centred confirmation modal for the "Очистить кэш" action.
 *
 * The actual cache wipe is owned by the parent so the parent can also
 * update the displayed cache size.  This component just renders the
 * confirm/cancel chrome.
 */
export function ClearCacheModal({ open, onClose, onConfirm, profile, t }: Props) {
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
            className="fixed top-1/2 left-8 right-8 -translate-y-1/2 bg-surface rounded-3xl z-[80] p-6 shadow-xl"
          >
            <h3 className="font-sans font-semibold text-[20px] text-text-primary text-center mb-2">{t('profile.clearCacheTitle')}</h3>
            <p className="font-sans text-[14px] text-text-secondary text-center mb-6 leading-relaxed whitespace-pre-line">
              {t('profile.clearCacheDesc')}
            </p>

            <div className="space-y-3">
              <button
                onClick={() => {
                  onConfirm();
                  if (profile.haptics && navigator.vibrate) navigator.vibrate([10, 30, 10]);
                }}
                className="w-full h-[52px] bg-status-danger text-white rounded-2xl font-sans font-semibold text-[16px] active:scale-95 transition-transform"
              >
                {t('profile.clear')}
              </button>
              <button
                onClick={onClose}
                className="w-full h-[52px] bg-surface-secondary text-text-primary rounded-2xl font-sans font-semibold text-[16px] active:scale-95 transition-transform"
              >
                {t('profile.cancel')}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
