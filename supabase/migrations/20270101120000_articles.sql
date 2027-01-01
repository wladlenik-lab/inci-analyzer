-- =============================================================================
-- INCI Analyzer — Migration: ARTICLES (лента «Хайп и состав»)
-- =============================================================================
-- Тысяча статей едет вместе с приложением. Таблица дополняет и правит их без
-- релиза: строка с тем же id заменяет статью из приложения, новая добавляется,
-- статус hidden убирает её из ленты.
--
-- Безопасность:
--   * читать можно всё, кроме черновиков; черновики видит только администратор;
--   * менять может только администратор (is_current_user_admin());
--   * у каждого поля есть предел длины: таблицу читают гости, и раздутая строка
--     легла бы на трафик каждого.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.articles (
  id         TEXT PRIMARY KEY CHECK (id ~ '^(product|ingredient|myth|howto|story):[a-z0-9:_.-]{2,150}$'),
  kind       TEXT NOT NULL CHECK (kind IN ('product', 'ingredient', 'myth', 'howto', 'story')),
  title      TEXT NOT NULL DEFAULT '' CHECK (length(title) <= 140),
  lead       TEXT NOT NULL DEFAULT '' CHECK (length(lead) <= 400),
  cover      TEXT NOT NULL DEFAULT 'leaf' CHECK (cover ~ '^[a-z]{2,20}$'),
  product_id TEXT CHECK (product_id IS NULL OR length(product_id) BETWEEN 3 AND 120),
  tags       TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(tags) <= 12),
  body       TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(body) <= 30),
  status     TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'hidden')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT articles_kind_matches_id CHECK (split_part(id, ':', 1) = kind),
  CONSTRAINT articles_size CHECK (
    octet_length(array_to_string(body, ' ')) <= 24000
    AND octet_length(array_to_string(tags, ' ')) <= 1000
  ),
  -- Опубликованное обязано быть статьёй, а не заготовкой.
  CONSTRAINT articles_published_complete CHECK (
    status <> 'published'
    OR (length(btrim(title)) >= 4 AND length(btrim(lead)) >= 10 AND cardinality(body) >= 1)
  )
);

COMMENT ON TABLE public.articles IS
  'Статьи ленты «Хайп и состав»: дополняют и правят встроенные в приложение';

CREATE INDEX IF NOT EXISTS idx_articles_status ON public.articles (status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_created_by ON public.articles (created_by);

ALTER TABLE public.articles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "articles_anon_read" ON public.articles;
CREATE POLICY "articles_anon_read"
  ON public.articles FOR SELECT TO anon
  USING (status <> 'draft');

DROP POLICY IF EXISTS "articles_auth_read" ON public.articles;
CREATE POLICY "articles_auth_read"
  ON public.articles FOR SELECT TO authenticated
  USING (status <> 'draft' OR (SELECT public.is_current_user_admin()));

DROP POLICY IF EXISTS "articles_admin_insert" ON public.articles;
CREATE POLICY "articles_admin_insert"
  ON public.articles FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_current_user_admin()));

DROP POLICY IF EXISTS "articles_admin_update" ON public.articles;
CREATE POLICY "articles_admin_update"
  ON public.articles FOR UPDATE TO authenticated
  USING ((SELECT public.is_current_user_admin()))
  WITH CHECK ((SELECT public.is_current_user_admin()));

DROP POLICY IF EXISTS "articles_admin_delete" ON public.articles;
CREATE POLICY "articles_admin_delete"
  ON public.articles FOR DELETE TO authenticated
  USING ((SELECT public.is_current_user_admin()));

DROP TRIGGER IF EXISTS update_articles_updated_at ON public.articles;
CREATE TRIGGER update_articles_updated_at
  BEFORE UPDATE ON public.articles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

REVOKE ALL ON public.articles FROM anon, authenticated;
GRANT SELECT ON public.articles TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.articles TO authenticated;
