-- =============================================================================
-- INCI Analyzer — Migration 009: REMOVE HAPTICS
-- =============================================================================
-- Версия: 9.0 (August 2026)
-- Применяется ПОСЛЕ 008_queue_status.sql
-- =============================================================================
-- Продуктовое решение (15.08.2026): раздел «Вибрация» и тактильный отклик
-- удалены из приложения как невостребованная функция. Код больше не читает
-- и не пишет настройку; эта миграция убирает её след из БД:
--   * haptics — колонка настройки удалённой функции.
-- =============================================================================

ALTER TABLE public.user_profiles
  DROP COLUMN IF EXISTS haptics;

-- =============================================================================
-- ФИНАЛЬНАЯ ПРОВЕРКА
-- =============================================================================
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'user_profiles'
      AND column_name = 'haptics'
  ) THEN
    RAISE EXCEPTION 'haptics column still exists after migration 009';
  END IF;

  RAISE NOTICE '✅ Migration 009 applied: haptics column removed from user_profiles';
END $$;
