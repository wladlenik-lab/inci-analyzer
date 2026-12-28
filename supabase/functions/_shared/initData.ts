/**
 * Проверка initData мини-приложения Telegram.
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 *
 * Чистый модуль без Deno-импортов: тот же код проверяется в Vitest.
 */

export interface TelegramInitUser {
  id: number;
  first_name?: string;
  username?: string;
}

export type InitDataResult =
  | { ok: true; user: TelegramInitUser }
  | { ok: false; error: string };

/** initData создаётся при открытии приложения; сутки — потолок для повтора подписи. */
export const INIT_DATA_MAX_AGE_SECONDS = 86400;
/**
 * Часы Telegram и сервера расходятся на секунды. Без допуска только что
 * открытое приложение получало «initData expired» и человек не мог войти.
 */
export const INIT_DATA_CLOCK_SKEW_SECONDS = 60;

const encoder = new TextEncoder();

async function hmac(key: Uint8Array, message: string): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message)));
}

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Сравнение за постоянное время: обычное `===` выдаёт первый несовпавший символ. */
export function constantTimeEqual(a: string, b: string): boolean {
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left[i] ^ right[i];
  return diff === 0;
}

export async function signInitData(params: URLSearchParams, botToken: string): Promise<string> {
  const dataCheckString = [...params.entries()]
    .filter(([key]) => key !== 'hash')
    .map(([key, value]) => `${key}=${value}`)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .join('\n');
  const secret = await hmac(encoder.encode('WebAppData'), botToken);
  return toHex(await hmac(secret, dataCheckString));
}

export async function validateInitData(
  initData: string,
  botToken: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<InitDataResult> {
  if (!initData) return { ok: false, error: 'Missing initData' };
  if (initData.length > 8192) return { ok: false, error: 'initData too long' };

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return { ok: false, error: 'Missing hash' };
  if (!constantTimeEqual(await signInitData(params, botToken), hash.toLowerCase())) {
    return { ok: false, error: 'Invalid initData signature' };
  }

  const authDate = Number(params.get('auth_date') ?? NaN);
  const age = nowSeconds - authDate;
  if (
    !Number.isInteger(authDate) ||
    age < -INIT_DATA_CLOCK_SKEW_SECONDS ||
    age > INIT_DATA_MAX_AGE_SECONDS
  ) {
    return { ok: false, error: 'initData expired' };
  }

  let user: TelegramInitUser;
  try {
    user = JSON.parse(params.get('user') ?? '');
  } catch {
    return { ok: false, error: 'Malformed user payload' };
  }
  if (!user || !Number.isSafeInteger(user.id) || user.id <= 0) {
    return { ok: false, error: 'Invalid user id' };
  }
  return { ok: true, user };
}
