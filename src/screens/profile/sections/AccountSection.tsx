import { Mail, Download, Trash2, ChevronRight, Star, LogIn } from 'lucide-react';
import type { AccountInfo } from '../../../types';
import { useAppStore } from '../../../store';

type Translator = (key: string) => any;

interface Props {
  account: AccountInfo | null;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  t: Translator;
  onExportData: () => void;
  onDeleteAccount: () => void;
  onLogin?: () => void;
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
export function AccountSection({ account, t, onExportData, onDeleteAccount, onLogin }: Props) {
  const { profile } = useAppStore();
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
      <h3 className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1.4px] uppercase px-4 pb-2">
        {t('profile.accountTitle')}
      </h3>
      <div className="mx-4 bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
        {/* Identity row */}
        <div className="px-4 py-3 border-b border-[#F5F5F0]">
          {account ? (
            <div className="flex items-start">
              <Mail size={18} className="text-primary mr-2.5 mt-1 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-sans font-medium text-[15px] text-text-primary truncate">
                    {account.email}
                  </span>
                  {account.isPremium ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-sans font-semibold text-[#7A5B00] bg-[#FFF4D2] rounded-full px-2 py-0.5">
                      <Star size={10} className="fill-[#FFC107] text-[#FFC107]" />
                      Premium
                    </span>
                  ) : null}
                </div>
                <div className="font-sans text-[12px] text-text-tertiary mt-0.5 flex items-center gap-2 flex-wrap">
                  {providerLabel ? <span>{t('profile.accountLoginVia').replace('{{provider}}', providerLabel)}</span> : null}
                  {providerLabel && formattedDate ? <span aria-hidden>·</span> : null}
                  {formattedDate ? <span>{t('profile.accountMemberSince').replace('{{date}}', formattedDate)}</span> : null}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-sans font-medium text-[15px] text-text-primary">
                  {t('profile.accountGuest')}
                </p>
                <p className="font-sans text-[12px] text-text-tertiary mt-0.5">
                  {t('profile.accountGuestHint')}
                </p>
              </div>
              {onLogin ? (
                <button
                  type="button"
                  onClick={onLogin}
                  className="shrink-0 px-4 py-2 rounded-xl bg-primary text-white font-sans text-[13px] font-medium flex items-center gap-1.5 active:opacity-90 transition-opacity"
                >
                  <LogIn size={14} />
                  {t('profile.accountLogin')}
                </button>
              ) : null}
            </div>
          )}
        </div>

        {/* Export */}
        <button
          type="button"
          onClick={onExportData}
          disabled={!account}
          className="w-full h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors disabled:opacity-50 disabled:cursor-not-allowed border-b border-[#F5F5F0] text-left"
        >
          <div className="flex items-center">
            <Download size={18} className="text-primary mr-2.5" />
            <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.accountDownloadData')}</span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </button>

        {/* Delete */}
        <button
          type="button"
          onClick={onDeleteAccount}
          disabled={!account}
          className="w-full h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-left"
        >
          <div className="flex items-center">
            <Trash2 size={18} className="text-[#C62828] mr-2.5" />
            <span className="font-sans font-medium text-[15px] text-[#C62828]">{t('profile.accountDeleteAccount')}</span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </button>
      </div>
    </div>
  );
}
