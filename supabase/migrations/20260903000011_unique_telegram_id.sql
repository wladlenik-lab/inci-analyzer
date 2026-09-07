-- =============================================================================
-- INCI Analyzer — Migration 011: UNIQUE telegram_id
-- =============================================================================
-- Версия: 11.0 (September 2026)
-- Применяется ПОСЛЕ 010_remove_analysis_focus.sql
-- =============================================================================
-- Telegram Mini App: при тихом входе (silent login) функция telegram-miniapp
-- связывает аккаунт Supabase с Telegram-пользователем, записывая
-- user_profiles.telegram_id. По этому же полю вебхук платежей находит
-- пользователя при выдаче Premium.
--
-- Чтобы один Telegram-аккаунт не мог быть привязан к нескольким строкам
-- профиля (и наоборот), заменяем обычный частичный индекс на UNIQUE.
-- Колонка допускает NULL (email/Google-пользователи), а частичный индекс
-- (WHERE telegram_id IS NOT NULL) разрешает множество NULL-строк.
--
-- Предусловие: до сих пор telegram_id никем не записывался, поэтому колонка
-- пуста (все NULL) — создание UNIQUE-индекса безопасно.
-- =============================================================================

DROP INDEX IF EXISTS public.idx_user_profiles_telegram_id;

CREATE UNIQUE INDEX IF NOT EXISTS user_profiles_telegram_id_unique
  ON public.user_profiles (telegram_id)
  WHERE telegram_id IS NOT NULL;

-- =============================================================================
-- ФИНАЛЬНАЯ ПРОВЕРКА
-- =============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'user_profiles'
      AND indexname = 'user_profiles_telegram_id_unique'
  ) THEN
    RAISE EXCEPTION 'user_profiles_telegram_id_unique index missing after migration 011';
  END IF;

  RAISE NOTICE '✅ Migration 011 applied: telegram_id is now UNIQUE (partial, NOT NULL)';
END $$;
