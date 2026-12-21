import { Mail, Download, Trash2, ChevronRight, Star, LogIn, LogOut, Shield } from 'lucide-react';
import { useNavigate } from 'react-router';
import type { AccountInfo } from '../../../types';
import { useAppStore } from '../../../store';

type Translator = (key: string) => string;

interface Props {
  account: AccountInfo | null;

  t: Translator;
  onExportData: () => void;
  onDeleteAccount: () => void;
  onLogin?: () => void;
  /** Разлогин без удаления аккаунта. Без пропа кнопка не рендерится. */
  onLogout?: () => void;
}

const AUTH_PROVIDER_LABELS: Record<string, string> = {
  email: 'E-mail',
  google: 'Google',
  telegram: 'Telegram',
  apple: 'Apple',
};

/**
 * "Мой аккаунт" group: read-only identity (e-mail, auth provider,
 * Premium status, sign-up date) plus the two GDPR self-service entry
 * points — data export and irreversible deletion.
 *
 * The actual destructive flow is owned by the parent (a confirmation
 * modal); this section only triggers the callbacks.  When ``account``
 * is null we still render the section but show a neutral placeholder
 * — the user is signed in locally only, with no remote account yet.
 */
export function AccountSection({
  account,
  t,
  onExportData,
  onDeleteAccount,
  onLogin,
  onLogout,
}: Props) {
  const { profile } = useAppStore();
  const navigate = useNavigate();
  const formattedDate = (() => {
    if (!account?.createdAt) return null;
    try {
      const d = new Date(account.createdAt);
      const lang = profile.language === 'en' ? 'en-US' : 'ru-RU';
      return d.toLocaleDateString(lang, {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return null;
    }
  })();

  const providerLabel = account
    ? AUTH_PROVIDER_LABELS[account.authProvider] || account.authProvider
    : null;

  return (
    <div className="mt-6">
      <h3 className="text-text-tertiary px-4 pb-2 font-sans text-[11px] font-semibold tracking-[1.4px] uppercase">
        {t('profile.accountTitle')}
      </h3>
      <div className="bg-surface border-border-main mx-4 overflow-hidden rounded-2xl border shadow-sm">
        {/* Identity row */}
        <div className="border-surface-secondary border-b px-4 py-3">
          {account ? (
            <div className="flex items-start">
              <Mail size={18} className="text-primary mt-1 mr-2.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-text-primary truncate font-sans text-[15px] font-medium">
                    {account.email}
                  </span>
                  {account.isPremium ? (
                    <span className="bg-status-warning-light text-status-warning inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-sans text-[11px] font-semibold">
                      <Star size={10} className="fill-current" />
                      Premium
                    </span>
                  ) : null}
                </div>
                <div className="text-text-tertiary mt-0.5 flex flex-wrap items-center gap-2 font-sans text-[12px]">
                  {providerLabel ? (
                    <span>
                      {t('profile.accountLoginVia').replace('{{provider}}', providerLabel)}
                    </span>
                  ) : null}
                  {providerLabel && formattedDate ? <span aria-hidden>·</span> : null}
                  {formattedDate ? (
                    <span>
                      {t('profile.accountMemberSince').replace('{{date}}', formattedDate)}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-text-primary font-sans text-[15px] font-medium">
                  {t('profile.accountGuest')}
                </p>
                <p className="text-text-tertiary mt-0.5 font-sans text-[12px]">
                  {t('profile.accountGuestHint')}
                </p>
              </div>
              {onLogin ? (
                <button
                  type="button"
                  onClick={onLogin}
                  className="bg-primary text-text-on-primary flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 font-sans text-[13px] font-medium transition-opacity active:opacity-90"
                >
                  <LogIn size={14} />
                  {t('profile.accountLogin')}
                </button>
              ) : null}
            </div>
          )}
        </div>

        {/* Admin entry — видна только аккаунтам с is_admin (RPC-админка). */}
        {account?.isAdmin ? (
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="active:bg-surface-secondary border-surface-secondary flex h-13.5 w-full items-center justify-between border-b px-4 text-left transition-colors"
          >
            <div className="flex items-center">
              <Shield size={18} className="text-primary mr-2.5" />
              <span className="text-text-primary font-sans text-[15px] font-medium">
                {t('profile.adminPanel')}
              </span>
            </div>
            <ChevronRight size={18} className="text-text-tertiary" />
          </button>
        ) : null}

        {/* Export */}
        <button
          type="button"
          onClick={onExportData}
          disabled={!account}
          className="active:bg-surface-secondary border-surface-secondary flex h-13.5 w-full items-center justify-between border-b px-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        >
          <div className="flex items-center">
            <Download size={18} className="text-primary mr-2.5" />
            <span className="text-text-primary font-sans text-[15px] font-medium">
              {/* То же действие, что в «Конфиденциальность и данные»: одно имя в
                  двух местах, чтобы не выглядело двумя разными выгрузками. */}
              {t('profile.exportData')}
            </span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </button>

        {/* Logout — рядовое действие, но до 18.10.2026 его в интерфейсе не было
            вообще: человек, вошедший на чужом телефоне, не мог выйти из
            аккаунта, не удаляя его. `onLogout` есть в сторе с самого начала,
            просто до него не вела ни одна кнопка. Гостю ряд не показываем:
            неактивная кнопка «Выйти» — это шум, гостю нужна «Войти». */}
        {account && onLogout ? (
          <button
            type="button"
            onClick={onLogout}
            title={t('profile.accountLogoutHint')}
            className="active:bg-surface-secondary border-surface-secondary flex h-13.5 w-full items-center justify-between border-b px-4 text-left transition-colors"
          >
            <div className="flex items-center">
              <LogOut size={18} className="text-text-secondary mr-2.5" />
              <span className="text-text-primary font-sans text-[15px] font-medium">
                {t('profile.accountLogout')}
              </span>
            </div>
            <ChevronRight size={18} className="text-text-tertiary" />
          </button>
        ) : null}

        {/* Delete */}
        <button
          type="button"
          onClick={onDeleteAccount}
          disabled={!account}
          className="active:bg-surface-secondary flex h-13.5 w-full items-center justify-between px-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        >
          <div className="flex items-center">
            <Trash2 size={18} className="text-status-danger mr-2.5" />
            <span className="text-status-danger font-sans text-[15px] font-medium">
              {t('profile.accountDeleteAccount')}
            </span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </button>
      </div>
    </div>
  );
}
