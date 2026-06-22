import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { User, Info, ChevronLeft } from 'lucide-react';
import { useAppStore } from '../store';
import { GuestPrompt } from '../components/auth/GuestPrompt';
import { hashPin, normalizePin } from '../components/auth/pin';
import { useTranslation } from '../i18n';
import { deleteMyAccount, exportMyData } from '../services';
import {
  AccountSection,
  SkinProfileSection,
  HairProfileSection,
  AnalysisSettingsSection,
  NotificationsSection,
  AppearanceSection,
  AppSection,
  AboutSection,
  PrivacySection,
  SubscriptionSection,
  VersionFooter,
  LegalModal,
  FeedbackModal,
  RatingModal,
  ProblemsModal,
  ClearCacheModal,
  DeleteAccountModal,
} from './profile';
import { SubscriptionPlans } from '../components/subscription/SubscriptionPlans';

/**
 * Profile screen — orchestrator.
 *
 * Sections live in ``src/screens/profile/sections`` and modals in
 * ``src/screens/profile/modals``.  This file owns modal open/close
 * state, the GDPR self-service handlers (export / delete) and the
 * theme application effect; the visual children are pure.
 *
 * PR-J added: ``AccountSection`` (e-mail / auth provider / GDPR
 * actions), ``NotificationsSection`` (master toggle), ``AppearanceSection``
 * (light / dark / system theme picker), ``PrivacySection`` (export +
 * clear cache + delete) and the ``DeleteAccountModal`` flow.
 */
export function ProfileScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, account, updateProfile, addToast, onLogout, setScreen } = useAppStore();
  const { t } = useTranslation(profile.language);

  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);
  const [problemsModalOpen, setProblemsModalOpen] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [clearCacheOpen, setClearCacheOpen] = useState(false);
  const [plansOpen, setPlansOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinValue, setPinValue] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');

  // Open plans automatically if navigated with state { openPlans: true }
  useEffect(() => {
    const state = location.state as { openPlans?: boolean } | null;
    if (state?.openPlans) {
      setPlansOpen(true);
      // Clear the state so a re-visit doesn't re-open
      window.history.replaceState({}, '');
    }
  }, [location.state]);

  // Apply the chosen theme to the document root so the rest of the
  // app (and any tailwind ``dark:`` variants) react to changes
  // immediately.  ``system`` falls back to the OS preference and stays
  // in sync via the ``matchMedia`` listener below.
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const wantsDark =
        profile.theme === 'dark' ||
        (profile.theme === 'system' &&
          window.matchMedia('(prefers-color-scheme: dark)').matches);
      root.classList.toggle('dark', wantsDark);
    };
    apply();

    if (profile.theme === 'system' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const listener = () => apply();
      mq.addEventListener?.('change', listener);
      return () => mq.removeEventListener?.('change', listener);
    }
    return undefined;
  }, [profile.theme]);

  const handleExportData = async () => {
    try {
      await exportMyData();
      addToast(t('profile.exportStarted'), 'success');
    } catch (e) {
      addToast(
        t('profile.exportError'),
        'error',
      );
    }
  };

  const handleDeleteAccountConfirm = async (payload: {
    password?: string;
    emailConfirmation?: string;
  }) => {
    await deleteMyAccount(payload);
    setDeleteAccountOpen(false);
    addToast(t('profile.accountDeleted'), 'success');
    onLogout();
    setScreen('onboarding');
  };

  const handleClearCacheConfirm = () => {
    // Wipe persisted Zustand slice — keeps user's auth cookies alone.
    try {
      localStorage.removeItem('inci-analyzer-storage');
    } catch {
      /* private mode, etc. */
    }
    setClearCacheOpen(false);
    addToast(t('profile.cacheCleared'), 'success');
  };

  const handleOpenPinModal = () => {
    setPinValue('');
    setPinConfirm('');
    setPinError('');
    setPinModalOpen(true);
  };

  const handleSavePin = async () => {
    const nextPin = normalizePin(pinValue);
    const confirmPin = normalizePin(pinConfirm);

    if (nextPin.length !== 4) {
      setPinError(t('profile.pinErrorLength'));
      return;
    }
    if (nextPin !== confirmPin) {
      setPinError(t('profile.pinErrorMatch'));
      return;
    }

    const pinHash = await hashPin(nextPin);
    updateProfile({ appLockEnabled: true, appLockPinHash: pinHash });
    addToast(t('profile.pinSaved'), 'success');
    setPinModalOpen(false);
  };

  const handleDisablePin = () => {
    updateProfile({ appLockEnabled: false, appLockPinHash: '' });
    addToast(t('profile.pinDisabled'), 'success');
    setPinModalOpen(false);
  };

  return (
    <div className="flex-1 flex flex-col bg-background relative overflow-y-auto pb-24 min-h-0">
      <div className="bg-surface pt-safe px-4 pb-5 border-b border-border-light shrink-0 relative">
        <div className="pt-4">
          <h1 className="font-serif font-bold text-[28px] text-text-primary mb-1">{t('profile.title')}</h1>
          <p className="font-sans text-[14px] text-text-tertiary">{t('profile.subtitle')}</p>
        </div>
        <div className="absolute right-4 bottom-5 w-[52px] h-[52px] rounded-full bg-primary-light border-2 border-primary flex items-center justify-center">
          <User size={26} className="text-primary" />
        </div>
      </div>

      {/* Profile value tooltip */}
      <div className="mx-4 mt-3 p-3 rounded-xl bg-primary/5 border border-primary/10 flex items-start gap-2">
        <Info size={16} className="text-primary shrink-0 mt-0.5" />
        <p className="text-[12px] text-text-secondary leading-relaxed">
          <span className="font-semibold text-text-primary">{t('profile.profileValueTitle')}</span>{' '}
          {t('profile.profileValueDesc')}
        </p>
      </div>

      <GuestPrompt context="profile" dismissible={false} />

      <AccountSection
        account={account}
        t={t}
        onLogin={() => navigate('/login')}
        onExportData={handleExportData}
        onDeleteAccount={() => setDeleteAccountOpen(true)}
      />

      <SkinProfileSection
        profile={profile}
        updateProfile={updateProfile}
        t={t}
        onAddProblems={() => setProblemsModalOpen(true)}
      />

      <SubscriptionSection profile={profile} t={t} onOpenPlans={() => setPlansOpen(true)} />

      <HairProfileSection
        profile={profile}
        updateProfile={updateProfile}
        t={t}
      />

      <AnalysisSettingsSection profile={profile} updateProfile={updateProfile} t={t} />

      <NotificationsSection profile={profile} updateProfile={updateProfile} t={t} />

      <AppearanceSection profile={profile} updateProfile={updateProfile} t={t} />

      <AppSection profile={profile} updateProfile={updateProfile} t={t} />

      <AboutSection
        profile={profile}
        t={t}
        onOpenLegal={(which) => setLegalModal(which)}
        onOpenFeedback={() => setFeedbackModalOpen(true)}
        onOpenRating={() => setRatingModalOpen(true)}
      />

      <PrivacySection
        profile={profile}
        t={t}
        onExportData={handleExportData}
        onClearCache={() => setClearCacheOpen(true)}
        onDeleteAccount={() => setDeleteAccountOpen(true)}
        onManagePin={handleOpenPinModal}
      />

      <VersionFooter t={t} />

      {plansOpen && (
        <div className="fixed inset-0 z-50 flex justify-center bg-black/30">
        <div className="w-full sm:max-w-md bg-background flex flex-col h-full shadow-2xl">
          <div className="pt-safe shrink-0 px-3 py-2.5 flex items-center border-b border-border-main bg-surface">
            <button
              onClick={() => setPlansOpen(false)}
              className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-text-secondary font-sans text-[14px] active:opacity-60"
            >
              <ChevronLeft size={18} />
              {t('profile.back')}
            </button>
          </div>
          <SubscriptionPlans onClose={() => setPlansOpen(false)} />
        </div>
        </div>
      )}

      <LegalModal which={legalModal} onClose={() => setLegalModal(null)} t={t} />

      <FeedbackModal open={feedbackModalOpen} onClose={() => setFeedbackModalOpen(false)} profile={profile} t={t} />

      <RatingModal
        open={ratingModalOpen}
        onClose={() => setRatingModalOpen(false)}
        onOpenFeedback={() => setFeedbackModalOpen(true)}
        profile={profile}
        t={t}
      />

      <ProblemsModal
        open={problemsModalOpen}
        onClose={() => setProblemsModalOpen(false)}
        initialConcerns={profile.concerns}
        onSave={(concerns) => {
          updateProfile({ concerns });
          setProblemsModalOpen(false);
        }}
        t={t}
      />

      <ClearCacheModal
        open={clearCacheOpen}
        onClose={() => setClearCacheOpen(false)}
        onConfirm={handleClearCacheConfirm}
        profile={profile}
        t={t}
      />

      <DeleteAccountModal
        open={deleteAccountOpen}
        account={account}
        onClose={() => setDeleteAccountOpen(false)}
        onConfirm={handleDeleteAccountConfirm}
        t={t}
      />

      {pinModalOpen ? (
        <div className="fixed inset-0 z-60 bg-black/50 flex items-center justify-center px-4">
          <div className="w-full max-w-sm bg-surface rounded-2xl border border-border-main p-4">
            <h3 className="font-sans font-semibold text-[18px] text-text-primary mb-1">
              {profile.appLockEnabled ? t('profile.pinChangeTitle') : t('profile.pinSetTitle')}
            </h3>
            <p className="font-sans text-[13px] text-text-secondary mb-3">
              {t('profile.pinUse')}
            </p>

            <input
              value={pinValue}
              onChange={(e) => {
                setPinError('');
                setPinValue(normalizePin(e.target.value));
              }}
              inputMode="numeric"
              type="password"
              maxLength={4}
              placeholder={t('profile.pinNew')}
              className="w-full h-11 rounded-xl border border-border-main bg-background px-3 text-[14px] text-text-primary mb-2 outline-none focus:border-primary"
            />
            <input
              value={pinConfirm}
              onChange={(e) => {
                setPinError('');
                setPinConfirm(normalizePin(e.target.value));
              }}
              inputMode="numeric"
              type="password"
              maxLength={4}
              placeholder={t('profile.pinConfirm')}
              className="w-full h-11 rounded-xl border border-border-main bg-background px-3 text-[14px] text-text-primary mb-2 outline-none focus:border-primary"
            />

            {pinError ? (
              <p className="font-sans text-[12px] text-status-danger mb-2">{pinError}</p>
            ) : null}

            <div className="flex gap-2 mt-3">
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="flex-1 h-10 rounded-xl bg-surface-secondary text-text-secondary font-sans text-[13px]"
              >
                {t('profile.pinCancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleSavePin();
                }}
                className="flex-1 h-10 rounded-xl bg-primary text-white font-sans font-semibold text-[13px]"
              >
                {t('profile.pinSave')}
              </button>
            </div>

            {profile.appLockEnabled ? (
              <button
                type="button"
                onClick={handleDisablePin}
                className="w-full h-10 mt-2 rounded-xl bg-status-danger-light text-status-danger font-sans font-medium text-[13px]"
              >
                {t('profile.pinDisable')}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
