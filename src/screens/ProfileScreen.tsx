import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router';
import { User, Info, ChevronLeft, Globe, Link2, Send } from 'lucide-react';
import { useAppStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { GuestPrompt } from '../components/auth/GuestPrompt';
import { useTranslation } from '../i18n';
import { useEscapeDismiss } from '../hooks';
import { deleteMyAccount, exportMyData } from '../services';
import { deleteAllAnalysesForAllOwners } from '../services/analysisDb';
import { useWishlistStore } from '../services/match/wishlistStore';
import { clearVerificationQueue } from '../services/verificationQueueService';
import { clearProductQueue } from '../services/productQueueService';
import { clearEngagement } from '../services/productEngagementService';
import { clearCosingCache } from '../services/cosingLoader';
import { clearSupabaseApiCache, clearRuntimeCaches } from '../lib/cacheCleanup';
import {
  AccountSection,
  ProfileSyncSection,
  SkinProfileSection,
  HairProfileSection,
  AnalysisSettingsSection,
  AppearanceSection,
  AboutSection,
  PrivacySection,
  SubscriptionSection,
  VersionFooter,
  LegalModal,
  ProblemsModal,
  ClearCacheModal,
  DeleteAccountModal,
  LogoutModal,
} from './profile';
import { SubscriptionPlans } from '../components/subscription/SubscriptionPlans';
import { WishlistSection } from '../components/match/WishlistSection';
import {
  isTelegramMiniApp,
  openLink,
  copyToClipboard,
  getPublicAppUrl,
  hapticNotify,
} from '../services/telegram';

/**
 * Стирание ЛОКАЛЬНЫХ персональных данных этого устройства: полные записи
 * разборов (IndexedDB), wishlist, очередь верификации и черновики ввода.
 * `onLogout` сбрасывает только zustand-срез, поэтому оба опасных пути —
 * удаление аккаунта и выход на общем устройстве — вызывают этот хелпер,
 * иначе «удалил/вышел» и «данные остались на телефоне» расходятся.
 *
 * Настройки устройства (тема, язык, согласие с privacy) НЕ трогаем: это не
 * персональные данные разборов, и их сброс выгнал бы человека в онбординг.
 */
async function wipeLocalPrivateData() {
  try {
    await deleteAllAnalysesForAllOwners();
    useWishlistStore.getState().clearAllWishlists();
    clearVerificationQueue();
    // SEC-06: очередь поиска и сетевой кэш Supabase тоже переживают аккаунт.
    clearProductQueue();
    await clearSupabaseApiCache();
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith('inci-input-draft:')) localStorage.removeItem(k);
    }
  } catch {
    /* private mode / quota — best effort */
  }
}

/**
 * Profile screen — orchestrator.
 *
 * Sections live in ``src/screens/profile/sections`` and modals in
 * ``src/screens/profile/modals``.  This file owns modal open/close
 * state and the GDPR self-service handlers (export / delete); the
 * theme application effect lives in ``App`` so the ``.dark`` class is
 * in sync on every screen; the visual children are pure.
 *
 * PR-J added: ``AccountSection`` (e-mail / auth provider / GDPR
 * actions), ``AppearanceSection``
 * (light / dark / system theme picker), ``PrivacySection`` (export +
 * clear cache + delete) and the ``DeleteAccountModal`` flow.
 * The notifications section was removed in Phase 1. Since 18.10.2026 the
 * same orchestrator owns ``LogoutModal`` — the app finally has a way to
 * leave an account without deleting it.
 */
export function ProfileScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, account, updateProfile, addToast, onLogout, selectedCategory } = useAppStore(
    useShallow((s) => ({
      profile: s.profile,
      account: s.account,
      updateProfile: s.updateProfile,
      addToast: s.addToast,
      onLogout: s.onLogout,
      selectedCategory: s.selectedCategory,
    })),
  );
  const { t } = useTranslation(profile.language);

  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);
  const [problemsModalOpen, setProblemsModalOpen] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [clearCacheOpen, setClearCacheOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [plansOpen, setPlansOpen] = useState(false);
  useEscapeDismiss(plansOpen, () => setPlansOpen(false));

  // Open plans automatically if navigated with state { openPlans: true }
  useEffect(() => {
    const state = location.state as { openPlans?: boolean } | null;
    if (state?.openPlans) {
      setPlansOpen(true);
      // Clear the state so a re-visit doesn't re-open
      window.history.replaceState({}, '');
    }
  }, [location.state]);

  // Theme application moved to App.tsx (root): the ``.dark`` class must be
  // synced on every screen, not only while Profile is mounted.

  // Telegram Mini App: quick actions to open the same app in a real browser or
  // copy the public link (shown only when running inside Telegram).
  const isTelegram = isTelegramMiniApp();

  const handleOpenInBrowser = () => openLink(getPublicAppUrl());

  const handleCopyLink = async () => {
    const ok = await copyToClipboard(getPublicAppUrl());
    hapticNotify(ok ? 'success' : 'error');
    addToast(ok ? t('telegram.linkCopied') : t('telegram.copyFailed'), ok ? 'success' : 'error');
  };

  const handleExportData = async () => {
    try {
      await exportMyData();
      addToast(t('profile.exportStarted'), 'success');
    } catch {
      addToast(t('profile.exportError'), 'error');
    }
  };

  const handleDeleteAccountConfirm = async (payload: {
    password?: string;
    emailConfirmation?: string;
  }) => {
    // Текст тоста читаем ДО сброса профиля: после onLogout язык уже дефолтный,
    // и тост приезжал на другом языке, чем весь экран (бета-аудит 11.12.2026).
    const deletedToast = t('profile.accountDeleted');
    await deleteMyAccount(payload);
    // Полное удаление ЛОКАЛЬНЫХ данных: модалка обещает «удалится история
    // анализов, косметичка и рутины» — см. wipeLocalPrivateData.
    await wipeLocalPrivateData();
    setDeleteAccountOpen(false);
    addToast(deletedToast, 'success');
    // SEC-03: дожидаемся полного выхода (сброс сессии/сторов) и уводим на
    // онбординг роутером — мёртвый setScreen больше не используется.
    await onLogout();
    navigate('/onboarding', { replace: true });
  };

  /** Выход из аккаунта; `erase` — вариант для общего устройства. */
  const handleLogout = async (erase: boolean) => {
    setLogoutOpen(false);
    const loggedOutToast = t('profile.loggedOut');
    if (erase) await wipeLocalPrivateData();
    await onLogout();
    addToast(loggedOutToast, 'success');
  };

  const handleClearCacheConfirm = async () => {
    // FE-02: раньше это был no-op — removeItem('inci-analyzer-storage')
    // воскресал через 300 мс отложенной записью стора, а IndexedDB и SW-кэши
    // не чистились вовсе. Теперь: память стора сбрасывается ПЕРЕД очисткой
    // хранилища, COSING-кэш и runtime-кэши реально удаляются, история остаётся.
    const clearedToast = t('profile.cacheCleared');
    setClearCacheOpen(false);
    try {
      await clearCosingCache();
      await clearRuntimeCaches();
      await clearSupabaseApiCache();
      useWishlistStore.getState().clearAllWishlists();
      clearVerificationQueue();
      clearProductQueue();
      clearEngagement();
      await useAppStore.getState().resetPersistedSlice();
      useAppStore.persist.clearStorage();
      addToast(clearedToast, 'success');
    } catch {
      addToast(t('profile.clearCacheError'), 'error');
    }
  };

  return (
    <div className="bg-background relative flex min-h-0 flex-1 flex-col overflow-y-auto pb-28">
      <div className="bg-surface pt-safe border-border-light relative shrink-0 border-b px-4 pb-5">
        <div className="pt-4">
          <h1 className="text-text-primary mb-1 font-serif text-[28px] font-bold">
            {t('profile.title')}
          </h1>
          <p className="text-text-tertiary font-sans text-[14px]">{t('profile.subtitle')}</p>
        </div>
        <div className="bg-primary-light border-primary absolute right-4 bottom-5 flex h-13 w-13 items-center justify-center rounded-full border-2">
          <User size={26} className="text-primary" />
        </div>
      </div>

      {/* Profile value tooltip */}
      <div className="mx-auto w-full max-w-6xl lg:px-2">
        <div className="bg-primary/5 border-primary/10 mx-4 mt-3 flex items-start gap-2 rounded-xl border p-3">
          <Info size={16} className="text-primary mt-0.5 shrink-0" />
          <p className="text-text-secondary text-[12px] leading-relaxed">
            <span className="text-text-primary font-semibold">
              {t('profile.profileValueTitle')}
            </span>{' '}
            {t('profile.profileValueDesc')}
          </p>
        </div>

        <GuestPrompt context="profile" dismissible={false} />
      </div>

      <div className="mx-auto w-full max-w-6xl lg:grid lg:grid-cols-12 lg:items-start lg:gap-2 lg:px-2">
        <div className="lg:col-span-6">
          <AccountSection
            account={account}
            t={t}
            onLogin={() => navigate('/login')}
            onExportData={handleExportData}
            onLogout={() => setLogoutOpen(true)}
            onDeleteAccount={() => setDeleteAccountOpen(true)}
          />

          <ProfileSyncSection t={t} />

          <SubscriptionSection profile={profile} t={t} onOpenPlans={() => setPlansOpen(true)} />

          <WishlistSection t={t} />

          {isTelegram && (
            <div className="border-border-main bg-surface mx-4 mt-3 rounded-2xl border p-4">
              <p className="text-text-primary mb-1 flex items-center gap-2 font-sans text-[14px] font-semibold">
                <Send size={15} className="text-primary" />
                {t('telegram.title')}
              </p>
              <p className="text-text-secondary mb-3 font-sans text-[12px]">
                {t('telegram.subtitle')}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleOpenInBrowser}
                  className="border-border-main bg-surface-secondary text-text-primary flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 font-sans text-[13px] font-medium transition-transform active:scale-[0.98]"
                >
                  <Globe size={15} />
                  {t('telegram.openInBrowser')}
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="border-border-main bg-surface-secondary text-text-primary flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 font-sans text-[13px] font-medium transition-transform active:scale-[0.98]"
                >
                  <Link2 size={15} />
                  {t('telegram.copyLink')}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-6">
          <SkinProfileSection
            profile={profile}
            updateProfile={updateProfile}
            t={t}
            onAddProblems={() => setProblemsModalOpen(true)}
          />

          <HairProfileSection
            profile={profile}
            updateProfile={updateProfile}
            t={t}
            defaultOpen={selectedCategory === 'hair'}
          />

          <details className="group mx-4 mt-6" data-testid="profile-preferences">
            <summary className="bg-surface border-border-main flex cursor-pointer list-none items-center justify-between gap-2 rounded-2xl border px-4 py-3 shadow-sm">
              <span className="text-text-primary font-sans text-[15px] font-semibold">
                {t('profile.preferences')}
              </span>
              <span className="text-text-tertiary min-w-0 flex-1 truncate text-right font-sans text-[11px]">
                {t('profile.preferencesSub')}
              </span>
            </summary>
            <div className="pt-1">
              <AnalysisSettingsSection profile={profile} updateProfile={updateProfile} t={t} />
              <AppearanceSection profile={profile} updateProfile={updateProfile} t={t} />
              <AboutSection t={t} onOpenLegal={(which) => setLegalModal(which)} />
            </div>
          </details>

          <PrivacySection
            profile={profile}
            t={t}
            onExportData={handleExportData}
            onClearCache={() => setClearCacheOpen(true)}
            onDeleteAccount={() => setDeleteAccountOpen(true)}
            hasAccount={account !== null}
          />
        </div>

        <div className="lg:col-span-12">
          <VersionFooter t={t} />
        </div>
      </div>

      {plansOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('plans.title')}
          className="fixed inset-0 z-[70] flex justify-center bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPlansOpen(false);
          }}
        >
          <div className="bg-background flex h-full w-full flex-col shadow-2xl sm:max-w-md">
            <div className="pt-safe border-border-main bg-surface flex shrink-0 items-center border-b px-3 py-2.5">
              <button
                type="button"
                onClick={() => setPlansOpen(false)}
                className="text-text-secondary flex min-h-10 items-center gap-1 rounded-lg px-2 py-1.5 font-sans text-[14px] active:opacity-60"
              >
                <ChevronLeft size={18} />
                {t('profile.back')}
              </button>
            </div>
            <SubscriptionPlans onClose={() => setPlansOpen(false)} />
          </div>
        </div>
      )}

      <LegalModal
        which={legalModal}
        onClose={() => setLegalModal(null)}
        t={t}
        language={profile.language}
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

      <LogoutModal
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onSignOut={() => void handleLogout(false)}
        onSignOutAndErase={() => void handleLogout(true)}
        t={t}
      />
    </div>
  );
}
