-- =============================================================================
-- INCI Analyzer — Migration 017: ОЧЕРЕДЬ ВЕРИФИКАЦИИ ОТДАЁТ И СТАТУС
-- =============================================================================
-- Версия: 1.0 (18.10.2026)
-- Применяется ПОСЛЕ 20261015000001_error_log_hardening.sql
-- =============================================================================
-- Зачем (найдено прокликом админ-панели по РЕАЛЬНЫМ данным после применения
-- миграций 013–016): карточка «В очереди» показывала 44, заголовок списка — 45,
-- а переключатель «Показывать пропущенные» не менял ничего.
--
-- Причина не в счёте и не в фильтре, а в контракте: панель фильтрует строки по
-- `status` (и честно собирает бейдж из уже отфильтрованного списка), но
-- `admin_list_verification_queue` вообще не отдаёт колонку `status` — миграция
-- 013 добавила в неё `reason` и на этом остановилась. Значит `i.status` всегда
-- undefined, условие `!== 'skipped'` истинно для всех, и одна строка со статусом
-- 'skipped' показывается всегда: 44 + 1 = 45. Админ при этом не может ни увидеть
-- пропущенное намеренно, ни отличить его от зависшего.
--
-- Postgres не позволяет менять RETURN-тип существующей функции (42P13), поэтому
-- — как и в 013 — функция пересоздаётся. Тело, порядок сортировки, потолок
-- выборки и проверка прав остаются ровно прежними; добавляется одно поле.
--
-- Про доступ к таблице: у ingredient_verification_queue политик RLS нет намеренно
-- (чтение и запись — только через SECURITY DEFINER RPC), поэтому «проверить,
-- что политики на месте» здесь нечего: проверка про политики была бы ложной.
-- =============================================================================

DROP FUNCTION IF EXISTS public.admin_list_verification_queue(int);

CREATE FUNCTION public.admin_list_verification_queue(p_limit int DEFAULT 100)
RETURNS TABLE (name text, count int, last_seen timestamptz, example text, reason text, status text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required'
      USING HINT = 'Only users with is_admin=true may read the verification queue';
  END IF;

  RETURN QUERY
    SELECT q.name, q.count, q.last_seen, q.example, q.reason,
           -- Статус нормализуется здесь же, как в счётчике admin_dashboard_stats
           -- (миграция 015): и 'pending', и NULL остаются «ждущими», чтобы панель
           -- и карточка считали одно и то же.
           COALESCE(q.status, 'pending')
    FROM public.ingredient_verification_queue q
    ORDER BY q.count DESC, q.last_seen DESC
    LIMIT GREATEST(1, LEAST(p_limit, 500));
END;
$$;

-- =============================================================================
-- Права: как у всех прочих админ-RPC — EXECUTE только authenticated, отказ
-- на уровне is_current_user_admin() внутри.
-- =============================================================================
REVOKE EXECUTE ON FUNCTION public.admin_list_verification_queue(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_verification_queue(int) TO authenticated;

-- =============================================================================
-- ФИНАЛЬНАЯ ПРОВЕРКА
-- =============================================================================
DO $$
DECLARE
  res text;
BEGIN
  SELECT pg_get_function_result(p.oid) INTO res
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'admin_list_verification_queue';

  IF res IS NULL THEN
    RAISE EXCEPTION 'admin_list_verification_queue was not recreated';
  END IF;

  -- Именно этот тест ловит регрессию: без `status` панель не может отфильтровать
  -- пропущенные, и расхождение «44 против 45» возвращается молча.
  IF res NOT LIKE '%status text%' THEN
    RAISE EXCEPTION 'admin_list_verification_queue must return a status column, got: %', res;
  END IF;

  RAISE NOTICE '✅ Migration 017 applied: verification queue exposes status (пропущенные отфильтровываются по-настоящему)';
END $$;

-- =============================================================================
-- ПОСЛЕ ПРИМЕНЕНИЯ (проверялось 18.10.2026 живым прогоном):
--   · бейдж и заголовок вкладки «Верификация» = 44, с «Показывать пропущенные» = 45;
--   · счётчик карточки «В очереди» и список больше не расходятся.
-- =============================================================================
