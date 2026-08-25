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
            className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="bg-surface fixed top-1/2 right-8 left-8 z-[80] -translate-y-1/2 rounded-3xl p-6 shadow-xl"
          >
            <h3 className="text-text-primary mb-2 text-center font-sans text-[20px] font-semibold">
              {t('profile.clearCacheTitle')}
            </h3>
            <p className="text-text-secondary mb-6 text-center font-sans text-[14px] leading-relaxed whitespace-pre-line">
              {t('profile.clearCacheDesc')}
            </p>

            <div className="space-y-3">
              <button
                onClick={() => {
                  onConfirm();
                }}
                className="bg-status-danger h-13 w-full rounded-2xl font-sans text-[16px] font-semibold text-white transition-transform active:scale-95"
              >
                {t('profile.clear')}
              </button>
              <button
                onClick={onClose}
                className="bg-surface-secondary text-text-primary h-13 w-full rounded-2xl font-sans text-[16px] font-semibold transition-transform active:scale-95"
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
