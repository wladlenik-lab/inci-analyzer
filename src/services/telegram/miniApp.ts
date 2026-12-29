/**
 * Telegram Mini App bridge.
 *
 * Thin, fully-typed wrapper around `window.Telegram.WebApp` (the SDK injected
 * by https://telegram.org/js/telegram-web-app.js, loaded from index.html).
 *
 * Every helper is safe to call in a normal browser: when the app is NOT running
 * inside Telegram, `isTelegramMiniApp()` is false and the helpers no-op or fall
 * back to standard web APIs (e.g. clipboard, window.open).
 */

export type TelegramInvoiceStatus = 'paid' | 'cancelled' | 'failed' | 'pending';
export type TelegramHapticStyle = 'light' | 'medium' | 'heavy' | 'rigid' | 'soft';
export type TelegramHapticNotification = 'error' | 'success' | 'warning';

export interface TelegramWebAppUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
}

interface TelegramBackButton {
  isVisible: boolean;
  show(): void;
  hide(): void;
  onClick(cb: () => void): void;
  offClick(cb: () => void): void;
}

interface TelegramHapticFeedback {
  impactOccurred(style: TelegramHapticStyle): void;
  notificationOccurred(type: TelegramHapticNotification): void;
  selectionChanged(): void;
}

export interface TelegramWebApp {
  initData: string;
  initDataUnsafe: {
    query_id?: string;
    user?: TelegramWebAppUser;
    start_param?: string;
    chat?: { id: number; type: string };
  };
  ready(): void;
  expand(): void;
  close(): void;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  openLink(url: string, options?: { try_instant_view?: boolean }): void;
  openInvoice(url: string, callback?: (status: TelegramInvoiceStatus) => void): void;
  colorScheme?: 'light' | 'dark';
  platform?: string;
  BackButton?: TelegramBackButton;
  HapticFeedback?: TelegramHapticFeedback;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

/** Raw WebApp object (may be undefined outside Telegram). */
function webApp(): TelegramWebApp | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.Telegram?.WebApp;
}

/**
 * True only when the PWA is running as a Telegram Mini App with real initData.
 * The SDK script also loads in a normal browser, where `initData` is empty, so
 * we key off initData (the presence of a validated user payload).
 */
export function isTelegramMiniApp(): boolean {
  const wa = webApp();
  if (!wa) return false;
  return Boolean(wa.initData) || Boolean(wa.initDataUnsafe?.user?.id);
}

/** Public URL of this app — used for "open in browser" / "copy link". */
export function getPublicAppUrl(): string {
  const configured =
    typeof import.meta.env !== 'undefined' ? import.meta.env.VITE_PUBLIC_APP_URL : undefined;
  if (configured) return String(configured).replace(/\/+$/, '');
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return 'https://inci-analyzer.app';
}

/** Deep link into the bot (fallback when NOT inside Telegram). Null if unset. */
export function getBotLink(startParam?: string): string | null {
  const username =
    typeof import.meta.env !== 'undefined' ? import.meta.env.VITE_TELEGRAM_BOT_USERNAME : undefined;
  if (!username) return null;
  const clean = String(username).replace(/^@/, '');
  return startParam ? `https://t.me/${clean}?start=${startParam}` : `https://t.me/${clean}`;
}

/**
 * Initialize the Mini App: signal readiness, expand to full height and paint
 * the header/background with the brand colors. Call once on app boot when
 * `isTelegramMiniApp()`.
 */
export function initTelegram(theme: 'light' | 'dark' = 'light'): void {
  const wa = webApp();
  if (!wa) return;
  try {
    wa.ready();
    wa.expand();
    const header = theme === 'dark' ? '#1E7268' : '#2A9D8F';
    const background = theme === 'dark' ? '#121816' : '#F5F5F0';
    wa.setHeaderColor?.(header);
    wa.setBackgroundColor?.(background);
  } catch {
    /* non-fatal: cosmetic only */
  }
}

/** The raw initData string to send to the backend for HMAC validation. */
export function getInitData(): string {
  return webApp()?.initData ?? '';
}

/**
 * Telegram-id того, кто открыл приложение. SDK грузится асинхронно, поэтому до
 * его прихода id читается из хэша запуска. Для решений о доступе не годится:
 * подпись проверяет только сервер.
 */
export function getTelegramUserId(): number | null {
  const fromSdk = webApp()?.initDataUnsafe?.user?.id;
  if (fromSdk) return fromSdk;
  if (typeof window === 'undefined') return null;
  try {
    const launch = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const user = new URLSearchParams(launch.get('tgWebAppData') ?? '').get('user');
    const id = user ? (JSON.parse(user) as { id?: unknown }).id : null;
    return typeof id === 'number' ? id : null;
  } catch {
    return null;
  }
}

/** `start_param` from a t.me/...?startapp= deep link (e.g. "premium"). */
export function getStartParam(): string | undefined {
  const fromTg = webApp()?.initDataUnsafe?.start_param;
  if (fromTg) return fromTg;
  // Fallback: our own ?screen= query param used by web_app buttons.
  if (typeof window !== 'undefined') {
    return new URLSearchParams(window.location.search).get('screen') ?? undefined;
  }
  return undefined;
}

/** Open a Telegram Stars invoice; resolves with the final status. */
export function openInvoice(url: string): Promise<TelegramInvoiceStatus> {
  return new Promise((resolve) => {
    const wa = webApp();
    if (!wa?.openInvoice) {
      resolve('failed');
      return;
    }
    try {
      wa.openInvoice(url, (status) => resolve(status));
    } catch {
      resolve('failed');
    }
  });
}

/** Open an external URL in the system browser (or a normal tab outside TG). */
export function openLink(url: string): void {
  const wa = webApp();
  if (wa?.openLink) {
    try {
      wa.openLink(url, { try_instant_view: false });
      return;
    } catch {
      /* fall through to window.open */
    }
  }
  if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer');
}

/** Copy text to the clipboard, with a legacy fallback. Resolves on success. */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through */
  }
  // Legacy fallback (older WebViews without async clipboard).
  try {
    if (typeof document === 'undefined') return false;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/** Success/error haptic notification (no-op outside Telegram). */
export function hapticNotify(type: TelegramHapticNotification): void {
  try {
    webApp()?.HapticFeedback?.notificationOccurred(type);
  } catch {
    /* non-fatal */
  }
}

/** Show Telegram's native BackButton and bind a handler. */
export function showBackButton(cb: () => void): void {
  const bb = webApp()?.BackButton;
  if (!bb) return;
  try {
    bb.show();
    bb.onClick(cb);
  } catch {
    /* non-fatal */
  }
}

/** Hide Telegram's native BackButton and unbind a handler. */
export function hideBackButton(cb: () => void): void {
  const bb = webApp()?.BackButton;
  if (!bb) return;
  try {
    bb.offClick(cb);
    bb.hide();
  } catch {
    /* non-fatal */
  }
}
