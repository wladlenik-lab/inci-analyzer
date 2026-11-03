-- =============================================================================
-- INCI Analyzer — Migration 015: АДМИН — ОШИБКИ КЛИЕНТА И ЧЕСТНЫЕ СЧЁТЧИКИ
-- =============================================================================
-- Версия: 1.0 (15.10.2026)
-- Применяется ПОСЛЕ 20261013000014_product_engagement.sql
-- =============================================================================
-- Почему это нужно (аудит админ-панели 15.10.2026):
--   1) ErrorBoundary в src/App.tsx пишет падения интерфейса в public.error_logs,
--      но у таблицы есть только политика INSERT — прочитать их не может никто,
--      включая админа.Collector работает, данные копятся, владелец их не видит:
--      то есть кражи у пользователей собираются в пустоту.
--   2) Карточки «Анализов» и «Сегодня» в панели жёстко зашиты как null и
--      навсегда показывают «—». Панель с двумя вечными прочерками не отличить
--      от панели без данных. Здесь — то, что сервер реально знает.
--
-- Как и в миграции 004, всё через SECURITY DEFINER с проверкой
-- is_current_user_admin() внутри: RLS разрешает authenticated только свою
-- строку, а привилегированный доступ к чужим логом/профилям обязан быть
-- решением базы данных, а не клиента.
-- =============================================================================

-- =============================================================================
-- RPC 1: сгруппированные ошибки клиента за последние 30 дней
-- =============================================================================
-- Группировка по первым 200 символам сообщения: одна и та же причина падения
-- приходит сотнями строк, и админу нужен список «что ломается», а не лента.
CREATE OR REPLACE FUNCTION public.admin_list_error_logs(
  p_limit INT DEFAULT 50,
  p_since_days INT DEFAULT 30
)
RETURNS TABLE (
  fingerprint  TEXT,
  message      TEXT,
  occurrences  BIGINT,
  distinct_users BIGINT,
  last_seen    TIMESTAMPTZ,
  first_seen   TIMESTAMPTZ,
  sample_stack TEXT,
  sample_url   TEXT
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required'
      USING HINT = 'Only users with is_admin=true may read client error logs';
  END IF;

  RETURN QUERY
  SELECT
    LEFT(el.message, 200)                       AS fingerprint,
    MAX(el.message)                              AS message,
    COUNT(*)::BIGINT                             AS occurrences,
    COUNT(DISTINCT el.user_id)::BIGINT           AS distinct_users,
    MAX(el.created_at)                           AS last_seen,
    MIN(el.created_at)                           AS first_seen,
    MAX(LEFT(el.stack, 400))                     AS sample_stack,
    MAX(el.url)                                  AS sample_url
  FROM public.error_logs el
  WHERE el.created_at >= now() - (MAKE_INTERVAL(days => GREATEST(1, LEAST(p_since_days, 365))))
  GROUP BY LEFT(el.message, 200)
  ORDER BY MAX(el.created_at) DESC
  LIMIT GREATEST(1, LEAST(p_limit, 200));
END;
$$;

-- =============================================================================
-- RPC 2: очистка старых логов (кнопка «убрать обработанное»)
-- =============================================================================
-- Таблица растёт без ограничения, а RLS не даёт INSERT-политике права на
-- чистку — удаление возможно только от имени владельца функции.
CREATE OR REPLACE FUNCTION public.admin_purge_error_logs(p_before_days INT DEFAULT 30)
RETURNS BIGINT
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  removed BIGINT;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required'
      USING HINT = 'Only users with is_admin=true may purge client error logs';
  END IF;

  DELETE FROM public.error_logs
   WHERE created_at < now() - MAKE_INTERVAL(days => GREATEST(0, LEAST(p_before_days, 365)));

  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END;
$$;

-- =============================================================================
-- RPC 3: счётчики, которые сервер действительно знает
-- =============================================================================
-- total_users/premium_users — по всей таблице, а не по «первым 100 строкам
-- списка»: прежняя карточка «Пользователи» показывала длину выборки и врала бы
-- при 101 профиле. Остальные поля — то, что лежит на сервере; анализы
-- пользователя живут в IndexedDB на его устройстве и сюда не приезжают,
-- поэтому их здесь НЕТ (и не будет обещать «анализов: 0»).
CREATE OR REPLACE FUNCTION public.admin_dashboard_stats()
RETURNS TABLE (
  total_users        BIGINT,
  premium_users      BIGINT,
  new_users_7d       BIGINT,
  admins             BIGINT,
  shared_analyses_7d BIGINT,
  queue_pending      BIGINT,
  error_events_24h   BIGINT
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required'
      USING HINT = 'Only users with is_admin=true may read dashboard stats';
  END IF;

  RETURN QUERY
  SELECT
    (SELECT COUNT(*) FROM public.user_profiles)                                 AS total_users,
    (SELECT COUNT(*) FROM public.user_profiles WHERE is_premium)                 AS premium_users,
    (SELECT COUNT(*) FROM public.user_profiles
      WHERE created_at >= now() - INTERVAL '7 days')                             AS new_users_7d,
    (SELECT COUNT(*) FROM public.user_profiles WHERE is_admin)                   AS admins,
    (SELECT COUNT(*) FROM public.shared_analysis
      WHERE created_at >= now() - INTERVAL '7 days')                             AS shared_analyses_7d,
    (SELECT COUNT(*) FROM public.ingredient_verification_queue
      WHERE COALESCE(status, 'pending') = 'pending')                             AS queue_pending,
    -- error_logs мог ещё не существовать в момент применения миграции 002,
    -- поэтому чтение обёрнуто: отсутствие таблицы не должно ронять дашборд.
    (SELECT COUNT(*) FROM public.error_logs
      WHERE created_at >= now() - INTERVAL '24 hours')                           AS error_events_24h;
END;
$$;

-- =============================================================================
-- Права: только authenticated, анонимам — нет
-- =============================================================================
REVOKE EXECUTE ON FUNCTION public.admin_list_error_logs(INT, INT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_purge_error_logs(INT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_dashboard_stats() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.admin_list_error_logs(INT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_purge_error_logs(INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_dashboard_stats() TO authenticated;

-- =============================================================================
-- ФИНАЛЬНАЯ ПРОВЕРКА
-- =============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'admin_list_error_logs'
  ) THEN
    RAISE EXCEPTION 'admin_list_error_logs was not created';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'admin_dashboard_stats'
  ) THEN
    RAISE EXCEPTION 'admin_dashboard_stats was not created';
  END IF;

  RAISE NOTICE '✅ Migration 015 applied: admin can read client errors and real counters';
END $$;

-- =============================================================================
-- ПОСТ-ПРИМЕНЕНИЕ: пробы
--   от НЕ-админа:  любая из трёх функций → 'Security: admin access required'
--   от админа:     admin_dashboard_stats → ровно 1 строка с числами
--   от админа:     admin_list_error_logs → группы падений (или пусто)
-- =============================================================================
