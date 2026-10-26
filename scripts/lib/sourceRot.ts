/**
 * Классификатор «почему страницу не удалось перечитать».
 *
 * Для недельного гейта провенанса (`qa-add-source.ts --verify`) это два разных
 * факта:
 *  - «ссылка сгнила» (404/410/сдвинувшийся адрес) — утверждение «источник
 *    подтверждает состав» стало ложным, гейт обязан покраснеть;
 *  - «страница есть, но машину не пускают» (403/429/503, WAF-челлендж) —
 *    источник никуда не делся, но машинная сверка невозможна. Это тот же
 *    класс, что и витрины из дефекта D-25 (goldapple 403): состояние честно
 *    показывается отдельной строкой, а не прячется под красным флагом и не
 *    удаляется из реестра молча.
 */

export type SourceReach = 'verified' | 'blocked' | 'dead' | 'network-error';

/** Статусы, которые означают «доступ есть, но не для бота». */
const BLOCKED_STATUSES = new Set([401, 403, 405, 429, 503]);

/** Признаки WAF/JS-челленджа в теле ответа (когда статус веб-файервол не отдал). */
const CHALLENGE_MARKERS = [
  'azure waf',
  'cf-browser-verification',
  'checking your browser',
  'just a moment',
  'attention required',
  'captcha',
  'access denied',
];

export function classifySourceReach(status: number | null, body = ''): SourceReach {
  if (status === null || status === 0) return 'network-error';
  if (status >= 200 && status < 300) {
    return CHALLENGE_MARKERS.some((marker) => body.toLowerCase().includes(marker))
      ? 'blocked'
      : 'verified';
  }
  if (BLOCKED_STATUSES.has(status)) return 'blocked';
  if (status === 404 || status === 410 || status === 301 || status === 302) return 'dead';
  return status >= 500 ? 'blocked' : 'dead';
}

/**
 * Читает страницу и возвращает (код, тело). Тело нужно, чтобы поймать
 * челлендж, который веб-файрволы отдают с кодом 200.
 */
export async function fetchPage(
  url: string,
  userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36',
): Promise<{ status: number | null; body: string }> {
  try {
    const response = await fetch(url, { headers: { 'user-agent': userAgent } });
    const body = await response.text();
    return { status: response.status, body };
  } catch {
    return { status: null, body: '' };
  }
}

/** Формулировка для лога: почему запись не удалось сверить машинно. */
export function describeReach(reach: SourceReach, status: number | null): string {
  if (reach === 'blocked') {
    return `страница закрыта от машины (HTTP ${status ?? '?'} — WAF/челлендж): источник жив, но перечитать его нечем`;
  }
  if (reach === 'dead') return `ссылка не отвечает как страница средства (HTTP ${status ?? '?'})`;
  return 'страница недоступна (сеть/таймаут)';
}
