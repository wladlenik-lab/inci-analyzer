-- =============================================================================
-- INCI Analyzer — Migration 013: PRODUCT QUERY QUEUE + очередь причин
-- =============================================================================
-- Версия: 13.0 (October 2026)
-- Применяется ПОСЛЕ 20260905000012_knowledge_override.sql
-- =============================================================================
-- Закрывает две дыры шага 12/13, о которых сказал пользовательский фидбек:
--
--  1. Очередь средств. В `ingredient_verification_queue` попадают только ИМЕНА
--     ингредиентов, а запрос «у меня есть средство X, разбери» и поиск «не
--     нашёл такое в базе» не записывались вовсе. Админ не видел, каких СРЕДСТВ
--     не хватает каталогу, — то есть нечем было пополнять именно каталог.
--
--  2. Причина записи. `reportUnknownIngredients` (имени нет в реестре) и
--     `reportThinIngredients` (имя есть, но без экспертных данных) вызывали одну
--     и ту же агрегацию, и в БД эти два сигнала стали неразличимы. Для первого
--     нужно искать INCI и категория COSING, для второго — только курируемые
--     характеристики; путать их значит верифицировать не то.
--
-- Безопасность — как в 006:
--   * клиентских RLS-политик нет: запись и чтение ТОЛЬКО через RPC;
--   * репорт требует auth.uid() (анонимного спама нет; гости шлют агрегат
--     после логина — см. appStore.loginUser);
--   * админ-чтение/удаление — через is_current_user_admin() (миграция 004).
--
-- Приватность: в таблице лежат обезличенные технические строки (имя средства
-- или марка, которые человек сам ввёл в поиск, и счётчик встреч) — без составов
-- и без связи с аккаунтом. Формулировка согласована с п. 2.3 «Оферты»
-- (src/constants/legal.ts), куда добавлена эта таблица.
-- =============================================================================

-- =============================================================================
-- 1. Причина постановки ингредиента в очередь
-- =============================================================================
ALTER TABLE public.ingredient_verification_queue
  ADD COLUMN IF NOT EXISTS reason TEXT NOT NULL DEFAULT 'unknown';

DO $$
BEGIN
  ALTER TABLE public.ingredient_verification_queue
    ADD CONSTRAINT ingredient_queue_reason_check
    CHECK (reason IN ('unknown', 'thin'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

COMMENT ON COLUMN public.ingredient_verification_queue.reason IS
  'unknown — имени нет в реестре COSING; thin — имя есть, но без экспертных данных';

-- =============================================================================
-- 2. Таблица очереди средств (поисковые запросы без ответа)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.product_verification_queue (
  query     TEXT PRIMARY KEY,            -- нормализованная строка запроса (lowercase)
  brand     TEXT,                        -- марка, если мы её узнали из запроса
  count     INTEGER NOT NULL DEFAULT 1 CHECK (count > 0),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_queue_count
  ON public.product_verification_queue (count DESC, last_seen DESC);

ALTER TABLE public.product_verification_queue ENABLE ROW LEVEL SECURITY;
-- Политик НЕТ намеренно: доступ только через RPC ниже.

-- =============================================================================
-- RPC: приём агрегата неизвестных средств (upsert-суммирование)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.report_unknown_products(entries jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  e jsonb;
  v_query text;
  v_count int;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Security: authenticated required';
  END IF;

  IF jsonb_typeof(entries) <> 'array' THEN
    RAISE EXCEPTION 'entries must be a json array';
  END IF;

  FOR e IN SELECT * FROM jsonb_array_elements(entries)
  LOOP
    -- Схлопываем пробелы: «  mamonde   умывалка » и «mamonde умывалка» — один спрос.
    v_query := trim(regexp_replace(lower(COALESCE(e->>'query', '')), '\s+', ' ', 'g'));
    v_count := GREATEST(1, COALESCE((e->>'count')::int, 1));
    IF length(v_query) < 3 THEN
      CONTINUE;
    END IF;

    INSERT INTO public.product_verification_queue (query, brand, count)
    VALUES (
      v_query,
      nullif(trim(regexp_replace(lower(COALESCE(e->>'brand', '')), '\s+', ' ', 'g')), ''),
      v_count
    )
    ON CONFLICT (query) DO UPDATE SET
      count     = LEAST(public.product_verification_queue.count + v_count, 1000000),
      last_seen = now(),
      brand     = COALESCE(EXCLUDED.brand, public.product_verification_queue.brand);
  END LOOP;
END;
$$;

-- =============================================================================
-- RPC: приём агрегата ингредиентов (переопределение 006 — добавлен reason)
-- Сигнатура не меняется, поэтому существующие клиенты не ломаются: отсутствующий
-- reason читается как 'unknown', то есть как и читался до этой миграции.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.report_unknown_ingredients(entries jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  e jsonb;
  v_name text;
  v_count int;
  v_reason text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Security: authenticated required';
  END IF;

  IF jsonb_typeof(entries) <> 'array' THEN
    RAISE EXCEPTION 'entries must be a json array';
  END IF;

  FOR e IN SELECT * FROM jsonb_array_elements(entries)
  LOOP
    v_name := lower(trim(COALESCE(e->>'name', '')));
    v_count := GREATEST(1, COALESCE((e->>'count')::int, 1));
    v_reason := COALESCE(NULLIF(e->>'reason', ''), 'unknown');
    IF v_reason NOT IN ('unknown', 'thin') THEN
      v_reason := 'unknown';
    END IF;
    IF length(v_name) < 3 THEN
      CONTINUE;
    END IF;

    INSERT INTO public.ingredient_verification_queue (name, count, example, reason)
    VALUES (v_name, v_count, e->>'example', v_reason)
    ON CONFLICT (name) DO UPDATE SET
      count     = LEAST(public.ingredient_verification_queue.count + v_count, 1000000),
      last_seen = now(),
      example   = COALESCE(EXCLUDED.example, public.ingredient_verification_queue.example),
      -- «нет в реестре» важнее «есть, но тоще»: если имя встречалось обоими
      -- путями, чинить надо первое (без него второе бессмысленно).
      reason    = CASE
                    WHEN public.ingredient_verification_queue.reason = 'unknown' THEN 'unknown'
                    ELSE EXCLUDED.reason
                  END;
  END LOOP;
END;
$$;

-- =============================================================================
-- RPC: админ-чтение очереди средств (топ по частоте)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.admin_list_product_queue(p_limit int DEFAULT 100)
RETURNS TABLE (query text, brand text, count int, last_seen timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required';
  END IF;

  RETURN QUERY
    SELECT q.query, q.brand, q.count, q.last_seen
    FROM public.product_verification_queue q
    ORDER BY q.count DESC, q.last_seen DESC
    LIMIT GREATEST(1, LEAST(p_limit, 500));
END;
$$;

-- =============================================================================
-- RPC: админ удаляет обработанную запись очереди средств
-- =============================================================================
CREATE OR REPLACE FUNCTION public.admin_remove_product_entry(p_query text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required';
  END IF;

  DELETE FROM public.product_verification_queue
   WHERE query = trim(regexp_replace(lower(COALESCE(p_query, '')), '\s+', ' ', 'g'));
END;
$$;

-- =============================================================================
-- RPC: админ-чтение очереди ингредиентов теперь отдаёт и reason
-- Postgres не позволяет менять RETURN-тип на месте (42P13) — пересоздаём.
-- =============================================================================
DROP FUNCTION IF EXISTS public.admin_list_verification_queue(int);

CREATE FUNCTION public.admin_list_verification_queue(p_limit int DEFAULT 100)
RETURNS TABLE (name text, count int, last_seen timestamptz, example text, reason text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required';
  END IF;

  RETURN QUERY
    SELECT q.name, q.count, q.last_seen, q.example, q.reason
    FROM public.ingredient_verification_queue q
    ORDER BY q.count DESC, q.last_seen DESC
    LIMIT GREATEST(1, LEAST(p_limit, 500));
END;
$$;

-- =============================================================================
-- Права: репорт — всем авторизованным; админ-RPC — тоже authenticated
-- (внутри проверяется is_current_user_admin()).
-- =============================================================================
REVOKE EXECUTE ON FUNCTION public.report_unknown_products(jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.report_unknown_ingredients(jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_list_product_queue(int) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_remove_product_entry(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_list_verification_queue(int) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.report_unknown_products(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_unknown_ingredients(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_product_queue(int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_remove_product_entry(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_verification_queue(int) TO authenticated;

-- =============================================================================
-- ФИНАЛЬНАЯ ПРОВЕРКА
-- =============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'product_verification_queue'
  ) THEN
    RAISE EXCEPTION 'product_verification_queue table was not created';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'ingredient_verification_queue'
      AND column_name = 'reason'
  ) THEN
    RAISE EXCEPTION 'reason column was not added to ingredient_verification_queue';
  END IF;

  RAISE NOTICE '✅ Migration 013 applied: product queue + ingredient reason ready';
END $$;
