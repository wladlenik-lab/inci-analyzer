import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { AccountInfo } from '../../../types';
import { useDialogA11y } from '../../../hooks/useDialogA11y';
import { isTelegramServiceEmail } from '../../../services/telegram';

type Translator = (key: string) => string;

interface Props {
  open: boolean;
  account: AccountInfo | null;
  onClose: () => void;
  onConfirm: (payload: { password?: string; emailConfirmation?: string }) => Promise<void>;
  /** Копия данных файлом: обещана в политике, нужна как раз перед удалением. */
  onExport: () => void;

  t: Translator;
}

/**
 * Confirmation sheet for the destructive ``DELETE /users/me/account``
 * call.
 *
 * Backend (PR-F) accepts two confirmation modes:
 *   - ``password`` — required when ``account.authProvider === 'email'``.
 *   - ``email_confirmation`` — required for OAuth/Telegram users; the
 *     user must echo back their account e-mail (case-insensitive).
 *
 * The modal is fully controlled (``open`` / ``onClose``); the parent
 * owns the result of the request and is responsible for dispatching
 * the local logout / navigation that follows a successful deletion.
 */
export function DeleteAccountModal({ open, account, onClose, onConfirm, onExport, t }: Props) {
  const isEmailAuth = account?.authProvider === 'email';
  // У Telegram-аккаунта вместо почты служебный адрес, человек его не знает:
  // просим ввести слово, а не «tg_123@…».
  const phrase = isTelegramServiceEmail(account?.email)
    ? t('profile.deleteAccountModal.phrase')
    : null;

  const [password, setPassword] = useState('');
  const [emailConfirmation, setEmailConfirmation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dialogRef = useDialogA11y<HTMLDivElement>(open, onClose);

  // Reset every time the sheet re-opens so a previous error/value
  // never leaks across sessions.
  useEffect(() => {
    if (open) {
      setPassword('');
      setEmailConfirmation('');
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  if (!open) return null;

  const typed = emailConfirmation.trim();
  const canSubmit = isEmailAuth
    ? password.length > 0
    : phrase
      ? typed.toUpperCase() === phrase
      : typed.length > 0;

  const handleSubmit = async () => {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(
        isEmailAuth ? { password } : { emailConfirmation: phrase ? (account?.email ?? '') : typed },
      );
    } catch {
      setError(t('profile.deleteAccountModal.error'));
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      {/* Токены поверхности вместо bg-white: модалка удаления аккаунта —
          GDPR-экран, и в тёмной теме белый фон с светлым текстом делал
          кнопки нечитаемыми (бета-аудит 11.12.2026). */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('profile.deleteAccountModal.title')}
        tabIndex={-1}
        className="bg-surface w-full overflow-hidden rounded-t-2xl shadow-xl outline-none sm:max-w-md sm:rounded-2xl"
      >
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <div className="flex items-center gap-2">
            <AlertTriangle size={20} className="text-status-danger" />
            <h2 className="text-text-primary font-serif text-[18px] font-bold">
              {t('profile.deleteAccountModal.title')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="-mr-1 p-1 disabled:opacity-50"
            aria-label={t('common.close')}
          >
            <X size={20} className="text-text-tertiary" />
          </button>
        </div>

        <div className="px-4 pb-4">
          <p className="text-text-secondary font-sans text-[14px] leading-relaxed">
            {t('profile.deleteAccountModal.warning')}
          </p>
          <button
            type="button"
            data-testid="delete-export"
            onClick={onExport}
            className="text-primary min-h-11 text-[14px] font-semibold"
          >
            {t('profile.deleteAccountModal.export')}
          </button>

          {isEmailAuth ? (
            <label className="mt-4 block">
              <span className="text-text-primary font-sans text-[13px] font-medium">
                {t('profile.deleteAccountModal.confirmPassword')}
              </span>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                className="border-border-main bg-surface disabled:bg-surface-secondary mt-1 h-11 w-full rounded-xl border px-3 text-[14px] focus:ring-2 focus:ring-[#C62828]/30 focus:outline-none"
                placeholder="••••••••"
              />
            </label>
          ) : (
            <label className="mt-4 block">
              <span className="text-text-primary font-sans text-[13px] font-medium">
                {phrase
                  ? t('profile.deleteAccountModal.confirmPhrase').replace('{{phrase}}', phrase)
                  : `${t('profile.deleteAccountModal.confirmEmail')}${account?.email ? ` (${account.email})` : ''}`}
              </span>
              <input
                type={phrase ? 'text' : 'email'}
                inputMode={phrase ? 'text' : 'email'}
                autoComplete={phrase ? 'off' : 'email'}
                value={emailConfirmation}
                onChange={(e) => setEmailConfirmation(e.target.value)}
                disabled={submitting}
                className="border-border-main bg-surface disabled:bg-surface-secondary mt-1 h-11 w-full rounded-xl border px-3 text-[14px] focus:ring-2 focus:ring-[#C62828]/30 focus:outline-none"
                placeholder={phrase ?? 'you@example.com'}
              />
            </label>
          )}

          {error ? (
            <div
              role="alert"
              className="bg-status-danger-light text-status-danger mt-3 rounded-lg px-3 py-2 font-sans text-[13px]"
            >
              {error}
            </div>
          ) : null}

          <div className="mt-5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="border-border-main bg-surface text-text-primary active:bg-surface-secondary h-11 rounded-xl border font-sans text-[14px] font-medium disabled:opacity-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!canSubmit || submitting}
              className="h-11 rounded-xl bg-[#C62828] font-sans text-[14px] font-semibold text-white active:bg-[#B71C1C] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? t('profile.deleteAccountModal.deleting') : t('common.delete')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
