/**
 * Загрузка Telegram Mini App SDK (`window.Telegram.WebApp`).
 *
 * Почему не тегом в index.html: синхронный тег в head держал парсинг HTML до
 * TCP-таймаута, когда telegram.org недоступен (замер: ~21 с белого экрана), а
 * `async`-тег всё равно задерживал событие `load` и давал красную ошибку консоли
 * на каждой загрузке. Вне Telegram этот SDK не нужен вовсе: все помощники
 * miniApp.ts при отсутствии `window.Telegram` безопасно no-op'ят.
 *
 * Поэтому грузим только когда похоже, что мы внутри Telegram, и неблокирующе.
 * Признаки (достаточно одного):
 *  1. `window.Telegram.WebApp` уже есть (хост инжектит сам);
 *  2. хэш запуска Mini App — Telegram всегда добавляет `#tgWebAppData` /
 *     `tgWebAppVersion` при открытии приложения;
 *  3. User-Agent клиента Telegram;
 *  4. переход с t.me / telegram.me / web.telegram.org;
 *  5. мы уже определяли Telegram в этом браузере — флаг в localStorage. Пункт 5
 *     страховка от перезагрузки внутри Mini App: после навигации хэш теряется, а
 *     без флага пропали бы нативный хром, хаптика и тихий вход.
 *
 * Ошибка загрузки не фатальна: в обоих случаях (onload/onerror) диспатчится
 * событие `tg-sdk`, по которому App.tsx перезапускает Mini App-эффекты.
 */

const SDK_URL = 'https://telegram.org/js/telegram-web-app.js';
/** Флаг «этот браузер открывал приложение внутри Telegram». */
const CONTEXT_FLAG_KEY = 'inci_tg_ctx';
/** Событие-сигнал для подписчиков (App.tsx). */
export const TG_SDK_EVENT = 'tg-sdk';

let started = false;

function readFlag(): boolean {
  try {
    return localStorage.getItem(CONTEXT_FLAG_KEY) === '1';
  } catch {
    return false; // приватный режим / заблокированное хранилище
  }
}

function writeFlag(): void {
  try {
    localStorage.setItem(CONTEXT_FLAG_KEY, '1');
  } catch {
    // Не критично: сработает хэш или UA при следующем запуске.
  }
}

/** Похоже, что мы открыты как Telegram Mini App. */
export function isTelegramContext(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.Telegram?.WebApp) return true;
  if (/tgWebApp(Data|Version|Platform|ShowSettings)/.test(window.location.hash || '')) return true;
  if (/telegram/i.test(navigator.userAgent || '')) return true;
  if (/\b(t\.me|telegram\.me|telegram\.org)\b/i.test(document.referrer || '')) return true;
  return readFlag();
}

/**
 * Инжектит SDK, если мы внутри Telegram. Повторные вызовы безопасны: скрипт
 * добавляется один раз. Возвращает true, если инжект выполнен (или уже был).
 */
export function loadTelegramSdk(): boolean {
  if (started) return true;
  if (typeof document === 'undefined') return false;
  if (!isTelegramContext()) return false;

  started = true;
  writeFlag();

  const script = document.createElement('script');
  script.src = SDK_URL;
  script.async = true;
  const announce = () => window.dispatchEvent(new Event(TG_SDK_EVENT));
  script.onload = announce;
  script.onerror = announce;
  document.head.appendChild(script);
  return true;
}

/** Только для тестов: сбросить флаг «уже инжектировали». */
export function _resetTelegramSdkForTests(): void {
  started = false;
}
