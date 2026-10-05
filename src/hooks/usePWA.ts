import { useState, useEffect } from 'react';
import { isTelegramMiniApp } from '../services/telegram';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

declare global {
  interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent;
    appinstalled: Event;
  }
}

interface PWAState {
  isStandalone: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isMobile: boolean;
  /** Running as a Telegram Mini App — install prompts are suppressed here. */
  isTelegram: boolean;
  canInstall: boolean;
  deferredPrompt: BeforeInstallPromptEvent | null;
}

export function usePWA(): PWAState & { install: () => Promise<void> } {
  const [state, setState] = useState<PWAState>({
    isStandalone: false,
    isIOS: false,
    isAndroid: false,
    isMobile: false,
    isTelegram: false,
    canInstall: false,
    deferredPrompt: null,
  });

  useEffect(() => {
    // Detect platform
    const userAgent = window.navigator.userAgent.toLowerCase();

    const isIOSDevice = () => {
      return (
        /iphone|ipad|ipod/.test(userAgent) ||
        (userAgent.includes('mac') && 'ontouchend' in document)
      );
    };

    const isAndroidDevice = () => {
      return /android/.test(userAgent);
    };

    const isMobileDevice = () => {
      return /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/.test(userAgent);
    };

    const isInStandaloneMode = () => {
      return (
        window.matchMedia('(display-mode: standalone)').matches ||
        // iOS Safari specific detection
        ('standalone' in window.navigator &&
          (window.navigator as { standalone?: boolean }).standalone === true) ||
        // Android Trusted Web Activity
        document.referrer.includes('android-app://')
      );
    };

    // Inside Telegram the app is already "installed" (it is a Mini App), so we
    // never surface an install prompt there.
    const inTelegram = isTelegramMiniApp();

    setState((prev) => ({
      ...prev,
      isStandalone: isInStandaloneMode(),
      isIOS: isIOSDevice(),
      isAndroid: isAndroidDevice(),
      isMobile: isMobileDevice(),
      isTelegram: inTelegram,
    }));

    // Listen for beforeinstallprompt event (Android/Chrome)
    const handleBeforeInstallPrompt = (e: BeforeInstallPromptEvent) => {
      // Prevent the mini-infobar from appearing on mobile
      e.preventDefault();
      // Never offer "install" inside Telegram — the Mini App is the entry point.
      if (inTelegram) return;
      // Store the event for later use
      setState((prev) => ({
        ...prev,
        deferredPrompt: e,
        canInstall: true,
      }));
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // Listen for appinstalled event
    const handleAppInstalled = () => {
      setState((prev) => ({
        ...prev,
        deferredPrompt: null,
        canInstall: false,
        isStandalone: true,
      }));
    };

    window.addEventListener('appinstalled', handleAppInstalled);

    // Listen for display-mode changes
    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      setState((prev) => ({
        ...prev,
        isStandalone: e.matches,
      }));
    };

    mediaQuery.addEventListener('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mediaQuery.removeEventListener('change', handleDisplayModeChange);
    };
  }, []);

  const install = async (): Promise<void> => {
    // No install flow inside Telegram — it is already a Mini App.
    if (state.isTelegram) return;
    if (!state.deferredPrompt) {
      // iOS - show instructions via UI component instead of alert
      // TODO: Replace with proper UI component (Toast/Modal)
      if (state.isIOS) {
        // Instructions could be shown via app state or UI callback
      }
      return;
    }

    // Show the install prompt
    state.deferredPrompt.prompt();

    // Wait for the user to respond to the prompt
    await state.deferredPrompt.userChoice;

    // Log could be added here for analytics if needed

    // Clear the deferred prompt
    setState((prev) => ({
      ...prev,
      deferredPrompt: null,
      canInstall: false,
    }));
  };

  return { ...state, install };
}

/**
 * Tracks online/offline state. Primary signal is the window `online`/`offline`
 * events; because those can be missed on mobile when the tab is backgrounded
 * (iOS/Android throttle event delivery), we also re-read the authoritative
 * `navigator.onLine` whenever the app regains visibility or focus — the same
 * "user came back" moment at which a stale banner would otherwise linger.
 * Note `navigator.onLine` only reports whether a network adapter is up (not true
 * reachability); it is the best browser-standard signal without polling a server.
 */
export function useOnlineStatus(): { isOnline: boolean; wasOffline: boolean } {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [wasOffline, setWasOffline] = useState(false);

  useEffect(() => {
    const apply = (online: boolean) => {
      setIsOnline(online);
      if (!online) setWasOffline(true);
    };
    // Instant, primary signal.
    const handleOnline = () => apply(true);
    const handleOffline = () => apply(false);
    // Safety net for missed events: re-sync from navigator.onLine when the app
    // becomes visible again or regains focus.
    const reSync = () => apply(navigator.onLine);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') reSync();
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', reSync);
    window.addEventListener('pageshow', reSync);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', reSync);
      window.removeEventListener('pageshow', reSync);
    };
  }, []);

  // Clear the "was offline" flag a few seconds after coming back.
  useEffect(() => {
    if (!isOnline || !wasOffline) return;
    const t = setTimeout(() => setWasOffline(false), 4000);
    return () => clearTimeout(t);
  }, [isOnline, wasOffline]);

  return { isOnline, wasOffline };
}
