import { supabase } from '../lib/supabase';

/**
 * «Человек вышел сам» — в отличие от истёкшей сессии. Отметка лежит в
 * localStorage, потому что ответ нужен и другим вкладкам, и следующему запуску:
 * иначе Telegram тут же впускал вышедшего обратно, а после удаления аккаунта
 * молча заводил новый.
 */
const MARKER = 'inci-signed-out';

export function isSignedOutByUser(): boolean {
  try {
    return localStorage.getItem(MARKER) !== null;
  } catch {
    return false;
  }
}

export function clearSignOutMarker(): void {
  try {
    localStorage.removeItem(MARKER);
  } catch {
    // Хранилище закрыто — отметки там и не было.
  }
}

/**
 * Выход по просьбе человека. Без сети supabase-js возвращает ошибку и ОСТАВЛЯЕТ
 * сессию на устройстве: экран говорил «вы вышли», а следующий запуск впускал
 * обратно. Поэтому свою копию сессии убираем в любом случае.
 */
export async function signOutByUser(): Promise<void> {
  try {
    localStorage.setItem(MARKER, String(Date.now()));
  } catch {
    // Без отметки выход всё равно состоится, просто его не увидят другие вкладки.
  }
  const failed = await supabase.auth.signOut({ scope: 'global' }).then(
    (result) => Boolean(result?.error),
    () => true,
  );
  if (!failed) return;
  try {
    for (const key of Object.keys(localStorage)) {
      if (/^sb-.+-auth-token/.test(key)) localStorage.removeItem(key);
    }
  } catch {
    // Хранилище закрыто — значит, и сессии в нём нет.
  }
}
