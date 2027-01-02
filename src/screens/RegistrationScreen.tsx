import React, { useState, useMemo } from 'react';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Circle,
  Eye,
  EyeOff,
  Inbox,
  Lock,
  Mail,
} from 'lucide-react';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { useNavigate } from 'react-router';
import { useGoBack } from '../hooks/useGoBack';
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
  const goBack = useGoBack();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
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
        <div className="pt-safe-3 px-5">
          <button
            type="button"
            onClick={goBack}
            className="text-text-primary -ml-3 flex h-11 w-11 items-center justify-center rounded-xl"
            aria-label={t('common.back')}
          >
            <ChevronLeft size={24} aria-hidden />
          </button>
          <h1 className="heading-editorial text-text-primary mt-2 text-[28px] leading-tight">
            {confirmSent ? t('auth.confirmSentTitle') : t('auth.registerTitle')}
          </h1>
          {confirmSent ? null : (
            <p className="text-text-secondary mt-1 font-sans text-[15px]">
              {t('auth.registerSubtitle')}
            </p>
          )}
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
          <form onSubmit={handleRegister} className="mt-6 space-y-4 px-5">
            {/* Email */}
            <div>
              <label
                htmlFor="register-email"
                className="text-text-secondary mb-2 block font-sans text-[13px]"
              >
                {t('auth.email')}
              </label>
              <div className="relative">
                <Mail
                  size={20}
                  className="text-text-tertiary absolute top-1/2 left-4 -translate-y-1/2"
                />
                <input
                  id="register-email"
                  type="email"
                  inputMode="email"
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

            {/* Пароль вводят один раз: опечатку видно по «глазку», а второе поле
                только удлиняло форму. */}
            <div>
              <label
                htmlFor="register-password"
                className="text-text-secondary mb-2 block font-sans text-[13px]"
              >
                {t('auth.password')}
              </label>
              <div className="relative">
                <Lock
                  size={20}
                  className="text-text-tertiary absolute top-1/2 left-4 -translate-y-1/2"
                  aria-hidden
                />
                <input
                  id="register-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-describedby="register-password-rules"
                  className="bg-surface border-border-main text-text-primary focus:border-primary h-14 w-full rounded-2xl border pr-13 pl-12 font-sans text-[16px] focus:outline-none"
                  placeholder={t('auth.passwordPlaceholder')}
                  required
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((shown) => !shown)}
                  aria-label={t(showPassword ? 'auth.hidePassword' : 'auth.showPassword')}
                  className="text-text-tertiary absolute top-1/2 right-1.5 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl"
                >
                  {showPassword ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
                </button>
              </div>

              <ul
                id="register-password-rules"
                className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 px-1"
              >
                {passwordRules.map((rule) => (
                  <li
                    key={rule.id}
                    className={`flex items-center gap-1.5 font-sans text-[12px] ${
                      rule.passed ? 'text-status-good' : 'text-text-tertiary'
                    }`}
                  >
                    {rule.passed ? (
                      <Check size={13} strokeWidth={3} className="shrink-0" aria-hidden />
                    ) : (
                      <Circle size={7} className="mx-[3px] shrink-0" aria-hidden />
                    )}
                    {rule.label}
                  </li>
                ))}
              </ul>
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
              disabled={isLoading || !allRulesPassed || !email.trim()}
              className="bg-primary text-text-on-primary disabled:bg-surface-secondary disabled:text-text-tertiary flex h-14 w-full items-center justify-center rounded-2xl transition-colors"
            >
              <span className="font-sans text-[16px] font-semibold">
                {isLoading ? t('auth.loading') : t('auth.registerButton')}
              </span>
              {!isLoading && <ArrowRight size={19} className="ml-2" aria-hidden />}
            </button>
          </form>
        )}

        {/* FIX #13: Google OAuth removed — requires real OAuth client credentials.
          Re-enable when GOOGLE_CLIENT_ID and GOOGLE_REDIRECT_URI are configured. */}

        <div className="pb-safe-6 mt-4 px-5 text-center">
          <p className="text-text-secondary font-sans text-[14px]">
            {t('auth.hasAccount')}{' '}
            <button
              type="button"
              onClick={() => navigate('/login', { replace: true })}
              className="text-primary min-h-11 px-1 font-semibold"
            >
              {t('auth.loginButton')}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
