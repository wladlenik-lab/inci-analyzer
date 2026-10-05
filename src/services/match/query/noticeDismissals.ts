/**
 * noticeDismissals.ts — «не показывать снова» для пояснений в поиске «Мэтча».
 *
 * Пояснение «мы сняли фильтр X, чтобы не оставлять вас с пустым экраном» обязано
 * быть видимым, пока человек его не прочитал. Но на пятом повторе оно уже шум,
 * который толкает пользователя закрыть экран. Поэтому снимать можно ТОЛЬКО
 * конкретное сообщение о конкретном состоянии: новый запрос с другим набором
 * снятых фильтров получит своё пояснение заново.
 *
 * Никогда не прячем: предупреждения о безопасности (аллергии, беременность) и
 * сообщения о том, что часть запроса мы не поняли, — они меняют доверие к
 * ответу, а не просто мозолят глаз.
 *
 * sessionStorage, а не localStorage: молчание «на всю жизнь» из закрытой
 * вкладки вернуться обратно не должно.
 */
const KEY = 'inci-match-notices-v1';
const MAX_KEPT = 24;

/**
 * Пока снятие фильтра — единственный тип пояснений, который вообще можно
 * прятать. Сообщения о неразобранной части запроса и о безопасности сюда
 * добавлять нельзя.
 */
export type NoticeKind = 'relaxed';

export function noticeSignature(kind: NoticeKind, parts: string[]): string {
  // Это МНОЖЕСТВО снятых фильтров, а не список: порядок и повторы не должны
  // превращаться в «новое» пояснение, которое человек уже один раз закрыл.
  const body = [...new Set(parts.map((p) => p.trim()).filter(Boolean))].sort().join(',');
  return `${kind}:${body}`.slice(0, 120);
}

function readAll(): string[] {
  try {
    const data = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
    return Array.isArray(data) ? data.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Список скрытых подписей; пустой, если хранилище недоступно (приватный режим). */
export function hiddenNotices(): string[] {
  return readAll();
}

export function hideNotice(signature: string): string[] {
  const next = [signature, ...readAll().filter((x) => x !== signature)].slice(0, MAX_KEPT);
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* Без хранилища пояснение просто останется видимым — это безопасный отказ. */
  }
  return next;
}
