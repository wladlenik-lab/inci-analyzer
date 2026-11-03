/**
 * Разбор ошибок Supabase Auth в человеческий текст.
 *
 * Причина появления файла (проклик 15.10.2026): и регистрация, и вход падали в
 * один безликий тост «Ошибка регистрации»/«Ошибка входа». Пользователь видел
 * 429 «email rate limit exceeded», «User already registered», «Invalid
 * credentials», отсутствие сети — и везде одну и ту же формулировку без ответа
 * «что делать». Вторая половина той же истории: при включённом подтверждении
 * email `signUp` возвращает `session === null`, и прежний код считал это
 * ошибкой — то есть успешная регистрация выглядела как провал.
 *
 * Supabase отдаёт текст на английском и без стабильных кодов ошибок (в `error`
 * приходит или `code`, или `error_code`, или голый message), поэтому классифик
 * смотрит на все три поля и на русском не зависит от версии GoTrue.
 */

export type AuthErrorKind =
  | 'emailTaken'
  | 'emailNotConfirmed'
  | 'invalidCredentials'
  | 'rateLimited'
  | 'weakPassword'
  | 'invalidEmail'
  | 'offline'
  | 'server'
  | 'unknown';

/** Ключ i18n для класса ошибки — экран подставляет свой язык. */
export const AUTH_ERROR_KEYS: Record<AuthErrorKind, string> = {
  emailTaken: 'auth.errEmailTaken',
  emailNotConfirmed: 'auth.errEmailNotConfirmed',
  invalidCredentials: 'auth.errInvalidCredentials',
  rateLimited: 'auth.errRateLimited',
  weakPassword: 'auth.errWeakPassword',
  invalidEmail: 'auth.errInvalidEmail',
  offline: 'auth.errOffline',
  server: 'auth.errServer',
  // Нейтральная формулировка: тот же ключ служит и при входе, и при регистрации,
  // поэтому «Ошибка регистрации» внутри поля «Вход» была бы второй правдой.
  unknown: 'auth.errUnknown',
};

/** Ошибки, после которых повторять попытку бессмысленно — нужен другой шаг. */
export const AUTH_ERROR_IS_FINAL: Record<AuthErrorKind, boolean> = {
  emailTaken: true,
  emailNotConfirmed: true,
  invalidCredentials: false,
  rateLimited: true,
  weakPassword: false,
  invalidEmail: false,
  offline: true,
  server: true,
  unknown: false,
};

/**
 * `error` из supabase-js (`{ message, code, error_code, status, name }`) или
 * сетевое исключение TypeError ('Failed to fetch'). Порядок проверок важен:
 * 'already registered' содержит слово 'registered', а не 'confirm', поэтому
 * не конфликтует с emailNotConfirmed.
 */
export function classifyAuthError(error: unknown): AuthErrorKind {
  const e = (error ?? {}) as {
    message?: string;
    code?: string;
    error_code?: string;
    status?: number;
    name?: string;
  };
  const haystack = `${e.error_code ?? ''} ${e.code ?? ''} ${e.message ?? ''}`.toLowerCase();

  // Сеть: supabase-js бросает TypeError('Failed to fetch') без message-кода.
  if (
    e.name === 'TypeError' ||
    /failed to fetch|networkerror|network request failed|err_.?internet/.test(haystack)
  ) {
    return 'offline';
  }

  if (/rate ?limit|over_email_send|too many requests|429/.test(haystack)) return 'rateLimited';
  if (/already registered|already exists|user already|sign up not allowed/.test(haystack)) {
    return 'emailTaken';
  }
  if (/not confirmed|confirm.*email|email_confirm|verification required/.test(haystack)) {
    return 'emailNotConfirmed';
  }
  if (/invalid login credentials|invalid credentials|wrong password/.test(haystack)) {
    return 'invalidCredentials';
  }
  if (/invalid email|invalid email address|email address is invalid/.test(haystack)) {
    return 'invalidEmail';
  }
  if (
    /password should be|weak password|should contain|pwned|have been compromised/.test(haystack)
  ) {
    return 'weakPassword';
  }
  // 5xx и «база недоступна» — серверная сторона, от пользователя не зависит.
  if (typeof e.status === 'number' && e.status >= 500) return 'server';
  if (/service unavailable|timeout|db connection|50\d/.test(haystack)) return 'server';
  return 'unknown';
}

/** Сообщение GoTrue, если оно человеческое и может что-то добавить к шаблону. */
export function authServerHint(error: unknown): string | null {
  const msg = (error as { message?: string } | null)?.message?.trim();
  if (!msg) return null;
  // Не тащим в UI технические строки про fetch и коды состояний.
  if (/failed to fetch|networkerror|json parse|unexpected/i.test(msg)) return null;
  return msg.length > 120 ? `${msg.slice(0, 117)}…` : msg;
}
