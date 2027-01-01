-- =============================================================================
-- INCI Analyzer — Migration: ADMIN CONTROL (правки каталога и объявление)
-- =============================================================================
-- Каталог и тексты приезжают вместе с приложением, поэтому любая мелочь раньше
-- ждала релиза. Две таблицы дают администратору ручки на каждый день:
--   * catalog_overrides — скрыть карточку или поправить её класс цены;
--   * app_notice        — одно объявление на главном экране.
--
-- Безопасность:
--   * читать можно всем: приложение работает и без входа;
--   * менять может только администратор (is_current_user_admin());
--   * длины и значения ограничены: строки читает каждый гость.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.catalog_overrides (
  product_id TEXT PRIMARY KEY CHECK (length(product_id) BETWEEN 3 AND 120),
  hidden     BOOLEAN NOT NULL DEFAULT false,
  price_tier SMALLINT CHECK (price_tier BETWEEN 0 AND 3),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Пустая строка ничего не правит: её надо удалять, а не хранить.
  CONSTRAINT catalog_overrides_not_empty CHECK (hidden OR price_tier IS NOT NULL)
);

COMMENT ON TABLE public.catalog_overrides IS
  'Правки каталога без релиза: скрытые карточки и классы цены';

CREATE TABLE IF NOT EXISTS public.app_notice (
  id         SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  text_ru    TEXT NOT NULL DEFAULT '' CHECK (length(text_ru) <= 240),
  text_en    TEXT NOT NULL DEFAULT '' CHECK (length(text_en) <= 240),
  -- Только раздел приложения или https: схема javascript: сюда не пройдёт.
  link       TEXT NOT NULL DEFAULT ''
             CHECK (length(link) <= 300 AND (link = '' OR link ~ '^/[^/\\]' OR link ~ '^https://[^/\\]')),
  active     BOOLEAN NOT NULL DEFAULT false,
  ends_at    TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT app_notice_active_has_text CHECK (NOT active OR length(btrim(text_ru)) >= 3)
);

COMMENT ON TABLE public.app_notice IS 'Объявление на главном экране, одна строка';

ALTER TABLE public.catalog_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_notice ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "catalog_overrides_read" ON public.catalog_overrides;
CREATE POLICY "catalog_overrides_read"
  ON public.catalog_overrides FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "catalog_overrides_admin_insert" ON public.catalog_overrides;
CREATE POLICY "catalog_overrides_admin_insert"
  ON public.catalog_overrides FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_current_user_admin()));

DROP POLICY IF EXISTS "catalog_overrides_admin_update" ON public.catalog_overrides;
CREATE POLICY "catalog_overrides_admin_update"
  ON public.catalog_overrides FOR UPDATE TO authenticated
  USING ((SELECT public.is_current_user_admin()))
  WITH CHECK ((SELECT public.is_current_user_admin()));

DROP POLICY IF EXISTS "catalog_overrides_admin_delete" ON public.catalog_overrides;
CREATE POLICY "catalog_overrides_admin_delete"
  ON public.catalog_overrides FOR DELETE TO authenticated
  USING ((SELECT public.is_current_user_admin()));

-- Гостю видно только действующее объявление: черновик не его дело.
DROP POLICY IF EXISTS "app_notice_anon_read" ON public.app_notice;
CREATE POLICY "app_notice_anon_read"
  ON public.app_notice FOR SELECT TO anon
  USING (active AND (ends_at IS NULL OR ends_at > now()));

DROP POLICY IF EXISTS "app_notice_auth_read" ON public.app_notice;
CREATE POLICY "app_notice_auth_read"
  ON public.app_notice FOR SELECT TO authenticated
  USING (
    (active AND (ends_at IS NULL OR ends_at > now()))
    OR (SELECT public.is_current_user_admin())
  );

DROP POLICY IF EXISTS "app_notice_admin_insert" ON public.app_notice;
CREATE POLICY "app_notice_admin_insert"
  ON public.app_notice FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_current_user_admin()));

DROP POLICY IF EXISTS "app_notice_admin_update" ON public.app_notice;
CREATE POLICY "app_notice_admin_update"
  ON public.app_notice FOR UPDATE TO authenticated
  USING ((SELECT public.is_current_user_admin()))
  WITH CHECK ((SELECT public.is_current_user_admin()));

DROP TRIGGER IF EXISTS update_catalog_overrides_updated_at ON public.catalog_overrides;
CREATE TRIGGER update_catalog_overrides_updated_at
  BEFORE UPDATE ON public.catalog_overrides
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_app_notice_updated_at ON public.app_notice;
CREATE TRIGGER update_app_notice_updated_at
  BEFORE UPDATE ON public.app_notice
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

REVOKE ALL ON public.catalog_overrides, public.app_notice FROM anon, authenticated;
GRANT SELECT ON public.catalog_overrides, public.app_notice TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.catalog_overrides TO authenticated;
GRANT INSERT, UPDATE ON public.app_notice TO authenticated;
