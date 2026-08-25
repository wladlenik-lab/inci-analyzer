-- =============================================================================
-- INCI Analyzer — Migration 003: PRODUCT RATINGS + TTL CLEANUP (pg_cron)
-- =============================================================================
-- Версия: 3.0 (August 2026)
-- Применяется ПОСЛЕ 002_security_cleanup.sql
-- =============================================================================
-- Что делает (по итогам аудита 11.08.2026):
--   H1: product_ratings — используется ratingService.ts, но отсутствовала в
--       миграциях (чистый деплой = сломанные оценки). Таблица создаётся
--       идемпотентно: в живой БД она уже есть как наследие старой схемы,
--       поэтому ALTER'ы доводят её до нужного состояния, а данные сохраняются.
--   M1: pg_cron-очистка просроченных shared_analysis (expires_at стоял,
--       но ничто не удаляло) и error_logs старше 30 дней.
-- =============================================================================

-- =============================================================================
-- ЭТАП 1: PRODUCT RATINGS
-- =============================================================================
-- Контракт из src/services/ratingService.ts:
--   SELECT rating WHERE product_hash = ...              (публичная агрегация)
--   SELECT rating WHERE product_hash AND user_id = me   (свой голос)
--   UPSERT { product_hash, user_id, rating, updated_at }
--          ON CONFLICT (product_hash, user_id)
-- product_hash: SHA-256 hex от (rawComposition + productType) на клиенте = 64 символа.
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.product_ratings (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_hash TEXT NOT NULL,
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating       SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- один голос на пользователя на продукт (upsert в ratingService.ts)
  UNIQUE (product_hash, user_id)
);

-- Доводим legacy-таблицу до контракта, если она уже существовала
ALTER TABLE public.product_ratings ALTER COLUMN user_id SET NOT NULL;

-- Удаляем legacy-политики с ролью {public} (остаток старой схемы,
-- обнаружен аудитом-ревизией 11.08.2026): дублируют новые политики,
-- но распространены на anon — потенциальная дыра.
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'product_ratings'
      AND roles::text = '{public}'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.product_ratings', r.policyname);
  END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS idx_product_ratings_hash ON public.product_ratings (product_hash);
CREATE INDEX IF NOT EXISTS idx_product_ratings_user_id ON public.product_ratings (user_id);

ALTER TABLE public.product_ratings ENABLE ROW LEVEL SECURITY;

-- Агрегация оценок видна всем (карточка результата), в т.ч. гостям
DROP POLICY IF EXISTS "product_ratings_public_read" ON public.product_ratings;
CREATE POLICY "product_ratings_public_read"
  ON public.product_ratings FOR SELECT TO anon, authenticated
  USING (true);

-- Голосовать могут только авторизованные, только за себя
DROP POLICY IF EXISTS "product_ratings_insert_own" ON public.product_ratings;
CREATE POLICY "product_ratings_insert_own"
  ON public.product_ratings FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "product_ratings_update_own" ON public.product_ratings;
CREATE POLICY "product_ratings_update_own"
  ON public.product_ratings FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "product_ratings_delete_own" ON public.product_ratings;
CREATE POLICY "product_ratings_delete_own"
  ON public.product_ratings FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Автообновление updated_at
DROP TRIGGER IF EXISTS update_product_ratings_updated_at ON public.product_ratings;
CREATE TRIGGER update_product_ratings_updated_at
  BEFORE UPDATE ON public.product_ratings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- ЭТАП 2: PG_CRON — ОЧИСТКА ПРОСРОЧЕННЫХ ДАННЫХ
-- =============================================================================
-- Supabase: расширение pg_cron доступно на всех платных тарифах;
-- на Free-тарифе блок ниже можно закомментировать и чистить вручную.
-- =============================================================================
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- shared_analysis: удаляем просроченные (expires_at по умолчанию = +30 дней)
SELECT cron.schedule(
  'cleanup_expired_shared_analysis',
  '17 3 * * *', -- ежедневно в 03:17 UTC (вне пиковых нагрузок cron)
  $$DELETE FROM public.shared_analysis
    WHERE expires_at IS NOT NULL AND expires_at < now()$$
);

-- error_logs: журнал крашей храним 30 дней
SELECT cron.schedule(
  'cleanup_old_error_logs',
  '23 3 * * *',
  $$DELETE FROM public.error_logs WHERE created_at < now() - INTERVAL '30 days'$$
);

-- =============================================================================
-- ЭТАП 3: ФИНАЛЬНАЯ ПРОВЕРКА
-- =============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'product_ratings'
  ) THEN
    RAISE EXCEPTION 'product_ratings table was not created';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'product_ratings_product_hash_user_id_key'
  ) THEN
    RAISE EXCEPTION 'product_ratings UNIQUE (product_hash, user_id) constraint missing';
  END IF;

  RAISE NOTICE '✅ Migration 003 applied: product_ratings formalized, pg_cron cleanup scheduled';
END $$;
