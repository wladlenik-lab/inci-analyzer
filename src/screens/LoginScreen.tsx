import React, { useState } from 'react';
import { Mail, Lock, ArrowRight, X } from 'lucide-react';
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
  const [forgotMode, setForgotMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);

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
      <div className="pt-safe px-5 pt-6">
        <div className="flex items-center justify-between">
          <h1 className="text-text-primary font-serif text-[28px] leading-tight font-bold">
            {t('auth.loginTitle')}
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
