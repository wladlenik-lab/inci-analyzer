-- =============================================================================
-- INCI Analyzer — Migration 006: VERIFICATION QUEUE (очередь верификации INCI)
-- =============================================================================
-- Версия: 6.0 (August 2026)
-- Применяется ПОСЛЕ 005_remove_app_lock.sql
-- =============================================================================
-- Шаг 12 аудита-плана: неизвестные базе ингредиенты, встреченные в составах
-- пользователей, агрегируются и попадают админу в «Очередь верификации».
--
-- Безопасность:
--   * НЕТ клиентских RLS-политик: запись и чтение ТОЛЬКО через RPC.
--   * report_unknown_ingredients — SECURITY DEFINER, требует auth.uid()
--     (анонимного спама в таблице нет; гости шлют агрегат после логина).
--   * админ-чтение/удаление — через is_current_user_admin() (миграция 004).
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.ingredient_verification_queue (
  name      TEXT PRIMARY KEY,          -- канонизированное INCI-имя (lowercase)
  count     INTEGER NOT NULL DEFAULT 1 CHECK (count > 0),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
  example   TEXT                        -- как встретилось в составе (для верификации)
);

CREATE INDEX IF NOT EXISTS idx_verification_queue_count
  ON public.ingredient_verification_queue (count DESC);

ALTER TABLE public.ingredient_verification_queue ENABLE ROW LEVEL SECURITY;
-- Политик НЕТ намеренно: доступ только через RPC ниже.

-- =============================================================================
-- RPC: приём агрегата от авторизованного клиента (upsert-суммирование)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.report_unknown_ingredients(entries jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  e jsonb;
  v_name text;
  v_count int;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Security: authenticated required';
  END IF;

  IF jsonb_typeof(entries) <> 'array' THEN
    RAISE EXCEPTION 'entries must be a json array';
  END IF;

  FOR e IN SELECT * FROM jsonb_array_elements(entries)
  LOOP
    v_name := lower(trim(COALESCE(e->>'name', '')));
    v_count := GREATEST(1, COALESCE((e->>'count')::int, 1));
    IF length(v_name) < 3 THEN
      CONTINUE;
    END IF;

    INSERT INTO public.ingredient_verification_queue (name, count, example)
    VALUES (v_name, v_count, e->>'example')
    ON CONFLICT (name) DO UPDATE SET
      count     = LEAST(public.ingredient_verification_queue.count + v_count, 1000000),
      last_seen = now(),
      example   = COALESCE(EXCLUDED.example, public.ingredient_verification_queue.example);
  END LOOP;
END;
$$;

-- =============================================================================
-- RPC: админ-чтение очереди (топ по частоте)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.admin_list_verification_queue(p_limit int DEFAULT 100)
RETURNS TABLE (name text, count int, last_seen timestamptz, example text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required';
  END IF;

  RETURN QUERY
    SELECT q.name, q.count, q.last_seen, q.example
    FROM public.ingredient_verification_queue q
    ORDER BY q.count DESC, q.last_seen DESC
    LIMIT GREATEST(1, LEAST(p_limit, 500));
END;
$$;

-- =============================================================================
-- RPC: админ удаляет обработанную запись
-- =============================================================================
CREATE OR REPLACE FUNCTION public.admin_remove_verification_entry(p_name text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required';
  END IF;

  DELETE FROM public.ingredient_verification_queue
   WHERE name = lower(trim(p_name));
END;
$$;

-- Права: репорт — всем авторизованным; админ-RPC — тоже authenticated
-- (внутри проверяется is_current_user_admin()).
REVOKE EXECUTE ON FUNCTION public.report_unknown_ingredients(jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_list_verification_queue(int) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_remove_verification_entry(text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.report_unknown_ingredients(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_verification_queue(int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_remove_verification_entry(text) TO authenticated;

-- =============================================================================
-- ФИНАЛЬНАЯ ПРОВЕРКА
-- =============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'ingredient_verification_queue'
  ) THEN
    RAISE EXCEPTION 'ingredient_verification_queue table was not created';
  END IF;

  RAISE NOTICE '✅ Migration 006 applied: verification queue + RPC ready';
END $$;
