/**
 * SEC-06: очистка сетевых кэшей, которые могли пережить сессию аккаунта.
 *
 * Workbox `supabase-api-cache` исторически кэшировал GET-ответы Supabase
 * (профили, auth/user) на 6 часов без учёта Authorization — на общем
 * устройстве следующий человек мог получить PII предыдущего из кэша.
 * Runtime-кэширование Supabase убрано из vite.config, но кэш СТАРЫХ версий
 * service worker остаётся в браузере, поэтому logout и GDPR-wipe обязаны
 * удалять его явно.
 */
export async function clearSupabaseApiCache(): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    await caches.delete('supabase-api-cache');
  } catch {
    /* private mode / quota — best effort */
  }
}

/**
 * FE-02: «Очистить кэш» удаляет runtime-кэши service worker'а (данные,
 * картинки, шрифты, статику). Precache workbox НЕ трогаем — иначе офлайн-
 * загрузка приложения сломается до следующего визита.
 */
export async function clearRuntimeCaches(): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !k.includes('precache')).map((k) => caches.delete(k)));
  } catch {
    /* private mode / quota — best effort */
  }
}
