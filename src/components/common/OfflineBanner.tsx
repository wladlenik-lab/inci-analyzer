import { useOnlineStatus } from '../../hooks/usePWA';
import { useAppStore } from '../../store';
import { useShallow } from 'zustand/react/shallow';
import { useTranslation } from '../../i18n';

/**
 * Thin top banner shown while the browser is offline (and a brief
 * confirmation when connectivity is restored).
 *
 * Respects iOS safe areas so it doesn't slide under the notch.
 */
export function OfflineBanner() {
  const { isOnline, wasOffline } = useOnlineStatus();
  const { language } = useAppStore(useShallow((s) => ({ language: s.profile?.language ?? 'ru' })));
  const { t } = useTranslation(language);

  if (isOnline && !wasOffline) return null;

  const isReconnected = isOnline && wasOffline;

  return (
    <div
      role="status"
      aria-live="polite"
      className={[
        'fixed inset-x-0 top-0 z-[100] text-center text-xs font-medium',
        'px-3 pb-1.5 transition-colors duration-300',
        isReconnected ? 'bg-[#2E7D32] text-white' : 'bg-[#9A5B00] text-white',
      ].join(' ')}
      style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 6px)' }}
    >
      {isReconnected ? t('shell.reconnected') : t('shell.offline')}
    </div>
  );
}
