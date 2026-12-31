import { ChevronRight, LogIn, Shield, Star, User } from 'lucide-react';
import { useNavigate } from 'react-router';
import type { AccountInfo, UserProfile } from '../../../types';
import { PrimaryButton } from '../../../components/ui';
import { isTelegramServiceEmail } from '../../../services/telegram';

type Translator = (key: string) => string;

interface Props {
  account: AccountInfo | null;
  profile: Pick<UserProfile, 'firstName' | 'language'>;
  t: Translator;
  onLogin: () => void;
}

const AUTH_PROVIDER_LABELS: Record<string, string> = {
  email: 'E-mail',
  google: 'Google',
  telegram: 'Telegram',
  apple: 'Apple',
};

/**
 * Кто вошёл — и только это. Выгрузка, выход и удаление живут внизу экрана, в
 * PrivacySection: раньше красная кнопка «Удалить аккаунт» встречала человека
 * раньше, чем тип кожи.
 */
export function AccountSection({ account, profile, t, onLogin }: Props) {
  const navigate = useNavigate();

  if (!account) {
    return (
      <div className="bg-surface border-border-main rounded-3xl border p-4">
        <div className="flex items-center gap-3">
          <Avatar />
          <div className="min-w-0 flex-1">
            <p className="text-text-primary text-[17px] font-semibold">{t('profile.guestTitle')}</p>
            <p className="text-text-secondary text-[14px] leading-snug">{t('profile.guestHint')}</p>
          </div>
        </div>
        <PrimaryButton onClick={onLogin} className="mt-3.5">
          <LogIn size={18} aria-hidden />
          {t('profile.accountLogin')}
        </PrimaryButton>
      </div>
    );
  }

  // Служебный адрес tg_123@… ничего не говорит человеку, поэтому не показываем.
  const email = isTelegramServiceEmail(account.email) ? '' : (account.email ?? '');
  const provider = AUTH_PROVIDER_LABELS[account.authProvider] ?? account.authProvider;
  const name = profile.firstName?.trim() || email || provider;
  const since = account.createdAt ? new Date(account.createdAt) : null;
  const sinceText =
    since && !Number.isNaN(since.getTime())
      ? since.toLocaleDateString(profile.language === 'en' ? 'en-US' : 'ru-RU', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : null;

  return (
    <div className="bg-surface border-border-main overflow-hidden rounded-3xl border">
      <div className="flex items-center gap-3 p-4">
        <Avatar letter={name.charAt(0).toUpperCase()} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2">
            <span className="text-text-primary truncate font-serif text-[21px] font-bold">
              {name}
            </span>
            {account.isPremium && (
              <span className="bg-status-warning-light text-status-warning inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold">
                <Star size={10} className="fill-current" />
                Premium
              </span>
            )}
          </p>
          <p className="text-text-tertiary truncate text-[13px]">
            {email && email !== name
              ? email
              : t('profile.accountLoginVia').replace('{{provider}}', provider)}
            {sinceText && ` · ${t('profile.accountMemberSince').replace('{{date}}', sinceText)}`}
          </p>
        </div>
      </div>
      {/* Видна только аккаунтам с is_admin; права всё равно проверяет база. */}
      {account.isAdmin && (
        <button
          type="button"
          onClick={() => navigate('/admin')}
          className="active:bg-surface-secondary border-border-light flex min-h-13 w-full items-center gap-2.5 border-t px-4 text-left transition-colors"
        >
          <Shield size={18} className="text-primary" />
          <span className="text-text-primary flex-1 text-[15px] font-medium">
            {t('profile.adminPanel')}
          </span>
          <ChevronRight size={18} className="text-text-tertiary" />
        </button>
      )}
    </div>
  );
}

function Avatar({ letter }: { letter?: string }) {
  return (
    <span className="bg-tile-sage text-primary flex h-14 w-14 shrink-0 items-center justify-center rounded-full font-serif text-[22px] font-bold">
      {letter ?? <User size={22} />}
    </span>
  );
}
