-- =============================================================================
-- INCI Analyzer — РЕВЬЮ 28.12.2026: права, лимиты, админка
-- =============================================================================
-- Проверено на настоящем Postgres: scripts/db-behaviour.test.ts накатывает все
-- миграции и вызывает функции от имени гостя, пользователя, админа и
-- service_role.
--
--  1. product_engagement_scores падала на КАЖДОМ вызове (42702, «product_key is
--     ambiguous»): после перевода в plpgsql имена колонок совпали с OUT-полями.
--  2. editorial_spotlights: гость не мог прочитать ни одной подборки — политика
--     вызывала is_current_user_admin(), а EXECUTE на неё у anon отозван.
--  3. Профиль: пределы размера и диапазонов. До этого любой вошедший мог
--     записать в свою строку десятки мегабайт.
--  4. Суточные лимиты на очереди и шары, отзыв лишних прав на таблицы.
--  5. Админка: поиск по всей базе и обзор.
-- =============================================================================

-- =============================================================================
-- 1. product_engagement_scores
-- =============================================================================
CREATE OR REPLACE FUNCTION public.product_engagement_scores(window_days integer DEFAULT 90)
RETURNS TABLE (product_key text, score double precision, events bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('role', true) IS DISTINCT FROM 'service_role'
     AND NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required'
      USING HINT = 'Engagement scores are readable by admins and service_role only';
  END IF;

  RETURN QUERY
  WITH weighted AS (
    SELECT
      g.product_key AS pkey,
      SUM(
        g.count * CASE g.event_type
          WHEN 'card_view'    THEN 1
          WHEN 'compare'      THEN 2
          WHEN 'copy_name'    THEN 3
          WHEN 'wishlist'     THEN 4
          WHEN 'routine_pick' THEN 5
          WHEN 'add_bag'      THEN 6
          ELSE 0
        END
      )::double precision AS weight,
      SUM(g.count)::bigint AS total
    FROM public.product_engagement g
    WHERE g.day >= CURRENT_DATE - GREATEST(1, LEAST(window_days, 365))
    GROUP BY g.product_key
  )
  SELECT w.pkey,
         CASE WHEN MAX(w.weight) OVER () > 0
              THEN w.weight / MAX(w.weight) OVER () ELSE 0 END,
         w.total
  FROM weighted w
  ORDER BY w.weight DESC, w.pkey;
END;
$$;

REVOKE ALL ON FUNCTION public.product_engagement_scores(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.product_engagement_scores(integer) TO authenticated, service_role;

-- =============================================================================
-- 2. editorial_spotlights: отдельные политики чтения для гостя и вошедшего
-- =============================================================================
DROP POLICY IF EXISTS "editorial_spotlights_public_read" ON public.editorial_spotlights;
DROP POLICY IF EXISTS "editorial_spotlights_anon_read" ON public.editorial_spotlights;
CREATE POLICY "editorial_spotlights_anon_read"
  ON public.editorial_spotlights FOR SELECT TO anon
  USING (published);
DROP POLICY IF EXISTS "editorial_spotlights_auth_read" ON public.editorial_spotlights;
CREATE POLICY "editorial_spotlights_auth_read"
  ON public.editorial_spotlights FOR SELECT TO authenticated
  USING (published OR (SELECT public.is_current_user_admin()));

-- =============================================================================
-- 3. ПРОФИЛЬ: пределы. Мелкие нарушения правим молча, чтобы сохранение не
--    падало из-за опечатки в возрасте; раздутый JSON отклоняем.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.sanitize_user_profile()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  -- Размер проверяем, только когда меняют сам список: у давно раздутой строки
  -- должны проходить посторонние записи (привязка Telegram, права, тариф).
  IF TG_OP = 'INSERT'
     OR NEW.cosmetic_bag IS DISTINCT FROM OLD.cosmetic_bag
     OR NEW.routine_cards IS DISTINCT FROM OLD.routine_cards THEN
    IF pg_catalog.octet_length(COALESCE(NEW.cosmetic_bag, '[]'::jsonb)::text) > 1048576
       OR pg_catalog.octet_length(COALESCE(NEW.routine_cards, '[]'::jsonb)::text) > 2097152 THEN
      RAISE EXCEPTION 'Profile is too large' USING ERRCODE = '54000';
    END IF;
  END IF;
  IF NEW.age IS NOT NULL AND NEW.age NOT BETWEEN 1 AND 120 THEN NEW.age := NULL; END IF;
  NEW.first_name := pg_catalog.left(NEW.first_name, 100);
  NEW.last_name := pg_catalog.left(NEW.last_name, 100);
  NEW.gender := pg_catalog.left(NEW.gender, 20);
  NEW.concerns := NEW.concerns[1:50];
  NEW.allergies := NEW.allergies[1:200];
  NEW.hair_concerns := NEW.hair_concerns[1:50];
  IF TG_OP = 'UPDATE' THEN NEW.created_at := OLD.created_at; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sanitize_user_profile_row ON public.user_profiles;
CREATE TRIGGER sanitize_user_profile_row
  BEFORE INSERT OR UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.sanitize_user_profile();

-- =============================================================================
-- 4. ЛИМИТЫ И ПРАВА
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.report_usage (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day     DATE NOT NULL DEFAULT CURRENT_DATE,
  target  TEXT NOT NULL,
  used    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day, target)
);
ALTER TABLE public.report_usage ENABLE ROW LEVEL SECURITY;
-- Политик нет намеренно: таблицу ведёт только триггер ниже.

-- 1500 строк в сутки на человека и таблицу. Лишнее отбрасывается молча
-- (RETURN NULL): ошибка заставляла бы клиент слать ту же пачку бесконечно.
CREATE OR REPLACE FUNCTION public.limit_report_rows()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_used integer;
BEGIN
  IF v_uid IS NULL THEN RETURN NEW; END IF;
  INSERT INTO public.report_usage AS u (user_id, target, used)
  VALUES (v_uid, TG_TABLE_NAME, 1)
  ON CONFLICT (user_id, day, target) DO UPDATE SET used = u.used + 1
  RETURNING u.used INTO v_used;
  IF v_used > 1500 THEN RETURN NULL; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS limit_report_rows ON public.ingredient_verification_queue;
CREATE TRIGGER limit_report_rows BEFORE INSERT ON public.ingredient_verification_queue
  FOR EACH ROW EXECUTE FUNCTION public.limit_report_rows();
DROP TRIGGER IF EXISTS limit_report_rows ON public.product_verification_queue;
CREATE TRIGGER limit_report_rows BEFORE INSERT ON public.product_verification_queue
  FOR EACH ROW EXECUTE FUNCTION public.limit_report_rows();
DROP TRIGGER IF EXISTS limit_report_rows ON public.product_engagement;
CREATE TRIGGER limit_report_rows BEFORE INSERT ON public.product_engagement
  FOR EACH ROW EXECUTE FUNCTION public.limit_report_rows();

CREATE OR REPLACE FUNCTION public.limit_shared_analysis()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (SELECT count(*) FROM public.shared_analysis s
       WHERE s.created_by = NEW.created_by
         AND s.created_at > now() - interval '1 day') >= 100 THEN
    RAISE EXCEPTION 'Share limit reached (100 per day)' USING ERRCODE = '54000';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS limit_shared_analysis ON public.shared_analysis;
CREATE TRIGGER limit_shared_analysis BEFORE INSERT ON public.shared_analysis
  FOR EACH ROW EXECUTE FUNCTION public.limit_shared_analysis();

SELECT cron.schedule('cleanup_report_usage', '41 3 * * *',
  $$DELETE FROM public.report_usage WHERE day < CURRENT_DATE - 2$$);

-- Триггерные функции не вызываются напрямую: права клиентам не нужны.
REVOKE EXECUTE ON FUNCTION public.sanitize_user_profile() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.limit_report_rows() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.limit_shared_analysis() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.force_safe_privileges() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.limit_error_logs_rate() FROM PUBLIC, anon, authenticated;

-- TRUNCATE не подчиняется RLS. Через Data API его не вызвать, но и держать это
-- право у клиентских ролей незачем.
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM anon, authenticated;

-- =============================================================================
-- 5. АДМИНКА
-- =============================================================================
-- Поиск по ВСЕЙ базе: прежний список отдавал последние N строк, и человека
-- старше них найти было нельзя вообще.
CREATE OR REPLACE FUNCTION public.admin_search_users(
  p_query text DEFAULT '',
  p_filter text DEFAULT 'all',
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  user_id uuid, email text, first_name text, telegram_id bigint, auth_provider text,
  is_admin boolean, created_at timestamptz, updated_at timestamptz, total_count bigint
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_query text := lower(trim(COALESCE(p_query, '')));
  v_like text;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required';
  END IF;
  IF p_filter NOT IN ('all', 'telegram', 'email', 'admin') THEN
    RAISE EXCEPTION 'Unknown filter: %', p_filter;
  END IF;
  -- % и _ в запросе — обычные символы, а не шаблон.
  v_like := '%' || replace(replace(replace(v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  RETURN QUERY
  SELECT up.user_id, up.email, up.first_name, up.telegram_id,
         CASE WHEN up.telegram_id IS NOT NULL THEN 'telegram' ELSE up.auth_provider END,
         up.is_admin, up.created_at, up.updated_at, count(*) OVER ()
    FROM public.user_profiles up
   WHERE (v_query = ''
          OR lower(COALESCE(up.email, '')) LIKE v_like
          OR lower(COALESCE(up.first_name, '')) LIKE v_like
          OR up.telegram_id::text = v_query
          OR up.user_id::text = v_query)
     AND (p_filter = 'all'
          OR (p_filter = 'telegram' AND up.telegram_id IS NOT NULL)
          OR (p_filter = 'email' AND up.telegram_id IS NULL)
          OR (p_filter = 'admin' AND up.is_admin))
   ORDER BY up.created_at DESC, up.user_id
   LIMIT GREATEST(1, LEAST(p_limit, 100)) OFFSET GREATEST(0, p_offset);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_queue_status_many(p_names text[], p_status text)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required';
  END IF;
  IF p_status NOT IN ('pending', 'skipped') THEN
    RAISE EXCEPTION 'status must be pending or skipped';
  END IF;
  IF COALESCE(array_length(p_names, 1), 0) > 500 THEN
    RAISE EXCEPTION 'too many names: max 500 per call';
  END IF;
  UPDATE public.ingredient_verification_queue
     SET status = p_status
   WHERE name IN (SELECT lower(trim(n)) FROM unnest(p_names) AS n);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- Обзор: к прежним счётчикам добавлены активность и спрос на средства.
DROP FUNCTION IF EXISTS public.admin_dashboard_stats();
CREATE FUNCTION public.admin_dashboard_stats()
RETURNS TABLE (
  total_users        BIGINT,
  premium_users      BIGINT,
  new_users_7d       BIGINT,
  admins             BIGINT,
  shared_analyses_7d BIGINT,
  queue_pending      BIGINT,
  error_events_24h   BIGINT,
  telegram_users     BIGINT,
  active_users_7d    BIGINT,
  products_pending   BIGINT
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
    u.total, u.premium, u.fresh, u.admins,
    (SELECT count(*) FROM public.shared_analysis s WHERE s.created_at >= now() - interval '7 days'),
    (SELECT count(*) FROM public.ingredient_verification_queue q WHERE q.status = 'pending'),
    (SELECT count(*) FROM public.error_logs e WHERE e.created_at >= now() - interval '24 hours'),
    u.telegram, u.active,
    (SELECT count(*) FROM public.product_verification_queue)
  FROM (
    SELECT count(*) AS total,
           count(*) FILTER (WHERE up.is_premium) AS premium,
           count(*) FILTER (WHERE up.created_at >= now() - interval '7 days') AS fresh,
           count(*) FILTER (WHERE up.is_admin) AS admins,
           count(*) FILTER (WHERE up.telegram_id IS NOT NULL) AS telegram,
           count(*) FILTER (WHERE up.updated_at >= now() - interval '7 days') AS active
      FROM public.user_profiles up
  ) u;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_daily_activity(p_days integer DEFAULT 14)
RETURNS TABLE (day date, signups bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required';
  END IF;
  RETURN QUERY
  SELECT d::date,
         (SELECT count(*) FROM public.user_profiles up
           WHERE up.created_at >= d AND up.created_at < d + interval '1 day')
    FROM generate_series(
      date_trunc('day', now()) - make_interval(days => GREATEST(1, LEAST(p_days, 90)) - 1),
      date_trunc('day', now()), interval '1 day') AS d;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_search_users(text, text, integer, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_set_queue_status_many(text[], text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_dashboard_stats() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_daily_activity(integer) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.admin_search_users(text, text, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_queue_status_many(text[], text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_dashboard_stats() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_daily_activity(integer) TO authenticated;

-- Telegram-аккаунты записаны как 'email': триггер регистрации срабатывает до
-- того, как Auth проставит провайдера. Из-за этого при удалении аккаунта у них
-- спрашивали пароль, которого нет.
UPDATE public.user_profiles SET auth_provider = 'telegram'
 WHERE telegram_id IS NOT NULL AND auth_provider IS DISTINCT FROM 'telegram';
