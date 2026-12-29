import { CloudOff, RefreshCw, AlertTriangle, Check } from 'lucide-react';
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

  // Всё хорошо — хватает одной тихой строки, карточка нужна только проблеме.
  if (status === 'synced' || status === 'syncing') {
    return (
      <p
        className="text-text-tertiary mx-4 mt-2 flex items-center gap-1.5 px-1 text-[12px]"
        data-testid="profile-sync-status"
        data-status={status}
      >
        {status === 'synced' ? (
          <Check size={13} className="text-status-good" />
        ) : (
          <RefreshCw size={13} className="text-primary animate-spin" />
        )}
        {t(status === 'synced' ? 'profile.syncSynced' : 'profile.syncSyncing')}
      </p>
    );
  }

  const icon =
    status === 'conflict' ? (
      <AlertTriangle size={15} className="text-status-warning" />
    ) : (
      <CloudOff size={15} className="text-status-danger" />
    );
  const label = t(status === 'conflict' ? 'profile.syncConflict' : 'profile.syncError');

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
    </div>
  );
}
