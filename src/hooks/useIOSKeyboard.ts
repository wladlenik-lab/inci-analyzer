import { useEffect, useState, useCallback } from 'react';

/**
 * Hook for handling iOS keyboard and viewport issues
 * - Detects if running on iOS
 * - Adjusts for keyboard appearance
 * - Handles visualViewport changes
 */
export function useIOSKeyboard() {
  const [isIOS, setIsIOS] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  useEffect(() => {
    // Detect iOS
    const userAgent = navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIOSDevice);

    if (!isIOSDevice) return;

    // Handle visual viewport changes (iOS keyboard)
    const handleResize = () => {
      const vv = window.visualViewport;
      if (!vv) return;

      const windowHeight = window.innerHeight;
      const viewportHeight = vv.height;
      const heightDiff = windowHeight - viewportHeight;

      // If difference is significant, keyboard is likely visible
      const isVisible = heightDiff > 100;
      setIsKeyboardVisible(isVisible);
      setKeyboardHeight(isVisible ? heightDiff : 0);
    };

    // Handle focus/blur for inputs
    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
        setIsKeyboardVisible(true);
        // Small delay to let keyboard animate
        setTimeout(handleResize, 100);
      }
    };

    const handleFocusOut = () => {
      setIsKeyboardVisible(false);
      setKeyboardHeight(0);
    };

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', handleResize);
    }

    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);

    return () => {
      if (vv) {
        vv.removeEventListener('resize', handleResize);
      }
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  // Scroll element into view when keyboard appears
  const scrollIntoView = useCallback(
    (element: HTMLElement | null) => {
      if (!element || !isIOS || !isKeyboardVisible) return;

      setTimeout(() => {
        const rect = element.getBoundingClientRect();
        const vv = window.visualViewport;
        const viewportHeight = vv?.height || window.innerHeight;

        // If element is below visible area, scroll it up
        if (rect.bottom > viewportHeight - 20) {
          const scrollAmount = rect.bottom - viewportHeight + 100;
          window.scrollBy({ top: scrollAmount, behavior: 'smooth' });
        }
      }, 300); // iOS keyboard animation duration
    },
    [isIOS, isKeyboardVisible],
  );

  /**
   * Принудительный сброс состояния клавиатуры. Вызывается при смене
   * маршрута: если фокус потерялся при размонтировании экрана без focusout,
   * «залипший» isKeyboardVisible прятал бы таб-бар на следующей странице.
   */
  const resetKeyboard = useCallback(() => {
    setIsKeyboardVisible(false);
    setKeyboardHeight(0);
  }, []);

  return {
    isIOS,
    keyboardHeight,
    isKeyboardVisible,
    scrollIntoView,
    resetKeyboard,
  };
}

/**
 * Hook for safe area insets (notch, home indicator)
 */
export function useSafeArea() {
  const [insets, setInsets] = useState({
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
  });

  useEffect(() => {
    const updateInsets = () => {
      // Check for CSS env support
      const safeAreaTop =
        getComputedStyle(document.documentElement).getPropertyValue('--sat') || '0px';
      const safeAreaBottom =
        getComputedStyle(document.documentElement).getPropertyValue('--sab') || '0px';

      // Parse pixel values
      const parsePx = (val: string) => parseInt(val.replace('px', ''), 10) || 0;

      setInsets({
        top:
          parsePx(safeAreaTop) || (window.screen as unknown as { availTop?: number }).availTop || 0,
        bottom: parsePx(safeAreaBottom),
        left: 0,
        right: 0,
      });
    };

    updateInsets();
    window.addEventListener('resize', updateInsets);
    window.addEventListener('orientationchange', updateInsets);

    return () => {
      window.removeEventListener('resize', updateInsets);
      window.removeEventListener('orientationchange', updateInsets);
    };
  }, []);

  return insets;
}
