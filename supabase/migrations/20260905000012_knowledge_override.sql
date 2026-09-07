-- =============================================================================
-- INCI Analyzer — Migration 012: KNOWLEDGE OVERRIDE SEMANTICS (Волна 3)
-- =============================================================================
-- Версия: 12.0 (September 2026)
-- Применяется ПОСЛЕ 011_unique_telegram_id.sql
-- =============================================================================
-- Превращает ingredient_knowledge_custom из слоя «только новые записи» в
-- полноценный field-level OVERRIDE поверх COSING:
--   * частичный JSONB-мерж (data || new) вместо полной замены — админ может
--     прислать только { pregnancySafe: false } и остальные поля сохранятся;
--   * версионирование (version) и заметка (note) для аудит-следа правок.
--
-- Клиент (src/services/ingredientDbService.ts mergeCustomInto) применяет только
-- заданные поля поверх записи COSING, поэтому один и тот же ингредиент показывает
-- ОДИНАКОВЫЕ данные и в анализе продукта, и в своей карточке (устраняет
-- рассогласование приоритетов COSING>custom vs custom>COSING).
--
-- Приоритет слоёв (безопасность прежде всего):
--   safety-паттерны (retinoids.ts) > custom (эта таблица) > JSON-оверлей
--   > семейные досье > COSING. Паттерны беременности НЕ переопределяются ничем.
--
-- Free-tier: таблица ограничена числом курируемых записей (PK name), без
-- per-user роста. Безопасность: публичное чтение, запись только через RPC ниже.
-- =============================================================================

ALTER TABLE public.ingredient_knowledge_custom
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.ingredient_knowledge_custom
  ADD COLUMN IF NOT EXISTS note TEXT;

-- =============================================================================
-- RPC: админ публикует/ОБНОВЛЯЕТ запись знания (частичный JSONB-мерж)
-- Сигнатура НЕ меняется (p_name, p_data) — существующий publish-флоу не ломается.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.admin_upsert_knowledge(p_name text, p_data jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required';
  END IF;

  v_name := lower(trim(COALESCE(p_name, '')));
  IF length(v_name) < 3 THEN
    RAISE EXCEPTION 'name must be at least 3 chars';
  END IF;

  IF jsonb_typeof(p_data) <> 'object' THEN
    RAISE EXCEPTION 'data must be a json object';
  END IF;

  INSERT INTO public.ingredient_knowledge_custom (name, data, published_by, version)
  VALUES (v_name, p_data, auth.uid(), 1)
  ON CONFLICT (name) DO UPDATE SET
    -- Частичный мерж: присланные поля перезаписывают старые, незаполненные сохраняются.
    data         = public.ingredient_knowledge_custom.data || EXCLUDED.data,
    published_by = EXCLUDED.published_by,
    version      = public.ingredient_knowledge_custom.version + 1,
    updated_at   = now();
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_upsert_knowledge(text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_upsert_knowledge(text, jsonb) TO authenticated;

-- =============================================================================
-- ФИНАЛЬНАЯ ПРОВЕРКА
-- =============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'ingredient_knowledge_custom'
      AND column_name = 'version'
  ) THEN
    RAISE EXCEPTION 'version column was not added to ingredient_knowledge_custom';
  END IF;

  RAISE NOTICE 'Migration 012 applied: knowledge override semantics (partial JSONB merge + versioning)';
END $$;
