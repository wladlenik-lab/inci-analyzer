/**
 * searchHistory.ts — последние запросы строки поиска «Мэтча».
 *
 * Только локально (localStorage, как shoppingPreferences): никаких запросов на
 * сервер и никакой записи в профиль. Храним ровно то, что человек сам набрал, —
 * это не медицинские данные, а список фраз вроде «умывалка корейская».
 *
 * Правдолюбие по мелочам: в историю попадают только запросы, которые что-то
 * нашли. Пустая выдача — не успех, а повод переформулировать; хранить её значит
 * потом предлагать человеку заведомо мёртвый клик.
 */
const KEY = 'inci-match-search-history-v1';
const MAX_ENTRIES = 6;

const norm = (raw: string) => raw.trim().replace(/\s+/g, ' ').toLowerCase();

export function readSearchHistory(): string[] {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!Array.isArray(data)) return [];
    return data
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 1)
      .slice(0, MAX_ENTRIES);
  } catch {
    /* В приватном режиме хранилища может не быть. */
    return [];
  }
}

/** Записать запрос (последние — первыми). Пустую выдачу не пишем — см. шапку. */
export function rememberSearch(query: string, found: number): string[] {
  const clean = query.trim().replace(/\s+/g, ' ');
  if (!clean || found <= 0) return readSearchHistory();
  const rest = readSearchHistory().filter((q) => norm(q) !== norm(clean));
  const next = [clean, ...rest].slice(0, MAX_ENTRIES);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* История необязательна: молча живём без неё. */
  }
  return next;
}

export function clearSearchHistory(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* Нечего чистить. */
  }
}
