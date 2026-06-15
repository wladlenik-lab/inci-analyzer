import { createClient } from '@supabase/supabase-js'

// Try VITE_ (Vite/Client) first, then process.env (Node/Scripts)
const supabaseUrl = (typeof import.meta.env !== 'undefined' ? import.meta.env.VITE_SUPABASE_URL : null) || process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = (typeof import.meta.env !== 'undefined' ? import.meta.env.VITE_SUPABASE_ANON_KEY : null) || process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  if (typeof import.meta.env !== 'undefined' && import.meta.env.DEV) {
    console.warn('Supabase URL or Anon Key not found. Auth and data sync will be unavailable.')
  }
}

// Безопасные placeholder-значения, чтобы createClient не крэшился
// при отсутствии конфигурации (например, при первом запуске без .env).
// Любые реальные API-вызовы просто вернут сетевую ошибку, которую UI перехватит.
const safeUrl = supabaseUrl || 'http://localhost'
const safeKey = supabaseAnonKey || 'dummy-anon-key'

export const supabase = createClient(safeUrl, safeKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
})

export type SupabaseClient = typeof supabase
