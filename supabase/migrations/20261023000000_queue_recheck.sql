-- =============================================================================
-- INCI Analyzer — Migration: QUEUE RECHECK (массовая уборка устаревших строк)
-- =============================================================================
-- Применяется ПОСЛЕ 20261018000000_queue_status_visibility.sql
-- =============================================================================
-- Зачем: очередь верификации никогда не чистилась сама. Ингредиент могли
-- курировать в src/data/ingredient-knowledge.json, но строка оставалась в
-- таблице и продолжала показывать админу несуществующую работу (45 строк при
-- нуле реальных задач, 23.10.2026).
--
-- Почему проверка на клиенте: знания (оверлей + COSING-реестр) живут в бандле,
-- в БД их нет. Поэтому админ-панель считает, какие имена уже дают
-- evidenceTier='expert', и одним вызовом удаляет ровно их. Этот RPC — только
-- безопасный batch-delete с проверкой прав и лимитом размера.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_purge_verification_entries(p_names text[])
RETURNS int
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted int;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required';
  END IF;

  IF p_names IS NULL OR array_length(p_names, 1) IS NULL THEN
    RETURN 0;
  END IF;

  -- Лимит: одна пачка не должна превращаться в «удалить всё одной кнопкой».
  IF array_length(p_names, 1) > 500 THEN
    RAISE EXCEPTION 'too many names: max 500 per call';
  END IF;

  WITH removed AS (
    DELETE FROM public.ingredient_verification_queue q
     WHERE q.name IN (
       SELECT lower(trim(n)) FROM unnest(p_names) AS n WHERE length(trim(n)) >= 3
     )
    RETURNING 1
  )
  SELECT count(*) INTO v_deleted FROM removed;

  RETURN v_deleted;
END;
$$;

COMMENT ON FUNCTION public.admin_purge_verification_entries(text[]) IS
  'Удаляет строки очереди по списку имён (batch). Клиент передаёт только имена, которые уже резолвятся как expert.';

REVOKE EXECUTE ON FUNCTION public.admin_purge_verification_entries(text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_purge_verification_entries(text[]) TO authenticated;

-- =============================================================================
-- ФИНАЛЬНАЯ ПРОВЕРКА
-- =============================================================================
DO $$
BEGIN
  -- to_regprocedure(), а не pg_get_function_identity_arguments(): на этом
  -- Postgres последний возвращает «p_names text[]» вместе с именем аргумента,
  -- и проверка на «text[]» ложно падала (транзакция откатывалась целиком).
  IF to_regprocedure('public.admin_purge_verification_entries(text[])') IS NULL THEN
    RAISE EXCEPTION 'admin_purge_verification_entries(text[]) was not created';
  END IF;

  RAISE NOTICE '✅ Migration applied: admin_purge_verification_entries ready';
END $$;
