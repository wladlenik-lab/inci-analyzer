import { Cloud, CloudOff, RefreshCw, AlertTriangle, Check } from 'lucide-react';
import { useAppStore } from '../../../store';

type Translator = (key: string) => string;

interface Props {
  t: Translator;
}

/**
 * Explicit profile sync status (Stage 5). A revision conflict is never resolved
 * silently: the user chooses whether to keep local edits or reload the cloud.
 */
export function ProfileSyncSection({ t }: Props) {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const status = useAppStore((s) => s.profileSyncStatus);
  const error = useAppStore((s) => s.profileSyncError);
  const syncProfileToBackend = useAppStore((s) => s.syncProfileToBackend);
  const resolveProfileConflict = useAppStore((s) => s.resolveProfileConflict);

  if (!isAuthenticated || status === 'idle') return null;

  const icon =
    status === 'synced' ? (
      <Check size={15} className="text-status-good" />
    ) : status === 'syncing' ? (
      <RefreshCw size={15} className="text-primary animate-spin" />
    ) : status === 'conflict' ? (
      <AlertTriangle size={15} className="text-status-warning" />
    ) : (
      <CloudOff size={15} className="text-status-danger" />
    );

  const label =
    status === 'synced'
      ? t('profile.syncSynced')
      : status === 'syncing'
        ? t('profile.syncSyncing')
        : status === 'conflict'
          ? t('profile.syncConflict')
          : t('profile.syncError');

  return (
    <div
      className="bg-surface border-border-main mx-4 mt-3 rounded-2xl border p-3"
      data-testid="profile-sync-status"
      data-status={status}
    >
      <div className="flex items-center gap-2">
        {icon}
        <span className="text-text-primary font-sans text-[13px] font-semibold">{label}</span>
      </div>

      {status === 'error' && (
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-text-tertiary min-w-0 flex-1 truncate font-sans text-[11px]">
            {error ?? t('profile.syncError')}
          </span>
          <button
            type="button"
            onClick={() => void syncProfileToBackend()}
            className="text-primary shrink-0 font-sans text-[12px] font-semibold"
          >
            {t('profile.syncRetry')}
          </button>
        </div>
      )}

      {status === 'conflict' && (
        <div className="mt-2">
          <p className="text-text-tertiary font-sans text-[11px] leading-relaxed">
            {t('profile.syncConflictDesc')}
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => void resolveProfileConflict('local')}
              className="bg-primary text-text-on-primary flex-1 rounded-xl px-3 py-2 font-sans text-[12px] font-semibold"
            >
              {t('profile.syncKeepLocal')}
            </button>
            <button
              type="button"
              onClick={() => void resolveProfileConflict('server')}
              className="border-border-main bg-surface-secondary text-text-primary flex-1 rounded-xl border px-3 py-2 font-sans text-[12px] font-semibold"
            >
              {t('profile.syncLoadServer')}
            </button>
          </div>
        </div>
      )}

      {status === 'synced' && (
        <div className="text-text-tertiary mt-1 flex items-center gap-1 font-sans text-[11px]">
          <Cloud size={12} />
          {t('profile.syncTitle')}
        </div>
      )}
    </div>
  );
}
