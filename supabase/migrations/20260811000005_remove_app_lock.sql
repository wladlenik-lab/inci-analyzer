-- =============================================================================
-- INCI Analyzer — Migration 005: REMOVE APP LOCK (PIN)
-- =============================================================================
-- Версия: 5.0 (August 2026)
-- Применяется ПОСЛЕ 004_admin_rpc.sql
-- =============================================================================
-- Продуктовое решение (11.08.2026): PIN-код для анализатора составов —
-- лишний friction без реальной защиты. Функциональность удалена из кода;
-- эта миграция убирает её следы из БД:
--   * app_lock_pin_hash — слабый SHA-256 без соли, больше не нужен
--     (и не должен храниться в облаке);
--   * app_lock_enabled / app_lock_timeout_minutes — настройки функции.
-- =============================================================================

ALTER TABLE public.user_profiles
  DROP COLUMN IF EXISTS app_lock_enabled,
  DROP COLUMN IF EXISTS app_lock_pin_hash,
  DROP COLUMN IF EXISTS app_lock_timeout_minutes;

-- =============================================================================
-- ФИНАЛЬНАЯ ПРОВЕРКА
-- =============================================================================
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'user_profiles'
      AND column_name IN ('app_lock_enabled', 'app_lock_pin_hash', 'app_lock_timeout_minutes')
  ) THEN
    RAISE EXCEPTION 'app_lock columns still exist after migration 005';
  END IF;

  RAISE NOTICE '✅ Migration 005 applied: app_lock (PIN) columns removed from user_profiles';
END $$;
