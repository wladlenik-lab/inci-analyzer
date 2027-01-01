import { useEffect, useRef } from 'react';
import { useBackHandler } from './useBackHandler';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/** Открытые диалоги по порядку: клавиши слушает только верхний. */
const openDialogs: symbol[] = [];

/**
 * Shared accessibility hook for modal dialogs and bottom sheets:
 * - Closes on Escape and on the system "back" (Telegram, Android gesture)
 * - Moves focus into the dialog on open
 * - Traps Tab / Shift+Tab within focusable descendants
 * - Restores focus to the triggering element on close
 */
export function useDialogA11y<T extends HTMLElement = HTMLDivElement>(
  active: boolean,
  onClose: () => void,
) {
  const containerRef = useRef<T | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useBackHandler(active, onClose);

  useEffect(() => {
    if (!active) return;

    const self = Symbol('dialog');
    openDialogs.push(self);

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusFirst = () => {
      const el = containerRef.current;
      if (!el) return;
      const focusable = el.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (focusable.length > 0) {
        // Prefer an explicit autofocus element if present
        const auto = Array.from(focusable).find((node) => node.hasAttribute('autofocus'));
        (auto ?? focusable[0]).focus();
      } else {
        el.focus();
      }
    };

    // Defer slightly so AnimatePresence / Framer Motion mounts children first
    const raf = requestAnimationFrame(focusFirst);

    const onKeyDown = (event: KeyboardEvent) => {
      // Диалог поверх диалога: без этого Escape закрывал бы оба разом.
      if (openDialogs.at(-1) !== self) return;
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const el = containerRef.current;
      if (!el) return;
      const focusable = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (node) => node.offsetParent !== null || node.getClientRects().length > 0,
      );
      if (focusable.length === 0) {
        event.preventDefault();
        el.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const activeEl = document.activeElement as HTMLElement | null;
      if (event.shiftKey) {
        if (!activeEl || activeEl === first || !el.contains(activeEl)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!activeEl || activeEl === last || !el.contains(activeEl)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      openDialogs.splice(openDialogs.indexOf(self), 1);
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, [active]);

  return containerRef;
}
