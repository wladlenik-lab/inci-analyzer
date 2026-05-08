import { FileText, MessageSquare } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { UserProfile } from '../../../types';

interface Props {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  onCopyToast: (message: string) => void;
}

/**
 * Centred confirmation modal shown after the user taps "Оформить через
 * Telegram" in the subscription section.  Renders a copyable template
 * message and routes them to the Telegram contact.
 */
export function LeavingAppModal({ open, onClose, profile, onCopyToast }: Props) {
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
            <h3 className="font-sans font-semibold text-[20px] text-text-primary mb-2">Оформление Premium</h3>
            <p className="font-sans text-[14px] text-text-secondary mb-4">
              Напишите разработчику в Telegram для активации подписки. Пожалуйста, скопируйте шаблон ниже.
            </p>

            <div
              className="bg-[#F5F5F0] rounded-xl p-3 mb-6 text-left border border-border-light relative group cursor-pointer"
              onClick={() => {
                const text = `Привет! Хочу оформить Premium подписку на INCI Analyzer.\nМой email: ${profile.email || 'укажите_ваш_email'}`;
                navigator.clipboard.writeText(text);
                onCopyToast('Шаблон скопирован!');
                if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
              }}
            >
              <p className="font-sans text-[13px] text-text-primary whitespace-pre-wrap font-mono">
                Привет! Хочу оформить Premium подписку на INCI Analyzer.
                Мой email: {profile.email || 'укажите_ваш_email'}
              </p>
              <div className="absolute top-2 right-2 text-text-tertiary group-active:text-primary transition-colors">
                <FileText size={16} />
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
                  onClose();
                }}
                className="flex-1 h-[52px] bg-surface-secondary text-text-primary rounded-2xl font-sans font-semibold text-[16px] active:scale-95 transition-transform"
              >
                Отмена
              </button>
              <button
                onClick={() => {
                  if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
                  onClose();
                  window.open('https://t.me/your_telegram_username', '_blank');
                }}
                className="flex-1 h-[52px] bg-[#2AABEE] text-white rounded-2xl font-sans font-semibold text-[16px] active:scale-95 transition-transform flex items-center justify-center gap-2"
              >
                <MessageSquare size={18} />
                Telegram
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
