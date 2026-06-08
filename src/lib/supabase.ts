import { createClient } from '@supabase/supabase-js'

// Try VITE_ (Vite/Client) first, then process.env (Node/Scripts)
const supabaseUrl = (typeof import.meta.env !== 'undefined' ? import.meta.env.VITE_SUPABASE_URL : null) || process.env.VITE_SUPABASE_URL || 'https://fhsnixrwztocrqugzjcx.supabase.co';
const supabaseAnonKey = (typeof import.meta.env !== 'undefined' ? import.meta.env.VITE_SUPABASE_ANON_KEY : null) || process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZoc25peHJ3enRvY3JxdWd6amN4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAxMTE0MzAsImV4cCI6MjA5NTY4NzQzMH0.70IczAYTloIS0BKOkVhBW23ljXSdzZ4C64H7JWYTflg';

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
