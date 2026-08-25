-- =============================================================================
-- INCI Analyzer — Migration 007: CUSTOM KNOWLEDGE OVERLAY (журнал знаний)
-- =============================================================================
-- Версия: 7.0 (August 2026)
-- Применяется ПОСЛЕ 006_verification_queue.sql
-- =============================================================================
-- Шаг 13: единый расширяемый журнал знаний. Админ публикует записи прямо из
-- очереди верификации; клиенты читают их как runtime-оверлей поверх
-- ingredient-knowledge.json (сид) и COSING.
--
-- Приоритеты слоёв анализа (безопасность прежде всего):
--   safety-паттерны (retinoids.ts)  >  custom (эта таблица)  >  JSON-оверлей
--   >  семейные досье  >  COSING.
--   Паттерны беременности НЕ переопределяются ничем — плохая запись не сможет
--   объявить ретинол безопасным.
--
-- Безопасность: чтение публичное (данные знаний не чувствительны),
-- запись/удаление — только SECURITY DEFINER RPC с проверкой is_admin.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.ingredient_knowledge_custom (
  name         TEXT PRIMARY KEY,          -- канонизированное INCI (lowercase)
  data         JSONB NOT NULL,            -- KnowledgeOverlayEntry (см. knowledgeOverlay.ts)
  published_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.ingredient_knowledge_custom ENABLE ROW LEVEL SECURITY;

-- Публичное чтение: знания нужны всем клиентам для анализа.
DROP POLICY IF EXISTS knowledge_custom_public_read ON public.ingredient_knowledge_custom;
CREATE POLICY knowledge_custom_public_read
  ON public.ingredient_knowledge_custom FOR SELECT TO anon, authenticated
  USING (true);
-- INSERT/UPDATE/DELETE политик НЕТ: запись только через RPC ниже.

-- =============================================================================
-- RPC: админ публикует/обновляет запись знания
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

  -- Минимальная серверная валидация: объект, а не массив/строка.
  IF jsonb_typeof(p_data) <> 'object' THEN
    RAISE EXCEPTION 'data must be a json object';
  END IF;

  INSERT INTO public.ingredient_knowledge_custom (name, data, published_by)
  VALUES (v_name, p_data, auth.uid())
  ON CONFLICT (name) DO UPDATE SET
    data       = EXCLUDED.data,
    published_by = EXCLUDED.published_by,
    updated_at = now();
END;
$$;

-- =============================================================================
-- RPC: админ удаляет запись знания
-- =============================================================================
CREATE OR REPLACE FUNCTION public.admin_delete_knowledge(p_name text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required';
  END IF;

  DELETE FROM public.ingredient_knowledge_custom
   WHERE name = lower(trim(p_name));
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_upsert_knowledge(text, jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_delete_knowledge(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_upsert_knowledge(text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_knowledge(text) TO authenticated;

-- =============================================================================
-- ФИНАЛЬНАЯ ПРОВЕРКА
-- =============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'ingredient_knowledge_custom'
  ) THEN
    RAISE EXCEPTION 'ingredient_knowledge_custom table was not created';
  END IF;

  RAISE NOTICE '✅ Migration 007 applied: custom knowledge overlay ready';
END $$;
