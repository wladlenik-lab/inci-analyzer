-- =============================================================================
-- INCI Analyzer — Migration 004: ADMIN RPC (SECURITY DEFINER)
-- =============================================================================
-- Версия: 4.0 (August 2026)
-- Применяется ПОСЛЕ 003_ratings_and_cron.sql
-- =============================================================================
-- Что делает (по итогам аудита 11.08.2026, C2):
--   Админ-панель делала SELECT всех профилей и UPDATE чужого is_premium
--   обычным клиентом — RLS (только своя строка) и триггер
--   prevent_privilege_escalation блокировали обе операции.
--   Решение: RPC с SECURITY DEFINER и проверкой is_admin вызывающего внутри.
-- =============================================================================

-- =============================================================================
-- Хелпер: является ли текущий вызывающий админом
-- =============================================================================
-- SECURITY DEFINER нужен, чтобы читать is_admin чужой строки user_profiles
-- (RLS разрешает authenticated только свою строку).
CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE user_id = auth.uid()
      AND is_admin = true
  );
$$;

-- =============================================================================
-- RPC 1: список пользователей для админ-панели
-- =============================================================================
CREATE OR REPLACE FUNCTION public.admin_list_users(p_limit INT DEFAULT 100)
RETURNS TABLE (
  user_id       UUID,
  email         TEXT,
  created_at    TIMESTAMPTZ,
  is_premium    BOOLEAN,
  is_admin      BOOLEAN,
  auth_provider TEXT
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required'
      USING HINT = 'Only users with is_admin=true may list profiles';
  END IF;

  RETURN QUERY
    SELECT up.user_id, up.email, up.created_at, up.is_premium, up.is_admin, up.auth_provider
    FROM public.user_profiles up
    ORDER BY up.created_at DESC
    LIMIT GREATEST(1, LEAST(p_limit, 500));
END;
$$;

-- =============================================================================
-- RPC 2: переключение премиум-статуса
-- =============================================================================
-- SECURITY DEFINER обходит и RLS, и триггер prevent_privilege_escalation
-- (внутри функции current_user = owner, а триггер срабатывает только для
-- роли authenticated) — поэтому это ЕДИНСТВЕННЫЙ легальный путь смены
-- is_premium из клиентского кода.
CREATE OR REPLACE FUNCTION public.admin_toggle_premium(p_user_id UUID, p_is_premium BOOLEAN)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  affected INT;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required'
      USING HINT = 'Only users with is_admin=true may change premium status';
  END IF;

  UPDATE public.user_profiles
     SET is_premium = p_is_premium
   WHERE user_id = p_user_id;

  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected = 0 THEN
    RAISE EXCEPTION 'Profile not found for user %', p_user_id;
  END IF;

  RETURN true;
END;
$$;

-- =============================================================================
-- Права: только authenticated, анонимам — нет
-- =============================================================================
REVOKE EXECUTE ON FUNCTION public.is_current_user_admin() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_list_users(INT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_toggle_premium(UUID, BOOLEAN) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_current_user_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_users(INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_toggle_premium(UUID, BOOLEAN) TO authenticated;

-- =============================================================================
-- ФИНАЛЬНАЯ ПРОВЕРКА
-- =============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'admin_list_users'
  ) THEN
    RAISE EXCEPTION 'admin_list_users function was not created';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'admin_toggle_premium'
  ) THEN
    RAISE EXCEPTION 'admin_toggle_premium function was not created';
  END IF;

  RAISE NOTICE '✅ Migration 004 applied: admin RPC ready (SECURITY DEFINER + is_admin check)';
END $$;

-- =============================================================================
-- ПОСТ-ПРИМЕНЕНИЕ: пробы
--   от НЕ-админа:  rpc admin_list_users → ошибка 'Security: admin access required'
--   от админа:     rpc admin_list_users → строки профилей
--   от админа:     rpc admin_toggle_premium → true, is_premium меняется
-- =============================================================================
