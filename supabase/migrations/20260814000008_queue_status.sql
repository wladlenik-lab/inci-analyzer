-- =============================================================================
-- INCI Analyzer — Migration 008: QUEUE STATUS (выборочная верификация)
-- =============================================================================
-- Версия: 8.0 (August 2026)
-- Применяется ПОСЛЕ 007_custom_knowledge.sql
-- =============================================================================
-- Фаза 14, шаг 14-1: админ обрабатывает очередь выборочно (по 1–2 записи):
-- статус 'skipped' означает «оставить висеть, не предлагать сейчас».
-- Характеристики НЕ хранятся снимками — вычисляются клиентом живьём
-- (семейные досье + COSING), поэтому в БД только лёгкий статус.
-- =============================================================================

ALTER TABLE public.ingredient_verification_queue
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending';

DO $$
BEGIN
  ALTER TABLE public.ingredient_verification_queue
    ADD CONSTRAINT queue_status_check CHECK (status IN ('pending', 'skipped'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- =============================================================================
-- RPC: админ меняет статус записи (серверная валидация статуса)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.admin_set_queue_status(p_name text, p_status text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required';
  END IF;

  IF p_status NOT IN ('pending', 'skipped') THEN
    RAISE EXCEPTION 'status must be pending or skipped';
  END IF;

  UPDATE public.ingredient_verification_queue
     SET status = p_status
   WHERE name = lower(trim(p_name));
END;
$$;

-- =============================================================================
-- RPC: список очереди теперь возвращает статус
-- =============================================================================
-- Postgres не позволяет CREATE OR REPLACE с изменением RETURN-типа (42P13) —
-- сначала дропаем старую сигнатуру. Повторный прогон миграции безопасен.
DROP FUNCTION IF EXISTS public.admin_list_verification_queue(int);

CREATE FUNCTION public.admin_list_verification_queue(p_limit int DEFAULT 100)
RETURNS TABLE (name text, count int, last_seen timestamptz, example text, status text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required';
  END IF;

  RETURN QUERY
    SELECT q.name, q.count, q.last_seen, q.example, q.status
    FROM public.ingredient_verification_queue q
    ORDER BY q.count DESC, q.last_seen DESC
    LIMIT GREATEST(1, LEAST(p_limit, 500));
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_set_queue_status(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_queue_status(text, text) TO authenticated;

-- =============================================================================
-- ФИНАЛЬНАЯ ПРОВЕРКА
-- =============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'ingredient_verification_queue'
      AND column_name = 'status'
  ) THEN
    RAISE EXCEPTION 'status column was not added';
  END IF;

  RAISE NOTICE '✅ Migration 008 applied: queue status + admin_set_queue_status ready';
END $$;
