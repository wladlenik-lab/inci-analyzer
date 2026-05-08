import { useEffect, useState } from 'react';
import { User } from 'lucide-react';
import { useAppStore } from '../store/appStore';
import { useTranslation } from '../i18n';
import { deleteMyAccount, exportMyData } from '../services/apiClient';
import { AccountSection } from './profile/sections/AccountSection';
import { SkinProfileSection } from './profile/sections/SkinProfileSection';
import { AnalysisSettingsSection } from './profile/sections/AnalysisSettingsSection';
import { NotificationsSection } from './profile/sections/NotificationsSection';
import { AppearanceSection } from './profile/sections/AppearanceSection';
import { AppSection } from './profile/sections/AppSection';
import { AboutSection } from './profile/sections/AboutSection';
import { PrivacySection } from './profile/sections/PrivacySection';
import { SubscriptionSection } from './profile/sections/SubscriptionSection';
import { VersionFooter } from './profile/sections/VersionFooter';
import { LegalModal } from './profile/modals/LegalModal';
import { FeedbackModal } from './profile/modals/FeedbackModal';
import { RatingModal } from './profile/modals/RatingModal';
import { ProblemsModal } from './profile/modals/ProblemsModal';
import { ClearCacheModal } from './profile/modals/ClearCacheModal';
import { DeleteAccountModal } from './profile/modals/DeleteAccountModal';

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
  const { profile, account, updateProfile, addToast, onLogout, setScreen } = useAppStore();
  const { t } = useTranslation(profile.language);

  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);
  const [problemsModalOpen, setProblemsModalOpen] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [clearCacheOpen, setClearCacheOpen] = useState(false);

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
      addToast('Экспорт начат — файл сохранён в загрузках.', 'success');
    } catch (e) {
      addToast(
        e instanceof Error ? e.message : 'Не удалось экспортировать данные',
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
    addToast('Аккаунт удалён', 'success');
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
    addToast('Кэш очищен', 'success');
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

      <AccountSection
        account={account}
        t={t}
        onExportData={handleExportData}
        onDeleteAccount={() => setDeleteAccountOpen(true)}
      />

      <SkinProfileSection
        profile={profile}
        updateProfile={updateProfile}
        t={t}
        onAddProblems={() => setProblemsModalOpen(true)}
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
      />

      <SubscriptionSection profile={profile} t={t} />

      <VersionFooter t={t} />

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
    </div>
  );
}
