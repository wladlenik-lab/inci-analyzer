import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { AccountInfo } from '../../../types';

type Translator = (key: string) => any;

interface Props {
  open: boolean;
  account: AccountInfo | null;
  onClose: () => void;
  onConfirm: (payload: { password?: string; emailConfirmation?: string }) => Promise<void>;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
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
export function DeleteAccountModal({ open, account, onClose, onConfirm }: Props) {
  const isEmailAuth = account?.authProvider === 'email';

  const [password, setPassword] = useState('');
  const [emailConfirmation, setEmailConfirmation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const canSubmit = isEmailAuth ? password.length > 0 : emailConfirmation.trim().length > 0;

  const handleSubmit = async () => {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(isEmailAuth ? { password } : { emailConfirmation: emailConfirmation.trim() });
    } catch (e) {
      setError('Не удалось удалить аккаунт. Попробуйте позже.');
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center">
      <div className="w-full overflow-hidden rounded-t-2xl bg-white shadow-xl sm:max-w-md sm:rounded-2xl">
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <div className="flex items-center gap-2">
            <AlertTriangle size={20} className="text-[#C62828]" />
            <h2 className="text-text-primary font-serif text-[18px] font-bold">Удалить аккаунт?</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="-mr-1 p-1 disabled:opacity-50"
            aria-label="Закрыть"
          >
            <X size={20} className="text-text-tertiary" />
          </button>
        </div>

        <div className="px-4 pb-4">
          <p className="text-text-secondary font-sans text-[14px] leading-relaxed">
            Это действие нельзя отменить. Удалится профиль, история анализов, косметичка и рутины.
            Анонимизированные агрегаты могут сохраниться.
          </p>

          {isEmailAuth ? (
            <label className="mt-4 block">
              <span className="text-text-primary font-sans text-[13px] font-medium">
                Подтвердите паролем
              </span>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                className="border-border-main disabled:bg-surface-secondary mt-1 h-11 w-full rounded-xl border bg-white px-3 text-[14px] focus:ring-2 focus:ring-[#C62828]/30 focus:outline-none"
                placeholder="••••••••"
              />
            </label>
          ) : (
            <label className="mt-4 block">
              <span className="text-text-primary font-sans text-[13px] font-medium">
                Подтвердите, введя свой e-mail
                {account?.email ? ` (${account.email})` : ''}
              </span>
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                value={emailConfirmation}
                onChange={(e) => setEmailConfirmation(e.target.value)}
                disabled={submitting}
                className="border-border-main disabled:bg-surface-secondary mt-1 h-11 w-full rounded-xl border bg-white px-3 text-[14px] focus:ring-2 focus:ring-[#C62828]/30 focus:outline-none"
                placeholder="you@example.com"
              />
            </label>
          )}

          {error ? (
            <div
              role="alert"
              className="mt-3 rounded-lg bg-[#FCE8E6] px-3 py-2 font-sans text-[13px] text-[#B71C1C]"
            >
              {error}
            </div>
          ) : null}

          <div className="mt-5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="border-border-main text-text-primary active:bg-surface-secondary h-11 rounded-xl border bg-white font-sans text-[14px] font-medium disabled:opacity-50"
            >
              Отмена
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!canSubmit || submitting}
              className="h-11 rounded-xl bg-[#C62828] font-sans text-[14px] font-semibold text-white active:bg-[#B71C1C] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Удаление…' : 'Удалить'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
