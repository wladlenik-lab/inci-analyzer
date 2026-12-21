-- =============================================================================
-- INCI Analyzer — Migration: EDITORIAL SPOTLIGHTS ("Хайп vs Состав", 9.8)
-- =============================================================================
-- Stores curated trending / OliveYoung / viral cosmetic releases for the
-- "Hype vs Formula" digest. Scores and verdicts are NEVER hardcoded by editors
-- — clients compute them live from `raw_inci` via the analyzer engine.
--
-- Security:
--   * Public (anon + authenticated) may SELECT published rows only.
--   * INSERT / UPDATE / DELETE restricted strictly to `is_current_user_admin()`.
--   * Length CHECK constraints bound row growth.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.editorial_spotlights (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug               TEXT NOT NULL UNIQUE
                       CHECK (length(trim(slug)) BETWEEN 2 AND 100 AND slug ~ '^[a-z0-9-]+$'),
  brand              TEXT NOT NULL CHECK (length(trim(brand)) BETWEEN 1 AND 100),
  product_name       TEXT NOT NULL CHECK (length(trim(product_name)) BETWEEN 2 AND 160),
  product_type       TEXT NOT NULL CHECK (length(trim(product_type)) BETWEEN 2 AND 40),
  catalog_product_id TEXT CHECK (catalog_product_id IS NULL OR length(catalog_product_id) <= 120),
  raw_inci           TEXT NOT NULL CHECK (length(trim(raw_inci)) BETWEEN 10 AND 6000),
  trend_tag          TEXT NOT NULL
                       CHECK (trend_tag IN ('oliveyoung', 'viral', 'new_launch', 'cult_classic')),
  hype_context_ru    TEXT NOT NULL CHECK (length(trim(hype_context_ru)) BETWEEN 4 AND 300),
  hype_context_en    TEXT NOT NULL CHECK (length(trim(hype_context_en)) BETWEEN 4 AND 300),
  editor_note_ru     TEXT NOT NULL CHECK (length(trim(editor_note_ru)) BETWEEN 4 AND 500),
  editor_note_en     TEXT NOT NULL CHECK (length(trim(editor_note_en)) BETWEEN 4 AND 500),
  published          BOOLEAN NOT NULL DEFAULT true,
  published_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by         UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_editorial_spotlights_published
  ON public.editorial_spotlights (published, published_at DESC);

ALTER TABLE public.editorial_spotlights ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "editorial_spotlights_public_read" ON public.editorial_spotlights;
CREATE POLICY "editorial_spotlights_public_read"
  ON public.editorial_spotlights FOR SELECT TO anon, authenticated
  USING (published = true OR public.is_current_user_admin());

DROP POLICY IF EXISTS "editorial_spotlights_admin_insert" ON public.editorial_spotlights;
CREATE POLICY "editorial_spotlights_admin_insert"
  ON public.editorial_spotlights FOR INSERT TO authenticated
  WITH CHECK (public.is_current_user_admin());

DROP POLICY IF EXISTS "editorial_spotlights_admin_update" ON public.editorial_spotlights;
CREATE POLICY "editorial_spotlights_admin_update"
  ON public.editorial_spotlights FOR UPDATE TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

DROP POLICY IF EXISTS "editorial_spotlights_admin_delete" ON public.editorial_spotlights;
CREATE POLICY "editorial_spotlights_admin_delete"
  ON public.editorial_spotlights FOR DELETE TO authenticated
  USING (public.is_current_user_admin());

DROP TRIGGER IF EXISTS update_editorial_spotlights_updated_at ON public.editorial_spotlights;
CREATE TRIGGER update_editorial_spotlights_updated_at
  BEFORE UPDATE ON public.editorial_spotlights
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

GRANT SELECT ON public.editorial_spotlights TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.editorial_spotlights TO authenticated;
