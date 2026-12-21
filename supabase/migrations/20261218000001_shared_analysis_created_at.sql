-- =============================================================================
-- INCI Analyzer — FE-01: get_shared_analysis отдаёт реальную дату (created_at)
-- =============================================================================
-- Экран расшаренного разбора фабриковал new Date() для серверных метаданных —
-- гость видел «сегодня» вместо даты владельца. Возвращаем created_at.
-- RETURNS TABLE меняется — Postgres требует DROP (42P13 на CREATE OR REPLACE).
-- =============================================================================

DROP FUNCTION IF EXISTS public.get_shared_analysis(text);

CREATE FUNCTION public.get_shared_analysis(p_share_id text)
RETURNS TABLE (
  share_id text,
  product_name text,
  product_type text,
  overall_score smallint,
  ingredient_count smallint,
  created_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.share_id, s.product_name, s.product_type, s.overall_score,
         s.ingredient_count, s.created_at
  FROM public.shared_analysis s
  WHERE s.share_id = p_share_id
    AND s.expires_at > now()
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.get_shared_analysis(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_analysis(text) TO anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'get_shared_analysis'
  ) THEN
    RAISE EXCEPTION 'get_shared_analysis RPC missing after recreation';
  END IF;
  RAISE NOTICE '✅ get_shared_analysis now returns created_at (real share date)';
END $$;