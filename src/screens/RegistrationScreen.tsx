import React, { useState, useMemo } from 'react';
import { Mail, Lock, ArrowRight, Check, X } from 'lucide-react';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { useNavigate } from 'react-router';
import { supabase } from '../lib/supabase';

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

  // FIX #30: Real-time password rule validation
  const passwordRules = useMemo(
    () => buildPasswordRules(t).map((rule) => ({ ...rule, passed: rule.test(password) })),
    [password, t],
  );
  const allRulesPassed = passwordRules.every((r) => r.passed);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();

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
      if (!data.session) throw new Error('no_session');

      await onLogin(
        data.session.access_token,
        data.session.user as unknown as Record<string, unknown>,
      );

      addToast(t('auth.registerSuccess'), 'success');
      navigate('/');
    } catch (error: any) {
      addToast(t('auth.registerError'), 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-background min-h-0 flex-1 overflow-y-auto">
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
          {t('auth.registerSubtitle')}
        </p>
      </div>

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
              onChange={(e) => setEmail(e.target.value)}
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
  );
}
