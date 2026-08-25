-- =============================================================================
-- INCI Analyzer — Migration 010: REMOVE ANALYSIS FOCUS
-- =============================================================================
-- Версия: 10.0 (August 2026)
-- Применяется ПОСЛЕ 009_remove_haptics.sql
-- =============================================================================
-- Продуктовое решение (15.08.2026): настройка «Фокус анализа»
-- (balanced / anti-age / acne-prone / sensitive-skin) удалена как
-- невостребованная и избыточная: она лишь скрыто сдвигала итоговый балл
-- на ±10–20 пунктов, дублируя уже учитываемые поля профиля
-- (concerns / sensitivity / skinType). Код больше не читает и не пишет
-- настройку; эта миграция убирает её след из БД:
--   * analysis_focus — колонка настройки удалённой функции.
-- =============================================================================

ALTER TABLE public.user_profiles
  DROP COLUMN IF EXISTS analysis_focus;

-- =============================================================================
-- ФИНАЛЬНАЯ ПРОВЕРКА
-- =============================================================================
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'user_profiles'
      AND column_name = 'analysis_focus'
  ) THEN
    RAISE EXCEPTION 'analysis_focus column still exists after migration 010';
  END IF;

  RAISE NOTICE '✅ Migration 010 applied: analysis_focus column removed from user_profiles';
END $$;
