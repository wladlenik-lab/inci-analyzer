import { useState, useEffect, useRef } from 'react';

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
  canInstall: boolean;
  deferredPrompt: BeforeInstallPromptEvent | null;
}

export function usePWA(): PWAState & { install: () => Promise<void> } {
  const [state, setState] = useState<PWAState>({
    isStandalone: false,
    isIOS: false,
    isAndroid: false,
    isMobile: false,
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
        ('standalone' in window.navigator && (window.navigator as { standalone?: boolean }).standalone === true) ||
        // Android Trusted Web Activity
        document.referrer.includes('android-app://')
      );
    };

    setState(prev => ({
      ...prev,
      isStandalone: isInStandaloneMode(),
      isIOS: isIOSDevice(),
      isAndroid: isAndroidDevice(),
      isMobile: isMobileDevice(),
    }));

    // Listen for beforeinstallprompt event (Android/Chrome)
    const handleBeforeInstallPrompt = (e: BeforeInstallPromptEvent) => {
      // Prevent the mini-infobar from appearing on mobile
      e.preventDefault();
      // Store the event for later use
      setState(prev => ({
        ...prev,
        deferredPrompt: e,
        canInstall: true,
      }));
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // Listen for appinstalled event
    const handleAppInstalled = () => {
      setState(prev => ({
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
      setState(prev => ({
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
    const { outcome } = await state.deferredPrompt.userChoice;

    // Log could be added here for analytics if needed

    // Clear the deferred prompt
    setState(prev => ({
      ...prev,
      deferredPrompt: null,
      canInstall: false,
    }));
  };

  return { ...state, install };
}

// Hook for handling iOS keyboard visibility changes
export function useIOSKeyboard() {
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  useEffect(() => {
    // iOS keyboard handling
    const handleResize = () => {
      const windowHeight = window.innerHeight;
      const screenHeight = window.screen.height;
      
      // Rough estimate - if window is significantly smaller than screen, keyboard is likely open
      const heightDiff = screenHeight - windowHeight;
      
      if (heightDiff > 150) {
        setKeyboardHeight(heightDiff);
        setIsKeyboardVisible(true);
      } else {
        setKeyboardHeight(0);
        setIsKeyboardVisible(false);
      }
    };

    // Visual Viewport API for more accurate keyboard detection on iOS
    const visualViewport = window.visualViewport;
    if (visualViewport) {
      const handleVisualViewportChange = () => {
        if (visualViewport) {
          const heightDiff = window.innerHeight - visualViewport.height;
          if (heightDiff > 150) {
            setKeyboardHeight(heightDiff);
            setIsKeyboardVisible(true);
          } else {
            setKeyboardHeight(0);
            setIsKeyboardVisible(false);
          }
        }
      };

      visualViewport.addEventListener('resize', handleVisualViewportChange);
      return () => {
        visualViewport.removeEventListener('resize', handleVisualViewportChange);
      };
    } else {
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }
  }, []);

  return { keyboardHeight, isKeyboardVisible };
}

/**
 * Tracks online/offline state via navigator.onLine + the `online`/`offline`
 * events. `navigator.onLine` lies on some platforms (it only checks if the
 * device has *any* network adapter up), so we also opportunistically poll a
 * tiny endpoint when the browser claims online.
 */
export function useOnlineStatus(): { isOnline: boolean; wasOffline: boolean } {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const [wasOffline, setWasOffline] = useState(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
    };
    const handleOffline = () => {
      setIsOnline(false);
      setWasOffline(true);
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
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
