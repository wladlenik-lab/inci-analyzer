import React, { useState } from 'react';
import { Mail, Lock, ArrowRight } from 'lucide-react';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { useNavigate } from 'react-router';
import { supabase } from '../lib/supabase';

export function LoginScreen() {
  const { profile, addToast, onLogin } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [oauthLoadingProvider, setOauthLoadingProvider] = useState<'google' | 'apple' | null>(null);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const handleOAuthLogin = async (provider: 'google' | 'apple') => {
    setOauthLoadingProvider(provider);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/`,
        },
      });

      if (error) throw error;
    } catch (err: any) {
      addToast(t('auth.loginError'), 'error');
      setOauthLoadingProvider(null);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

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
    } catch (error: any) {
      addToast(t('auth.loginError'), 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      addToast(t('auth.emailRequired'), 'warning');
      return;
    }
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.toLowerCase().trim(), {
        redirectTo: `${window.location.origin}/`,
      });
      if (error) throw error;
      setResetSent(true);
      addToast(t('auth.resetSent'), 'success');
    } catch (err: any) {
      addToast(t('auth.resetError'), 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-background min-h-0 flex-1 overflow-y-auto">
      <div className="pt-safe px-5 pt-8">
        <h1 className="text-text-primary font-serif text-[28px] leading-tight font-bold">
          {t('auth.loginTitle')}
        </h1>
        <p className="text-text-secondary mt-2 font-sans text-[15px]">{t('auth.loginSubtitle')}</p>
      </div>

      {!forgotMode ? (
        <form onSubmit={handleLogin} className="mt-8 space-y-4 px-5">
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
                onChange={(e) => setEmail(e.target.value)}
                className="bg-surface border-border-main text-text-primary focus:border-primary h-14 w-full rounded-2xl border pr-4 pl-12 font-sans text-[16px] focus:outline-none"
                placeholder={t('auth.emailPlaceholder')}
                required
                autoComplete="email"
              />
            </div>
          </div>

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
                className="bg-surface border-border-main text-text-primary focus:border-primary h-14 w-full rounded-2xl border pr-4 pl-12 font-sans text-[16px] focus:outline-none"
                placeholder={t('auth.passwordPlaceholder')}
                required
                autoComplete="current-password"
              />
            </div>
            <div className="mt-2 text-right">
              <button
                type="button"
                onClick={() => setForgotMode(true)}
                className="text-primary font-sans text-[13px] font-medium"
              >
                {t('auth.forgotPassword')}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="bg-primary flex h-14 w-full items-center justify-center rounded-2xl shadow-[0_2px_8px_rgba(74,144,226,0.3)] transition-transform active:scale-95 disabled:opacity-50 disabled:active:scale-100"
          >
            <span className="font-sans text-[16px] font-semibold text-white">
              {isLoading ? t('auth.loading') : t('auth.loginButton')}
            </span>
            {!isLoading && <ArrowRight size={20} className="ml-2 text-white" />}
          </button>
        </form>
      ) : (
        <form onSubmit={handleForgotPassword} className="mt-8 space-y-4 px-5">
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
                onChange={(e) => setEmail(e.target.value)}
                className="bg-surface border-border-main text-text-primary focus:border-primary h-14 w-full rounded-2xl border pr-4 pl-12 font-sans text-[16px] focus:outline-none"
                placeholder={t('auth.emailPlaceholder')}
                required
                autoComplete="email"
              />
            </div>
          </div>

          {resetSent ? (
            <div className="bg-status-good-light border-status-good rounded-2xl border p-4 text-center">
              <p className="text-text-primary font-sans text-[14px]">{t('auth.resetSent')}</p>
            </div>
          ) : (
            <button
              type="submit"
              disabled={isLoading}
              className="bg-primary flex h-14 w-full items-center justify-center rounded-2xl shadow-[0_2px_8px_rgba(74,144,226,0.3)] transition-transform active:scale-95 disabled:opacity-50 disabled:active:scale-100"
            >
              <span className="font-sans text-[16px] font-semibold text-white">
                {isLoading ? t('auth.sending') : t('auth.sendResetLink')}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setForgotMode(false);
              setResetSent(false);
            }}
            className="text-primary h-12 w-full font-sans text-[14px] font-medium"
          >
            {t('auth.backToLogin')}
          </button>
        </form>
      )}

      {/* OAuth: enable providers in Supabase Auth → Providers */}
      <div className="mt-6 space-y-3 px-5">
        <div className="flex items-center gap-3">
          <div className="bg-border-main h-px flex-1" />
          <span className="text-text-tertiary font-sans text-[12px]">{t('auth.or')}</span>
          <div className="bg-border-main h-px flex-1" />
        </div>
        <button
          type="button"
          onClick={() => {
            void handleOAuthLogin('google');
          }}
          disabled={oauthLoadingProvider !== null}
          className="bg-surface border-border-main text-text-primary flex h-12 w-full items-center justify-center gap-2 rounded-2xl border font-sans text-[14px] font-medium transition-transform active:scale-95 disabled:opacity-60 disabled:active:scale-100"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <path
              fill="#4285F4"
              d="M17.64 9.2c0-.63-.06-1.25-.16-1.84H9v3.49h4.84a4.14 4.14 0 0 1-1.8 2.71v2.26h2.92A8.78 8.78 0 0 0 17.64 9.2Z"
            />
            <path
              fill="#34A853"
              d="M9 18a8.6 8.6 0 0 0 5.96-2.18l-2.92-2.26A5.43 5.43 0 0 1 3.46 10.1l-2.8 2.17A9 9 0 0 0 9 18Z"
            />
            <path
              fill="#FBBC05"
              d="M3.46 10.1a5.36 5.36 0 0 1 0-3.44L.66 4.49a9.06 9.06 0 0 0 0 8.98l2.8-2.37Z"
            />
            <path
              fill="#EA4335"
              d="M9 3.58a4.85 4.85 0 0 1 3.44 1.35l2.58-2.58A8.64 8.64 0 0 0 9 0a9 9 0 0 0-8.34 5.49l2.8 2.17A5.36 5.36 0 0 1 9 3.58Z"
            />
          </svg>
          {oauthLoadingProvider === 'google'
            ? t('auth.loginWithGoogleWait')
            : t('auth.loginWithGoogle')}
        </button>
        <button
          type="button"
          onClick={() => {
            void handleOAuthLogin('apple');
          }}
          disabled={oauthLoadingProvider !== null}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-black font-sans text-[14px] font-medium text-white transition-transform active:scale-95 disabled:opacity-60 disabled:active:scale-100"
        >
          <svg width="18" height="18" viewBox="0 0 170 170" fill="currentColor">
            <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.197-2.12-9.973-3.17-14.34-3.17-4.58 0-9.492 1.05-14.746 3.17-5.262 2.13-9.501 3.24-12.742 3.35-4.929.21-9.842-1.96-14.746-6.52-3.13-2.73-7.045-7.41-11.735-14.04-5.032-7.08-9.169-15.29-12.41-24.629-3.471-10.13-5.211-19.9-5.211-29.378 0-10.715 2.924-19.938 8.764-27.663 5.736-7.605 13.367-11.55 22.89-12.228 3.851-.32 8.646.84 14.39 3.42 5.74 2.58 9.485 3.88 11.23 3.88 1.546 0 5.213-1.44 11.02-4.32 7.68-3.61 14.41-5.11 20.19-4.52 16.71 1.35 27.91 7.96 33.58 19.85-14.94 9.05-22.41 21.71-22.41 37.97 0 11.34 4.19 20.75 12.56 28.21 3.73 3.55 7.96 6.27 12.68 8.17-1.01 2.93-2.08 5.73-3.21 8.4zM119.11 7.24c0 8.1-2.96 15.7-8.86 22.82-7.12 8.45-15.7 13.33-25.03 12.66-.18-1.4-.28-2.86-.28-4.38 0-7.74 3.36-16.03 9.33-22.89 2.98-3.42 6.76-6.26 11.34-8.53 4.57-2.24 8.89-3.49 12.96-3.74.13 1.4.2 2.77.2 4.12-.54.46-.54.46-.66.94z" />
          </svg>
          {oauthLoadingProvider === 'apple'
            ? t('auth.loginWithAppleWait')
            : t('auth.loginWithApple')}
        </button>
      </div>

      <div className="mt-6 px-5 pb-10 text-center">
        <p className="text-text-secondary font-sans text-[14px]">
          {t('auth.noAccount')}{' '}
          <button onClick={() => navigate('/register')} className="text-primary font-semibold">
            {t('auth.registerButton')}
          </button>
        </p>
      </div>
    </div>
  );
}
