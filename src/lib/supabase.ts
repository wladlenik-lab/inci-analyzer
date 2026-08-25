import { createClient } from '@supabase/supabase-js';

// Try VITE_ (Vite/Client) first, then process.env (Node/Scripts)
const supabaseUrl =
  (typeof import.meta.env !== 'undefined' ? import.meta.env.VITE_SUPABASE_URL : null) ||
  process.env.VITE_SUPABASE_URL;
const supabaseAnonKey =
  (typeof import.meta.env !== 'undefined' ? import.meta.env.VITE_SUPABASE_ANON_KEY : null) ||
  process.env.VITE_SUPABASE_ANON_KEY;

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
