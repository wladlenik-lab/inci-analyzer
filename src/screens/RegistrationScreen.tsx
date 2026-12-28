import React, { useState, useMemo } from 'react';
import { Mail, Lock, ArrowRight, Check, X, Inbox } from 'lucide-react';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { useNavigate } from 'react-router';
import { supabase } from '../lib/supabase';
import {
  AUTH_ERROR_KEYS,
  classifyAuthError,
  authServerHint,
  type AuthErrorKind,
} from '../services/authErrors';

// Password requirements — must match Supabase Auth validation
function buildPasswordRules(t: (key: string) => string) {
  return [
    { id: 'length', label: t('auth.passwordRuleLength'), test: (p: string) => p.length >= 8 },
    { id: 'upper', label: t('auth.passwordRuleUpper'), test: (p: string) => /[A-Z]/.test(p) },
    { id: 'lower', label: t('auth.passwordRuleLower'), test: (p: string) => /[a-z]/.test(p) },
    { id: 'digit', label: t('auth.passwordRuleDigit'), test: (p: string) => /\d/.test(p) },
    {
      id: 'special',
      label: t('auth.passwordRuleSpecial'),
      test: (p: string) => /[!@#$%^&*(),.?":{}|<>]/.test(p),
    },
  ];
}

export function RegistrationScreen() {
  const { profile, addToast, onLogin } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  /**
   * Ошибка — ВНИЗУ формы, а не только тостом: тост живёт ~3 секунды и уходит,
   * пока человек читает поле пароля, поэтому в проклике 15.10.2026 экран
   * «ничего не отвечает» на 429 и на занятую почту. `errorKind` держим классом,
   * чтобы иметь возможность показать связанный с ним следующий шаг (войти /
   * подтвердить почту), а не просто текст.
   */
  const [errorKind, setErrorKind] = useState<AuthErrorKind | null>(null);
  const [serverHint, setServerHint] = useState<string | null>(null);
  /** Аккаунт создан, но Supabase требует подтверждения письма. */
  const [confirmSent, setConfirmSent] = useState(false);
  const [confirmWait, setConfirmWait] = useState(false);

  // FIX #30: Real-time password rule validation
  const passwordRules = useMemo(
    () => buildPasswordRules(t).map((rule) => ({ ...rule, passed: rule.test(password) })),
    [password, t],
  );
  const allRulesPassed = passwordRules.every((r) => r.passed);

  const failWith = (err: unknown) => {
    const kind = classifyAuthError(err);
    setErrorKind(kind);
    setServerHint(authServerHint(err));
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorKind(null);
    setServerHint(null);

    if (password !== confirmPassword) {
      addToast(t('auth.passwordMismatch'), 'error');
      return;
    }

    if (!allRulesPassed) {
      addToast(t('auth.passwordInvalid'), 'error');
      return;
    }

    setIsLoading(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.toLowerCase().trim(),
        password,
      });

      if (error) throw error;

      /**
       * `session === null` — НЕ ошибка. Так ведёт себя проект с включённым
       * подтверждением email: аккаунт создан, письмо отправлено, но войти
       * нельзя, пока человек не кликнет ссылку. Прежний код бросал
       * 'no_session' и показывал «Ошибка регистрации» на УСПЕШНУЮ регистрацию —
       * то есть главный путь в продукт выглядел сломанным.
       */
      if (!data.session) {
        setConfirmSent(true);
        return;
      }

      await onLogin(
        data.session.access_token,
        data.session.user as unknown as Record<string, unknown>,
      );

      addToast(t('auth.registerSuccess'), 'success');
      navigate('/');
    } catch (err) {
      failWith(err);
    } finally {
      setIsLoading(false);
    }
  };

  /** «Я подтвердил — войти»: вторая попытка входа тем же паролем. */
  const handleConfirmedLogin = async () => {
    setIsLoading(true);
    setErrorKind(null);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.toLowerCase().trim(),
        password,
      });
      if (error) throw error;
      if (!data.session) throw new Error('no_session');
      await onLogin(
        data.session.access_token,
        data.session.user as unknown as Record<string, unknown>,
      );
      addToast(t('auth.loginSuccess'), 'success');
      navigate('/');
    } catch (err) {
      // Письмо ещё не долетело/не кликнута ссылка — не ругаемся, объясняем ожидание.
      const kind = classifyAuthError(err);
      if (kind === 'emailNotConfirmed' || kind === 'invalidCredentials') {
        setConfirmWait(true);
      } else {
        failWith(err);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    try {
      // FE-04: resend возвращает { error }, а не бросает — без проверки
      // rate-limit/сетевая ошибка показывалась как зелёный «успех».
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.toLowerCase().trim(),
        options: { emailRedirectTo: `${window.location.origin}/` },
      });
      if (error) throw error;
      addToast(t('auth.confirmSentHint', { email: email.toLowerCase().trim() }), 'success');
    } catch (err) {
      addToast(t(AUTH_ERROR_KEYS[classifyAuthError(err)]), 'error');
    }
  };

  return (
    <div className="bg-background min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-md">
        <div className="pt-safe px-5 pt-6">
          <div className="flex items-center justify-between">
            <h1 className="text-text-primary font-serif text-[28px] leading-tight font-bold">
              {t('auth.registerTitle')}
            </h1>
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="text-text-secondary flex h-10 w-10 items-center justify-center rounded-full transition-colors active:bg-black/5"
              aria-label="Close"
            >
              <X size={24} />
            </button>
          </div>
          <p className="text-text-secondary mt-2 font-sans text-[15px]">
            {confirmSent ? t('auth.confirmSentTitle') : t('auth.registerSubtitle')}
          </p>
        </div>

        {confirmSent ? (
          /*
           * Аккаунт создан, ждём подтверждения письма. Это НЕ ошибка и НЕ тупик:
           * объясняем шаг, даём кнопку «я подтвердил — войти» и возможность
           * отправить письмо ещё раз (лимит отправки при этом остаётся честным
           * текстом ошибки, а не молчанием).
           */
          <div className="mt-8 px-5">
            <div className="bg-surface border-border-light rounded-2xl border p-5 text-center">
              <Inbox size={30} className="text-primary mx-auto mb-3" />
              <p className="text-text-secondary font-sans text-[14px] leading-relaxed">
                {t('auth.confirmSentHint', { email: email.toLowerCase().trim() })}
              </p>
              {confirmWait && (
                <p role="status" className="text-status-warning mt-3 font-sans text-[12px]">
                  {t('auth.confirmSentWait')}
                </p>
              )}
              <button
                type="button"
                onClick={handleConfirmedLogin}
                disabled={isLoading}
                className="bg-primary text-text-on-primary mt-4 flex h-13 w-full items-center justify-center rounded-2xl font-sans text-[15px] font-semibold disabled:opacity-50"
              >
                {isLoading ? t('auth.loading') : t('auth.confirmSentButton')}
              </button>
              <button
                type="button"
                onClick={handleResend}
                className="text-primary mt-3 font-sans text-[13px] font-medium"
              >
                {t('auth.confirmResend')}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleRegister} className="mt-8 space-y-4 px-5">
            {/* Email */}
            <div>
              <label className="text-text-secondary mb-2 block font-sans text-[13px]">
                {t('auth.email')}
              </label>
              <div className="relative">
                <Mail
                  size={20}
                  className="text-text-tertiary absolute top-1/2 left-4 -translate-y-1/2"
                />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    // Ошибка про адрес теряет смысл, как только адрес правят:
                    // иначе старый вердикт висел над уже исправленным полем.
                    if (errorKind) {
                      setErrorKind(null);
                      setServerHint(null);
                    }
                  }}
                  className="bg-surface border-border-main text-text-primary focus:border-primary h-14 w-full rounded-2xl border pr-4 pl-12 font-sans text-[16px] focus:outline-none"
                  placeholder={t('auth.emailPlaceholder')}
                  required
                  autoComplete="email"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="text-text-secondary mb-2 block font-sans text-[13px]">
                {t('auth.password')}
              </label>
              <div className="relative">
                <Lock
                  size={20}
                  className="text-text-tertiary absolute top-1/2 left-4 -translate-y-1/2"
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onFocus={() => setPasswordTouched(true)}
                  className="bg-surface border-border-main text-text-primary focus:border-primary h-14 w-full rounded-2xl border pr-4 pl-12 font-sans text-[16px] focus:outline-none"
                  placeholder={t('auth.passwordPlaceholder')}
                  required
                  autoComplete="new-password"
                />
              </div>

              {/* FIX #30: Password requirements checklist — visible once user starts typing */}
              {passwordTouched && (
                <ul className="mt-3 space-y-1.5 px-1">
                  {passwordRules.map((rule) => (
                    <li key={rule.id} className="flex items-center gap-2">
                      {rule.passed ? (
                        <Check size={13} className="shrink-0 text-green-500" />
                      ) : (
                        <X size={13} className="shrink-0 text-[#CCCCCC]" />
                      )}
                      <span
                        className={`font-sans text-[12px] ${
                          rule.passed ? 'text-green-600' : 'text-text-tertiary'
                        }`}
                      >
                        {rule.label}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Confirm Password */}
            <div>
              <label className="text-text-secondary mb-2 block font-sans text-[13px]">
                {t('auth.confirmPassword')}
              </label>
              <div className="relative">
                <Lock
                  size={20}
                  className="text-text-tertiary absolute top-1/2 left-4 -translate-y-1/2"
                />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={`bg-surface text-text-primary h-14 w-full rounded-2xl border pr-4 pl-12 font-sans text-[16px] focus:outline-none ${
                    confirmPassword && confirmPassword !== password
                      ? 'border-red-400 focus:border-red-400'
                      : 'border-border-main focus:border-primary'
                  }`}
                  placeholder={t('auth.confirmPasswordPlaceholder')}
                  required
                  autoComplete="new-password"
                />
              </div>
              {/* Mismatch hint */}
              {confirmPassword && confirmPassword !== password && (
                <p className="mt-1.5 px-1 font-sans text-[12px] text-red-500">
                  {t('auth.passwordMismatch')}
                </p>
              )}
            </div>

            {/*
          Ошибка остаётся под формой, пока человек не попробует снова: тост
          живёт несколько секунд и теряется, а без текста ошибки экран выглядит
          как «кнопка не работает».
        */}
            {errorKind && (
              <div
                role="alert"
                className="border-status-danger/30 bg-status-danger-light text-status-danger rounded-2xl border p-3"
              >
                <p className="font-sans text-[13px] leading-relaxed">
                  {t(AUTH_ERROR_KEYS[errorKind])}
                </p>
                {serverHint && errorKind === 'unknown' && (
                  <p className="text-text-tertiary mt-1 font-sans text-[11px]">{serverHint}</p>
                )}
                {errorKind === 'emailTaken' && (
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="text-primary mt-2 font-sans text-[13px] font-semibold underline"
                  >
                    {t('auth.loginButton')}
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading || !allRulesPassed || password !== confirmPassword}
              className="bg-primary flex h-14 w-full items-center justify-center rounded-2xl shadow-[0_2px_8px_rgba(74,144,226,0.3)] transition-transform active:scale-95 disabled:opacity-50 disabled:active:scale-100"
            >
              <span className="font-sans text-[16px] font-semibold text-white">
                {isLoading ? t('auth.loading') : t('auth.registerButton')}
              </span>
              {!isLoading && <ArrowRight size={20} className="ml-2 text-white" />}
            </button>
          </form>
        )}

        {/* FIX #13: Google OAuth removed — requires real OAuth client credentials.
          Re-enable when GOOGLE_CLIENT_ID and GOOGLE_REDIRECT_URI are configured. */}

        <div className="mt-8 px-5 text-center">
          <p className="text-text-secondary font-sans text-[14px]">
            {t('auth.hasAccount')}{' '}
            <button onClick={() => navigate('/login')} className="text-primary font-semibold">
              {t('auth.loginButton')}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
