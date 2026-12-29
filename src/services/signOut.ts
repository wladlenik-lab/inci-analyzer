import { supabase } from '../lib/supabase';
import { getTelegramUserId } from './telegram/miniApp';

/**
 * «Человек вышел сам» — в отличие от истёкшей сессии. Отметка лежит в
 * localStorage, потому что ответ нужен и другим вкладкам.
 */
const MARKER = 'inci-signed-out';

/**
 * Отказ от тихого входа — свой у каждого аккаунта Telegram: хранилище у них на
 * одном телефоне общее, и выход одного не должен закрывать вход другому.
 */
const telegramKey = (): string | null => {
  const id = getTelegramUserId();
  return id === null ? null : `${MARKER}-tg-${id}`;
};

/** Хранилище бывает закрыто (приватный режим) — тогда отметок просто нет. */
function withStorage<T>(action: (storage: Storage) => T, fallback: T): T {
  try {
    return action(localStorage);
  } catch {
    return fallback;
  }
}

export function isSignedOutByUser(): boolean {
  return withStorage((storage) => storage.getItem(MARKER) !== null, false);
}

/**
 * Без этой проверки Telegram тут же впускал вышедшего обратно, а после удаления
 * аккаунта молча заводил новый.
 */
export function isTelegramLoginDeclined(): boolean {
  const key = telegramKey();
  return key !== null && withStorage((storage) => storage.getItem(key) !== null, false);
}

export function clearSignOutMarker(): void {
  const key = telegramKey();
  withStorage((storage) => {
    storage.removeItem(MARKER);
    if (key) storage.removeItem(key);
  }, undefined);
}

/**
 * Выход по просьбе человека. Без сети supabase-js возвращает ошибку и ОСТАВЛЯЕТ
 * сессию на устройстве: экран говорил «вы вышли», а следующий запуск впускал
 * обратно. Поэтому свою копию сессии убираем в любом случае.
 */
export async function signOutByUser(): Promise<void> {
  const key = telegramKey();
  withStorage((storage) => {
    storage.setItem(MARKER, '1');
    if (key) storage.setItem(key, '1');
  }, undefined);

  const failed = await supabase.auth.signOut({ scope: 'global' }).then(
    (result) => Boolean(result?.error),
    () => true,
  );
  if (!failed) return;
  withStorage((storage) => {
    for (const name of Object.keys(storage)) {
      if (/^sb-.+-auth-token/.test(name)) storage.removeItem(name);
    }
  }, undefined);
  // Сессии уже нет, поэтому сеть не нужна: этот вызов лишь сообщает о выходе
  // другим вкладкам, иначе они запишут стёртый профиль обратно.
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
}
