import { useEffect, useState, useCallback } from 'react';

/** Панель с подсказками ввода ниже этого порога: сама по себе она не клавиатура. */
const KEYBOARD_MIN_HEIGHT = 120;

const NOT_TEXT = new Set(['button', 'checkbox', 'color', 'file', 'radio', 'range', 'submit']);

function isTextField(element: Element | null): boolean {
  if (element instanceof HTMLInputElement) return !NOT_TEXT.has(element.type);
  return (
    element instanceof HTMLTextAreaElement ||
    (element instanceof HTMLElement && element.isContentEditable === true)
  );
}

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
    const ios = /iphone|ipad|ipod/.test(navigator.userAgent.toLowerCase());
    setIsIOS(ios);

    /**
     * Клавиатура открыта, если поле ввода в фокусе И экран правда стал ниже.
     * Раньше хватало одного касания поля: если поле исчезало вместе с экраном,
     * `focusout` не приходил, и нижнее меню пропадало до смены раздела. На
     * Android высота окна меняется сама, поэтому сравниваем и с полной высотой.
     */
    let fullHeight = window.innerHeight;
    let fullWidth = window.innerWidth;
    const measure = () => {
      if (window.innerWidth !== fullWidth) {
        fullWidth = window.innerWidth;
        fullHeight = window.innerHeight;
      }
      fullHeight = Math.max(fullHeight, window.innerHeight);
      const covered = window.visualViewport
        ? Math.max(0, window.innerHeight - window.visualViewport.height)
        : 0;
      const visible =
        isTextField(document.activeElement) &&
        Math.max(covered, fullHeight - window.innerHeight) > KEYBOARD_MIN_HEIGHT;
      setIsKeyboardVisible(visible);
      setKeyboardHeight(visible && ios ? covered : 0);
    };

    // Фокус приходит раньше, чем клавиатура выезжает, а уходит позже.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const measureLater = () => {
      clearTimeout(timer);
      timer = setTimeout(measure, 100);
    };

    const viewport = window.visualViewport;
    viewport?.addEventListener('resize', measure);
    window.addEventListener('resize', measure);
    document.addEventListener('focusin', measureLater);
    document.addEventListener('focusout', measureLater);
    return () => {
      clearTimeout(timer);
      viewport?.removeEventListener('resize', measure);
      window.removeEventListener('resize', measure);
      document.removeEventListener('focusin', measureLater);
      document.removeEventListener('focusout', measureLater);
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
