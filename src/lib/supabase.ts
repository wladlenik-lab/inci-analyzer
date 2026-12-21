import { createClient } from '@supabase/supabase-js';

/**
 * APP-01: чистый резолвер конфигурации. В браузере `process` не существует —
 * прежний код читал process.env.VITE_SUPABASE_URL без guard и падал с
 * ReferenceError до монтирования React (белый экран при старте без .env).
 * Выделен в функцию, чтобы отсутствие Node-окружения проверялось тестом.
 */
export function resolveSupabaseEnv(
  viteEnv: { VITE_SUPABASE_URL?: string; VITE_SUPABASE_ANON_KEY?: string } | undefined,
  nodeEnv: Record<string, string | undefined> | undefined,
): { url: string | undefined; anonKey: string | undefined } {
  return {
    url: viteEnv?.VITE_SUPABASE_URL || nodeEnv?.VITE_SUPABASE_URL,
    anonKey: viteEnv?.VITE_SUPABASE_ANON_KEY || nodeEnv?.VITE_SUPABASE_ANON_KEY,
  };
}

// Try VITE_ (Vite/Client) first, then process.env (Node/Scripts).
const nodeEnv = typeof process !== 'undefined' ? process.env : undefined;
const { url: supabaseUrl, anonKey: supabaseAnonKey } = resolveSupabaseEnv(
  typeof import.meta.env !== 'undefined'
    ? (import.meta.env as { VITE_SUPABASE_URL?: string; VITE_SUPABASE_ANON_KEY?: string })
    : undefined,
  nodeEnv,
);

if (!supabaseUrl || !supabaseAnonKey) {
  if (typeof import.meta.env !== 'undefined' && import.meta.env.DEV) {
    // Заметное предупреждение вместо тихой подстановки заглушек:
    // без .env авторизация и синхронизация работать не будут.
    console.warn(
      '\n\n' +
        '╔════════════════════════════════════════════════════════════╗\n' +
        '║  ⚠️  SUPABASE CONFIG MISSING — AUTH & SYNC DISABLED  ⚠️      ║\n' +
        '╚════════════════════════════════════════════════════════════╝\n' +
        `  Missing: ${[!supabaseUrl && 'VITE_SUPABASE_URL', !supabaseAnonKey && 'VITE_SUPABASE_ANON_KEY'].filter(Boolean).join(', ')}\n` +
        '  Создайте файл .env в корне проекта (шаблон — .env.example):\n' +
        '    VITE_SUPABASE_URL=https://<project>.supabase.co\n' +
        '    VITE_SUPABASE_ANON_KEY=<anon key из Supabase Dashboard>\n' +
        '  и перезапустите dev-сервер. Приложение продолжит работать\n' +
        '  в локальном (offline) режиме, но login/sync вернут ошибки.\n',
    );
  }
}

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

// Безопасные placeholder-значения, чтобы createClient не крэшился
// при отсутствии конфигурации (например, при первом запуске без .env).
// Любые реальные API-вызовы просто вернут сетевую ошибку, которую UI перехватит.
const safeUrl = supabaseUrl || 'http://localhost';
const safeKey = supabaseAnonKey || 'dummy-anon-key';

export const supabase = createClient(safeUrl, safeKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});

export type SupabaseClient = typeof supabase;
