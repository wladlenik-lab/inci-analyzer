import { motion, AnimatePresence } from 'motion/react';
import { useDialogA11y } from '../../../hooks/useDialogA11y';

type Translator = (key: string) => string;

interface Props {
  open: boolean;
  onClose: () => void;
  /** Обычный выход: сессия закрывается, локальные данные на устройстве остаются. */
  onSignOut: () => void;
  /** Выход на общем устройстве: дополнительно стираем историю и черновики. */
  onSignOutAndErase: () => void;
  t: Translator;
}

/**
 * Подтверждение выхода из аккаунта.
 *
 * Почему модалка, а не одна кнопка: `onLogout` в сторе существует с самого
 * начала приложения, но до 18.10.2026 до него не вели ни один элемент
 * интерфейса — выйти можно было только удалив аккаунт. Когда кнопка
 * появилась, встал второй вопрос: разборы хранятся локально (IndexedDB) и
 * выходом не стираются. На своём телефоне это плюс (зашёл обратно — история
 * на месте), на чужом — утечка. Поэтому выбор из двух вариантов, а не молча
 * одно действие.
 */
export function LogoutModal({ open, onClose, onSignOut, onSignOutAndErase, t }: Props) {
  const dialogRef = useDialogA11y<HTMLDivElement>(open, onClose);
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
            ref={dialogRef}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            role="dialog"
            aria-modal="true"
            aria-label={t('profile.logoutTitle')}
            tabIndex={-1}
            className="bg-surface fixed top-1/2 right-8 left-8 z-[80] -translate-y-1/2 rounded-3xl p-6 shadow-xl outline-none"
          >
            <h3 className="text-text-primary mb-2 text-center font-sans text-[20px] font-semibold">
              {t('profile.logoutTitle')}
            </h3>
            <p className="text-text-secondary mb-6 text-center font-sans text-[14px] leading-relaxed">
              {t('profile.logoutDesc')}
            </p>

            <div className="space-y-3">
              <button
                type="button"
                onClick={onSignOut}
                data-testid="logout-confirm"
                className="bg-primary text-text-on-primary h-13 w-full rounded-2xl font-sans text-[16px] font-semibold transition-transform active:scale-95"
              >
                {t('profile.logoutConfirm')}
              </button>
              <button
                type="button"
                onClick={onSignOutAndErase}
                data-testid="logout-erase"
                className="bg-surface-secondary border-status-danger/30 text-text-primary h-13 w-full rounded-2xl border font-sans text-[15px] font-semibold transition-transform active:scale-95"
              >
                {t('profile.logoutAndWipe')}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="text-text-tertiary h-11 w-full rounded-2xl font-sans text-[15px] font-medium transition-opacity active:opacity-60"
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
