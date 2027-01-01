import { useEffect, useState } from 'react';
import { ArrowRight, Check, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { CURRENT_PRIVACY_VERSION } from '../constants/legalVersion';
import { WelcomeArt } from '../components/art/WelcomeArt';
import { isTelegramMiniApp, telegramLogin, TG_SDK_EVENT } from '../services/telegram';
import { LegalModal } from './profile/modals/LegalModal';

type ConsentKey = 'docs' | 'data' | 'medical';
type LegalDoc = 'privacy' | 'terms';

const CONSENT_KEYS: readonly ConsentKey[] = ['docs', 'data', 'medical'];

const allConsents = (value: boolean): Record<ConsentKey, boolean> => ({
  docs: value,
  data: value,
  medical: value,
});

/** SDK Telegram догружается после первой отрисовки, поэтому ответ может смениться. */
function useTelegram(): boolean {
  const [inTelegram, setInTelegram] = useState(isTelegramMiniApp);
  useEffect(() => {
    const check = () => setInTelegram(isTelegramMiniApp());
    check();
    window.addEventListener(TG_SDK_EVENT, check);
    return () => window.removeEventListener(TG_SDK_EVENT, check);
  }, []);
  return inTelegram;
}

/**
 * Приветствие, согласия и регистрация одним экраном.
 *
 * Анкеты здесь нет намеренно: о коже приложение спрашивает там, где ответ сразу
 * меняет результат («Подходит мне?», подбор, профиль).
 */
export function OnboardingScreen() {
  const {
    completeOnboarding,
    acceptPrivacyPolicy,
    privacyAccepted,
    privacyVersion,
    isAuthenticated,
    language,
  } = useAppStore(
    useShallow((s) => ({
      completeOnboarding: s.completeOnboarding,
      acceptPrivacyPolicy: s.acceptPrivacyPolicy,
      privacyAccepted: s.privacyAccepted,
      privacyVersion: s.privacyVersion,
      isAuthenticated: s.isAuthenticated,
      language: s.profile.language,
    })),
  );
  const { t } = useTranslation(language);
  const navigate = useNavigate();
  const inTelegram = useTelegram();

  // Вернулись с формы регистрации: согласия уже даны, второй раз не спрашиваем.
  const [consents, setConsents] = useState(() =>
    allConsents(privacyAccepted && privacyVersion === CURRENT_PRIVACY_VERSION),
  );
  const [openDoc, setOpenDoc] = useState<LegalDoc | null>(null);
  const [loading, setLoading] = useState(false);
  const [telegramFailed, setTelegramFailed] = useState(false);

  const agreed = CONSENT_KEYS.every((key) => consents[key]);

  const goTo = (path: '/register' | '/login') => {
    acceptPrivacyPolicy(CURRENT_PRIVACY_VERSION);
    navigate(path);
  };

  const registerWithTelegram = async () => {
    acceptPrivacyPolicy(CURRENT_PRIVACY_VERSION);
    setLoading(true);
    setTelegramFailed(false);
    const result = await telegramLogin().catch(() => ({ ok: false }));
    // Удачный вход закрывает приветствие сам: onLogin видит принятые согласия.
    if (!result.ok) {
      setTelegramFailed(true);
      setLoading(false);
    }
  };

  const handlePrimary = () => {
    if (!agreed || loading) return;
    if (isAuthenticated) completeOnboarding();
    else if (inTelegram) void registerWithTelegram();
    else goTo('/register');
  };

  const primaryLabel = isAuthenticated
    ? t('onboarding.continue')
    : inTelegram
      ? t('onboarding.registerTelegram')
      : t('auth.registerButton');

  const docLink = (doc: LegalDoc, label: string) => (
    <button
      type="button"
      onClick={() => setOpenDoc(doc)}
      className="text-primary font-medium underline underline-offset-2"
    >
      {label}
    </button>
  );

  const consentText: Record<ConsentKey, React.ReactNode> = {
    docs: (
      <>
        {t('onboarding.consentDocsLead')} {docLink('terms', String(t('onboarding.consentTerms')))}{' '}
        {t('onboarding.consentAnd')} {docLink('privacy', String(t('onboarding.consentPrivacy')))}
      </>
    ),
    data: t('onboarding.consentData'),
    medical: t('onboarding.consentMedical'),
  };

  return (
    <div className="bg-background min-h-0 flex-1 overflow-y-auto" data-testid="welcome-screen">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col lg:max-w-5xl lg:flex-row lg:items-center lg:gap-10 lg:px-10">
        <div className="from-tile-peach to-background relative min-h-44 flex-1 basis-0 overflow-hidden bg-linear-to-b lg:h-[560px] lg:rounded-3xl">
          <WelcomeArt className="absolute inset-0 h-full w-full" />
        </div>

        <div className="bg-background pb-safe-5 relative -mt-6 shrink-0 rounded-t-3xl px-5 pt-6 lg:mt-0 lg:w-[420px] lg:px-0">
          <h1 className="heading-editorial text-text-primary text-[30px] leading-tight">
            INCI Analyzer
          </h1>
          <p className="text-text-secondary mt-1 font-sans text-[15px] leading-snug">
            {t('onboarding.tagline')}
          </p>

          <div className="mt-4 space-y-0.5">
            {CONSENT_KEYS.map((key) => (
              <label key={key} className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5">
                <input
                  type="checkbox"
                  checked={consents[key]}
                  onChange={(e) => setConsents((prev) => ({ ...prev, [key]: e.target.checked }))}
                  className="peer sr-only"
                />
                <span
                  aria-hidden
                  className="border-border-main bg-surface text-surface peer-checked:bg-primary peer-checked:border-primary peer-focus-visible:outline-primary flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-checked:[&>svg]:opacity-100"
                >
                  <Check size={15} strokeWidth={3} className="opacity-0 transition-opacity" />
                </span>
                <span className="text-text-secondary font-sans text-[13px] leading-snug">
                  {consentText[key]}
                </span>
              </label>
            ))}
          </div>

          <button
            type="button"
            data-testid="welcome-register"
            onClick={handlePrimary}
            disabled={!agreed || loading}
            aria-describedby={agreed ? undefined : 'welcome-hint'}
            className="bg-primary text-text-on-primary disabled:bg-surface-secondary disabled:text-text-tertiary mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl font-sans text-[16px] font-semibold transition-colors"
          >
            {loading ? <Loader2 size={20} className="animate-spin" aria-hidden /> : null}
            {loading ? t('auth.loading') : primaryLabel}
            {loading ? null : <ArrowRight size={19} aria-hidden />}
          </button>

          {telegramFailed ? (
            <p role="alert" className="text-status-danger mt-2 text-center font-sans text-[13px]">
              {t('onboarding.telegramFailed')}
            </p>
          ) : null}

          {agreed ? (
            <div className="mt-1 flex items-center justify-center gap-1">
              {isAuthenticated ? null : (
                <>
                  <button
                    type="button"
                    onClick={() => goTo('/login')}
                    className="text-primary min-h-11 px-3 font-sans text-[14px] font-medium"
                  >
                    {inTelegram ? t('onboarding.loginEmail') : t('onboarding.haveAccount')}
                  </button>
                  <button
                    type="button"
                    onClick={completeOnboarding}
                    className="text-text-secondary min-h-11 px-3 font-sans text-[14px]"
                  >
                    {t('onboarding.guestMode')}
                  </button>
                </>
              )}
            </div>
          ) : (
            <p
              id="welcome-hint"
              className="text-text-tertiary mt-1 flex min-h-11 items-center justify-center text-center font-sans text-[13px]"
            >
              {t('onboarding.hint')}
            </p>
          )}
        </div>
      </div>

      <LegalModal
        which={openDoc}
        onClose={() => setOpenDoc(null)}
        t={t as (key: string) => string}
        language={language === 'en' ? 'en' : 'ru'}
      />
    </div>
  );
}
