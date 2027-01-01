import React, { useState } from 'react';
import { ArrowRight, ChevronLeft, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { useNavigate, useLocation } from 'react-router';
import { useGoBack } from '../hooks/useGoBack';
import { supabase } from '../lib/supabase';
import {
  AUTH_ERROR_KEYS,
  classifyAuthError,
  authServerHint,
  type AuthErrorKind,
} from '../services/authErrors';

export function LoginScreen() {
  const { profile, addToast, onLogin } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const goBack = useGoBack();
  const location = useLocation();
  // FE-04: RequireAuth кладёт исходный маршрут в state.from — после входа
  // возвращаем человека туда, откуда его увели, а не всегда на главную.
  const fromState = (location.state as { from?: string } | null)?.from;
  const returnTo = fromState && fromState.startsWith('/') ? fromState : '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  /** Класс ошибки прошлого входа — держим, чтобы предложить следующий шаг. */
  const [errorKind, setErrorKind] = useState<AuthErrorKind | null>(null);
  const [serverHint, setServerHint] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const nextEmailErr = !trimmedEmail ? t('auth.emailRequired') : null;
    const nextPassErr = !password ? t('auth.passwordRequired') : null;
    if (nextEmailErr || nextPassErr) {
      setEmailError(nextEmailErr);
      setPasswordError(nextPassErr);
      return;
    }

    setIsLoading(true);
    setErrorKind(null);
    setServerHint(null);
    setEmailError(null);
    setPasswordError(null);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail.toLowerCase(),
        password,
      });

      if (error) throw error;
      if (!data.session) throw new Error('no_session');

      await onLogin(
        data.session.access_token,
        data.session.user as unknown as Record<string, unknown>,
      );

      addToast(t('auth.loginSuccess'), 'success');
      navigate(returnTo, { replace: true });
    } catch (err) {
      // Безликая «Ошибка входа» скрывала и неверный пароль, и неподтверждённую
      // почту, и лимит отправок, и отсутствие сети. Теперь — класс + действие
      // (inline role="alert", без дубля тостом).
      const kind = classifyAuthError(err);
      setErrorKind(kind);
      setServerHint(authServerHint(err));
    } finally {
      setIsLoading(false);
    }
  };

  /** Аккаунт есть, письмо не подтверждено — отправляем ссылку заново. */
  const handleResendConfirmation = async () => {
    try {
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

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setEmailError(t('auth.emailRequired'));
      return;
    }
    setEmailError(null);
    setErrorKind(null);
    setServerHint(null);
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.toLowerCase().trim(), {
        redirectTo: `${window.location.origin}/`,
      });
      if (error) throw error;
      setResetSent(true);
      setErrorKind(null);
      addToast(t('auth.resetSent'), 'success');
    } catch (err) {
      const kind = classifyAuthError(err);
      setErrorKind(kind);
      setServerHint(authServerHint(err));
    } finally {
      setIsLoading(false);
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
            {forgotMode ? t('auth.resetTitle') : t('auth.loginTitle')}
          </h1>
          <p className="text-text-secondary mt-1 font-sans text-[15px]">
            {forgotMode ? t('auth.resetSubtitle') : t('auth.loginSubtitle')}
          </p>
        </div>

        {!forgotMode ? (
          <form onSubmit={handleLogin} noValidate className="mt-6 space-y-4 px-5">
            <div>
              <label
                htmlFor="login-email"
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
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError(null);
                    if (errorKind) {
                      setErrorKind(null);
                      setServerHint(null);
                    }
                  }}
                  aria-invalid={!!emailError}
                  className={`bg-surface text-text-primary h-14 w-full rounded-2xl border pr-4 pl-12 font-sans text-[16px] focus:outline-none ${
                    emailError
                      ? 'border-status-danger focus:border-status-danger'
                      : 'border-border-main focus:border-primary'
                  }`}
                  placeholder={t('auth.emailPlaceholder')}
                  required
                  autoComplete="email"
                />
              </div>
              {emailError && (
                <p role="alert" className="text-status-danger mt-1.5 px-1 font-sans text-[12px]">
                  {emailError}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="text-text-secondary mb-2 block font-sans text-[13px]"
              >
                {t('auth.password')}
              </label>
              <div className="relative">
                <Lock
                  size={20}
                  className="text-text-tertiary absolute top-1/2 left-4 -translate-y-1/2"
                />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                    if (errorKind) {
                      setErrorKind(null);
                      setServerHint(null);
                    }
                  }}
                  aria-invalid={!!passwordError}
                  className={`bg-surface text-text-primary h-14 w-full rounded-2xl border pr-13 pl-12 font-sans text-[16px] focus:outline-none ${
                    passwordError
                      ? 'border-status-danger focus:border-status-danger'
                      : 'border-border-main focus:border-primary'
                  }`}
                  placeholder={t('auth.passwordPlaceholder')}
                  required
                  autoComplete="current-password"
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
              {passwordError && (
                <p role="alert" className="text-status-danger mt-1.5 px-1 font-sans text-[12px]">
                  {passwordError}
                </p>
              )}
              <div className="mt-2 text-right">
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(true);
                    setErrorKind(null);
                    setServerHint(null);
                    setEmailError(null);
                    setPasswordError(null);
                  }}
                  className="text-primary font-sans text-[13px] font-medium"
                >
                  {t('auth.forgotPassword')}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="bg-primary text-text-on-primary flex h-14 w-full items-center justify-center rounded-2xl shadow-sm transition-transform active:scale-95 disabled:opacity-50 disabled:active:scale-100"
            >
              <span className="font-sans text-[16px] font-semibold">
                {isLoading ? t('auth.loading') : t('auth.loginButton')}
              </span>
              {!isLoading && <ArrowRight size={20} className="ml-2" />}
            </button>

            {/* Текст ошибки живёт до следующей попытки, а не 3 секунды тоста. */}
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
                {errorKind === 'emailNotConfirmed' && (
                  <button
                    type="button"
                    onClick={handleResendConfirmation}
                    className="text-primary mt-2 font-sans text-[13px] font-semibold underline"
                  >
                    {t('auth.confirmResend')}
                  </button>
                )}
                {errorKind === 'invalidCredentials' && (
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(true);
                      setErrorKind(null);
                      setServerHint(null);
                    }}
                    className="text-primary mt-2 font-sans text-[13px] font-semibold underline"
                  >
                    {t('auth.forgotPassword')}
                  </button>
                )}
              </div>
            )}
          </form>
        ) : (
          <form onSubmit={handleForgotPassword} noValidate className="mt-6 space-y-4 px-5">
            <div>
              <label
                htmlFor="reset-email"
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
                  id="reset-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError(null);
                    if (errorKind) {
                      setErrorKind(null);
                      setServerHint(null);
                    }
                  }}
                  aria-invalid={!!emailError}
                  className={`bg-surface text-text-primary h-14 w-full rounded-2xl border pr-4 pl-12 font-sans text-[16px] focus:outline-none ${
                    emailError
                      ? 'border-status-danger focus:border-status-danger'
                      : 'border-border-main focus:border-primary'
                  }`}
                  placeholder={t('auth.emailPlaceholder')}
                  required
                  autoComplete="email"
                />
              </div>
              {emailError && (
                <p role="alert" className="text-status-danger mt-1.5 px-1 font-sans text-[12px]">
                  {emailError}
                </p>
              )}
            </div>

            {resetSent ? (
              <div className="bg-status-good-light border-status-good rounded-2xl border p-4 text-center">
                <p className="text-text-primary font-sans text-[14px]">{t('auth.resetSent')}</p>
              </div>
            ) : (
              <button
                type="submit"
                disabled={isLoading}
                className="bg-primary text-text-on-primary flex h-14 w-full items-center justify-center rounded-2xl shadow-sm transition-transform active:scale-95 disabled:opacity-50 disabled:active:scale-100"
              >
                <span className="font-sans text-[16px] font-semibold">
                  {isLoading ? t('auth.sending') : t('auth.sendResetLink')}
                </span>
              </button>
            )}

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
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setForgotMode(false);
                setResetSent(false);
                setErrorKind(null);
                setServerHint(null);
                setEmailError(null);
              }}
              className="text-primary h-12 w-full font-sans text-[14px] font-medium"
            >
              {t('auth.backToLogin')}
            </button>
          </form>
        )}

        <div className="mt-6 px-5 pb-10 text-center">
          <p className="text-text-secondary font-sans text-[14px]">
            {t('auth.noAccount')}{' '}
            <button
              type="button"
              onClick={() => navigate('/register', { replace: true })}
              className="text-primary min-h-11 px-1 font-semibold"
            >
              {t('auth.registerButton')}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
