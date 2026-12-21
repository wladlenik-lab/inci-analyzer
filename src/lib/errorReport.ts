/**
 * Границы одной записи `error_logs` и сборка строки журнала.
 *
 * Проклик безопасности 15.10.2026: политика INSERT на эту таблицу разрешена и
 * анонимам — так задумано, падение гостя тоже должно быть видно владельцу. Но
 * ни предела на размер, ни предела на частоту не было: один анонимный запрос
 * принял строку по 50 000 символов в каждое из пяти полей (HTTP 201) и 30 таких
 * строк подряд. То есть любой желающий мог раздуть таблицу и забить новую
 * вкладку «Ошибки» мусором, а настоящие падения перестали бы влезать в выборку.
 *
 * Закрываем с двух сторон, и обе должны называть одни и те же числа:
 *  • CHECK-ограничения в БД (миграция 20261015000001) держат предел для ЛЮБОГО
 *    источника — не только этого клиента;
 *  • этот модуль усекать легитимный стек ДО отправки: иначе реальное падение
 *    с длинным стеком просто было бы отклонено базой и пропало бы.
 */

export const ERROR_FIELD_LIMITS = {
  message: 2000,
  stack: 4000,
  component_stack: 2000,
  url: 500,
  user_agent: 300,
} as const;

export type ErrorLogField = keyof typeof ERROR_FIELD_LIMITS;

/** Усечение по лимиту поля с явной меткой обрезки (чтобы админ видел факт). */
export function clampField(field: ErrorLogField, value: string | null | undefined): string {
  const limit = ERROR_FIELD_LIMITS[field];
  const text = (value ?? '').toString().trim();
  if (text.length <= limit) return text;
  const marker = '…[clipped]';
  return text.slice(0, Math.max(0, limit - marker.length)) + marker;
}

export interface ErrorLogInput {
  message: string;
  stack?: string | null;
  componentStack?: string | null;
  url?: string | null;
  userAgent?: string | null;
}

/**
 * SEC-07: из URL убираем query и hash ДО отправки. В фрагменте живут
 * `#tgWebAppData=…` (подпись Telegram-сессии) и `#access_token=…` (JWT после
 * magiclink) — в журнале крашей им не место. Остаются origin + pathname.
 */
export function sanitizeErrorUrl(href: string | null | undefined): string {
  const raw = (href ?? '').toString().trim();
  if (!raw) return '';
  try {
    const u = new URL(raw);
    return `${u.origin}${u.pathname}`;
  } catch {
    // Не абсолютный URL (тесты/SSR) — режем разделители вручную.
    return raw.split('#')[0].split('?')[0];
  }
}

/**
 * Лимит отправок на сессию страницы: краш-луп (падений подряд) не должен
 * забивать журнал и free-tier БД. Счётчик живёт в модуле и обнуляется при
 * перезагрузке страницы — новая сессия, новый лимит.
 */
export const MAX_ERROR_REPORTS_PER_SESSION = 5;
let sentThisSession = 0;

/** Спишет одну отправку из лимита; false — лимит исчерпан, не отправлять. */
export function consumeErrorReportQuota(): boolean {
  if (sentThisSession >= MAX_ERROR_REPORTS_PER_SESSION) return false;
  sentThisSession++;
  return true;
}

/** Только для тестов: обнуляет счётчик сессии. */
export function resetErrorReportQuota(): void {
  sentThisSession = 0;
}

/**
 * Тело INSERT в `error_logs`. Пустое message — не запись: база его тоже не
 * принимает (CHECK), а смысл строки журнала без текста нулевой.
 */
export function buildErrorLogRow(input: ErrorLogInput): Record<ErrorLogField, string> | null {
  const message = clampField('message', input.message);
  if (!message) return null;
  return {
    message,
    stack: clampField('stack', input.stack),
    component_stack: clampField('component_stack', input.componentStack),
    url: clampField('url', sanitizeErrorUrl(input.url)),
    user_agent: clampField('user_agent', input.userAgent),
  };
}
