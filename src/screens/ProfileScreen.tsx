import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router';
import { useGoBack } from '../hooks/useGoBack';
import { clsx } from 'clsx';
import {
  ArrowRight,
  Baby,
  ChevronLeft,
  Droplet,
  Droplets,
  Feather,
  Globe,
  Heart,
  History,
  Link2,
  Palette,
  ShieldAlert,
  Spline,
  Target,
  Tornado,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import { useAppStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { useTranslation } from '../i18n';
import { useEscapeDismiss } from '../hooks/useEscapeDismiss';
import { deleteMyAccount, exportMyData } from '../services';
import { deleteAllAnalysesForAllOwners } from '../services/analysisDb';
import { useCareLog } from '../services/care/careLog';
import { useInterest } from '../services/interest/interestStore';
import { useArticleShelf } from '../services/articles/articleShelf';
import { useWishlistStore } from '../services/match/wishlistStore';
import { clearVerificationQueue } from '../services/verificationQueueService';
import { clearProductQueue } from '../services/productQueueService';
import { clearEngagement } from '../services/productEngagementService';
import { clearCosingCache } from '../services/cosingLoader';
import { clearSupabaseApiCache, clearRuntimeCaches } from '../lib/cacheCleanup';
import {
  AboutSection,
  AccountSection,
  AdviceDialog,
  ClearCacheModal,
  DeleteAccountModal,
  LegalModal,
  LogoutModal,
  PrivacySection,
  ProfileProgress,
  ProfileQuestion,
  ProfileSyncSection,
  SettingsSection,
  SubscriptionSection,
  VersionFooter,
} from './profile';
import { answerLabel, curlsFor, currentAnswer, type QuestionId } from './profile/questions';
import { Row, RowGroup, ScreenHeader, SectionTitle } from '../components/ui';
import { TILE } from '../components/ui/tiles';
import { SubscriptionPlans } from '../components/subscription/SubscriptionPlans';
import {
  isTelegramMiniApp,
  openLink,
  copyToClipboard,
  getPublicAppUrl,
  hapticNotify,
  telegramLogin,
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
    useCareLog.getState().clear();
    useInterest.getState().clear();
    useArticleShelf.getState().clear();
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

const STEP_QUESTION = { skin: 'skinType', goals: 'concerns', hair: 'hairType' } as const;

/**
 * Экран профиля. Порядок — по частоте: кто я, чего не хватает разбору, кожа и
 * волосы, настройки, и только в конце выгрузка, выход и удаление. Здесь живут
 * состояние модалок и обработчики; секции — чистые компоненты.
 */
export function ProfileScreen() {
  const navigate = useNavigate();
  const goBack = useGoBack();
  const location = useLocation();
  const { profile, account, updateProfile, addToast, onLogout } = useAppStore(
    useShallow((s) => ({
      profile: s.profile,
      account: s.account,
      updateProfile: s.updateProfile,
      addToast: s.addToast,
      onLogout: s.onLogout,
    })),
  );
  const { t } = useTranslation(profile.language);

  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);
  const [question, setQuestion] = useState<QuestionId | null>(null);
  const [adviceOpen, setAdviceOpen] = useState(false);
  const wishlistCount = useWishlistStore((s) => s.items.length);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [clearCacheOpen, setClearCacheOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [plansOpen, setPlansOpen] = useState(false);
  useEscapeDismiss(plansOpen, () => setPlansOpen(false));

  // Open plans automatically if navigated with state { openPlans: true }
  useEffect(() => {
    const state = location.state as {
      openPlans?: boolean;
      edit?: QuestionId;
      advice?: boolean;
    } | null;
    if (state?.advice) setAdviceOpen(true);
    if (state?.edit) {
      setQuestion(state.edit);
    }
    if (state?.openPlans) setPlansOpen(true);
    // Просьбу выполнили: «назад» с другого экрана не должно открывать её снова.
    // Через роутер, а не replaceState: тот стирал счёт шагов для «назад».
    if (state?.edit || state?.openPlans) {
      void navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state]); // eslint-disable-line react-hooks/exhaustive-deps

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

  /** Внутри Telegram входят одним касанием, без почты и пароля. */
  const handleLogin = async () => {
    if (!isTelegramMiniApp()) {
      navigate('/login');
      return;
    }
    const { ok } = await telegramLogin();
    if (!ok) addToast(t('profile.telegramLoginError'), 'error');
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
      useCareLog.getState().clear();
      useInterest.getState().clear();
      useArticleShelf.getState().clear();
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

  const answered = (id: QuestionId): string => {
    const values = currentAnswer(id, profile);
    if (values.length > 0) {
      const first = answerLabel(id, values[0], t);
      return values.length > 1 ? t('profile.andMore', { first, count: values.length - 1 }) : first;
    }
    return t(id === 'allergies' ? 'profile.none' : 'profile.notSet');
  };
  const questionRow = (id: QuestionId, icon: LucideIcon) => (
    <Row
      key={id}
      icon={icon}
      title={t(`profile.ask.${id}.name`)}
      value={answered(id)}
      testId={`profile-row-${id}`}
      onClick={() => setQuestion(id)}
    />
  );

  return (
    <div className="bg-background scroll-stable relative flex min-h-0 flex-1 flex-col overflow-y-auto pb-8 lg:pb-10">
      <ScreenHeader title={t('profile.title')} />

      <div className="mx-auto w-full max-w-5xl gap-6 px-5 lg:grid lg:grid-cols-2 lg:items-start">
        <div className="space-y-6">
          <div className="space-y-3">
            <AccountSection account={account} profile={profile} t={t} onLogin={handleLogin} />
            <ProfileSyncSection t={t} />
            <ProfileProgress
              profile={profile}
              onStep={(step) => setQuestion(STEP_QUESTION[step])}
              t={t}
            />
          </div>

          <button
            type="button"
            data-testid="profile-advice"
            onClick={() => setAdviceOpen(true)}
            className={clsx('flex w-full items-center gap-4 rounded-3xl p-5 text-left', TILE.peach)}
          >
            <span className="min-w-0 flex-1">
              <span className="text-text-primary block font-serif text-[20px] leading-tight font-bold">
                {t('profile.adviceTitle')}
              </span>
              <span className="text-text-secondary mt-1 block text-[14px] leading-snug">
                {t('profile.adviceHint')}
              </span>
            </span>
            <ArrowRight size={20} aria-hidden className="text-text-secondary shrink-0" />
          </button>

          <section className="space-y-3">
            <SectionTitle>{t('profile.skinGroup')}</SectionTitle>
            <RowGroup testId="skin-profile-section">
              {questionRow('skinType', Droplet)}
              {questionRow('sensitivity', Feather)}
              {questionRow('concerns', Target)}
              {questionRow('allergies', ShieldAlert)}
              {questionRow('pregnancy', Baby)}
            </RowGroup>
          </section>

          <section className="space-y-3">
            <SectionTitle>{t('profile.hairGroup')}</SectionTitle>
            <RowGroup testId="hair-profile-section">
              {questionRow('hairType', Waves)}
              {curlsFor(profile.hairType).length > 0 && questionRow('curlType', Tornado)}
              {questionRow('hairThickness', Spline)}
              {questionRow('scalpType', Droplets)}
              {questionRow('colorTreated', Palette)}
              {questionRow('hairConcerns', Target)}
            </RowGroup>
          </section>
        </div>

        <div className="mt-6 space-y-6 lg:mt-0">
          <section className="space-y-3">
            <SectionTitle>{t('profile.mineGroup')}</SectionTitle>
            <RowGroup>
              <Row
                icon={Droplets}
                title={t('profile.routine')}
                onClick={() => navigate('/cosmeticbag')}
              />
              <Row
                icon={Heart}
                title={t('profile.wishlist')}
                value={wishlistCount > 0 ? String(wishlistCount) : undefined}
                testId="profile-wishlist-entry"
                onClick={() => navigate('/cosmeticbag?tab=wishlist')}
              />
              <Row
                icon={History}
                title={t('profile.history')}
                onClick={() => navigate('/history')}
              />
            </RowGroup>
          </section>

          <section className="space-y-3">
            <SectionTitle>{t('profile.appGroup')}</SectionTitle>
            <SettingsSection profile={profile} updateProfile={updateProfile} t={t} />
          </section>

          <SubscriptionSection profile={profile} t={t} onOpenPlans={() => setPlansOpen(true)} />

          {isTelegram && (
            <section className="space-y-3">
              <SectionTitle hint={t('telegram.subtitle')}>{t('telegram.title')}</SectionTitle>
              <RowGroup>
                <Row
                  icon={Globe}
                  title={t('telegram.openInBrowser')}
                  onClick={handleOpenInBrowser}
                />
                <Row
                  icon={Link2}
                  title={t('telegram.copyLink')}
                  onClick={() => void handleCopyLink()}
                />
              </RowGroup>
            </section>
          )}

          <PrivacySection
            t={t}
            onExportData={handleExportData}
            onClearCache={() => setClearCacheOpen(true)}
            onLogout={() => setLogoutOpen(true)}
            onDeleteAccount={() => setDeleteAccountOpen(true)}
            hasAccount={account !== null}
          />
          <AboutSection t={t} onOpenLegal={(which) => setLegalModal(which)} />
        </div>
      </div>
      <VersionFooter t={t} />

      {plansOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('plans.title')}
          className="fixed inset-x-0 top-0 bottom-(--tabbar-h) z-[70] flex justify-center bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPlansOpen(false);
          }}
        >
          <div className="bg-background flex h-full w-full flex-col shadow-2xl sm:max-w-md">
            <div className="pt-safe-2 border-border-main bg-surface flex shrink-0 items-center border-b px-3 pb-2.5">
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

      {question && (
        <ProfileQuestion
          key={question}
          id={question}
          profile={profile}
          onSave={updateProfile}
          onClose={() => setQuestion(null)}
          t={t}
        />
      )}
      {adviceOpen && (
        <AdviceDialog
          profile={profile}
          t={t}
          onClose={() => {
            setAdviceOpen(false);
            // Открыли плиткой с главной — туда и возвращаемся.
            if ((location.state as { advice?: boolean } | null)?.advice) goBack();
          }}
        />
      )}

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
