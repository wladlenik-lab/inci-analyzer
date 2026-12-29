/**
 * Карточка разбора внутри ссылки «Поделиться»: у гостя нет записи на сервере, и
 * получатель видит то, что приехало в `?p=`. Кодирование и чтение живут рядом:
 * раньше они разошлись, и вместо «Сыворотка» открывались кракозябры.
 */
export interface SharePreview {
  id: string;
  title: string;
  /** null — балл не публиковался (низкое распознавание, ENG-03). */
  score: number | null;
  withheld: boolean;
  date: string;
}

export function encodeSharePreview(preview: SharePreview): string {
  const bytes = new TextEncoder().encode(JSON.stringify(preview));
  return encodeURIComponent(btoa(String.fromCharCode(...bytes)));
}

/** `value` — параметр `p`, уже прочитанный через URLSearchParams. */
export function decodeSharePreview(value: string | null): SharePreview | null {
  if (!value) return null;
  try {
    // В ссылках, разосланных раньше, «+» не экранирован и превратился в пробел.
    const binary = atob(value.replace(/ /g, '+'));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const data = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    // Ссылку может собрать кто угодно, поэтому берём только ожидаемое.
    if (typeof data.title !== 'string' || !data.title.trim()) return null;
    const withheld = data.withheld === true;
    const score =
      !withheld && typeof data.score === 'number' && data.score >= 0 && data.score <= 10
        ? Math.round(data.score * 10) / 10
        : null;
    return {
      id: typeof data.id === 'string' ? data.id : '',
      title: data.title.slice(0, 120),
      score,
      withheld: score === null,
      date: typeof data.date === 'string' ? data.date : '',
    };
  } catch {
    return null;
  }
}
