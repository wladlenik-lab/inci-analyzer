/**
 * Telegram Mini App auth + billing bridge to the `telegram-miniapp` Edge
 * Function. Kept separate from the WebApp wrapper (miniApp.ts) so this module
 * owns all Supabase/network concerns.
 */

import { supabase } from '../../lib/supabase';
import { getInitData, getTelegramUserId } from './miniApp';

/** Billing payloads — must match PRICE_MAP in the Edge Functions. */
export type TelegramStarsTier = 'premium_month' | 'premium_year';

export interface TelegramLoginResult {
  ok: boolean;
  error?: string;
}

export interface TelegramInvoiceResult {
  invoiceUrl?: string;
  error?: string;
}

/** Служебный адрес, который telegram-miniapp выдаёт Telegram-аккаунтам. */
const TELEGRAM_EMAIL = /^tg_(\d+)@tg\.inci-analyzer\.app$/i;

/** `tg_123@…` — внутренний адрес: показывать его человеку незачем. */
export function isTelegramServiceEmail(email: string | null | undefined): boolean {
  return TELEGRAM_EMAIL.test(email ?? '');
}

/**
 * Сохранённая сессия принадлежит другому аккаунту Telegram.
 *
 * В клиенте Telegram может быть несколько аккаунтов, а хранилище WebView у них
 * общее: второй человек открывал приложение и видел профиль первого. Вход по
 * почте внутри Telegram сюда не попадает — это осознанный выбор.
 */
export function isForeignTelegramSession(email: string | null | undefined): boolean {
  const sessionId = TELEGRAM_EMAIL.exec(email ?? '')?.[1];
  const currentId = getTelegramUserId();
  return Boolean(sessionId && currentId && sessionId !== String(currentId));
}

/**
 * Silent login: send the Mini App initData to the backend, which validates the
 * HMAC, links/creates the Supabase account (writing telegram_id) and returns a
 * session. We then install that session; the app's `onAuthStateChange` handler
 * takes over (onLogin -> hydrateFromBackend) exactly like any other sign-in.
 */
export async function telegramLogin(): Promise<TelegramLoginResult> {
  const initData = getInitData();
  if (!initData) return { ok: false, error: 'no_init_data' };

  const { data, error } = await supabase.functions.invoke('telegram-miniapp', {
    body: { action: 'auth', initData },
  });

  if (error) {
    return { ok: false, error: error.message || 'invoke_failed' };
  }
  if (!data?.access_token || !data?.refresh_token) {
    return { ok: false, error: data?.error || 'no_session' };
  }

  const { error: sessionError } = await supabase.auth.setSession({
    access_token: data.access_token as string,
    refresh_token: data.refresh_token as string,
  });
  if (sessionError) {
    return { ok: false, error: sessionError.message };
  }
  return { ok: true };
}

/**
 * Create a Telegram Stars invoice link for the given tier. The returned URL is
 * passed to `openInvoice()` (miniApp.ts). Requires a valid Mini App session.
 */
export async function createInvoice(tier: TelegramStarsTier): Promise<TelegramInvoiceResult> {
  const initData = getInitData();
  if (!initData) return { error: 'no_init_data' };

  const { data, error } = await supabase.functions.invoke('telegram-miniapp', {
    body: { action: 'invoice', initData, tier },
  });

  if (error) {
    return { error: error.message || 'invoke_failed' };
  }
  if (!data?.invoiceUrl) {
    return { error: data?.error || 'no_invoice' };
  }
  return { invoiceUrl: data.invoiceUrl as string };
}
