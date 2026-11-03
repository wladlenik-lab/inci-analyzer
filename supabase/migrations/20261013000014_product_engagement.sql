-- =============================================================================
-- INCI Analyzer — Migration 014: ANONYMOUS PRODUCT ENGAGEMENT (реальный спрос)
-- =============================================================================
-- Версия: 14.0 (October 2026)
-- Применяется ПОСЛЕ 20261007000013_product_queue.sql
-- =============================================================================
-- Зачем. Сортировка «по популярности» в «Мэтче» строилась на синтетике:
-- `pop = класс бренда + число магазинов + флаг seed`, и у 936 карточек из 1413
-- это одно и то же число 40. На практике «по популярности» означало «по id
-- каталога», и человек получал один и тот же список на любом запросе (фидбек
-- 13.10.2026). Чтобы порядок можно было честно назвать востребованностью, нужен
-- наблюдённый отклик людей, а не выдуманный балл.
--
-- Что пишется. ТОЛЬКО агрегаты: день, карточка, тип действия, счётчик.
--   * ни user_id, ни сессии — строки нельзя связать с аккаунтом;
--   * ни строки поиска — запрос живёт в `product_verification_queue` (013),
--     здесь только id карточки каталога;
--   * счётчик режется на сервере, а не доверяет клиенту.
--
-- Как читается. `product_engagement_scores(window_days)` отдаёт нормированный
-- 0..1 балл по карточке; его забирает офлайн-скрипт
-- (scripts/mine-product-engagement.ts) и передаёт сборщику каталога как фактор
-- `observed`. Из приложения балл не запрашивается: ранжирование живёт в
-- собранном JSON, а не в сети (весь Match — deterministic, без LLM и без fetch).
--
-- Безопасность — как в 006 и 013:
--   * клиентских RLS-политик нет: запись и чтение ТОЛЬКО через RPC;
--   * репорт требует auth.uid() (анонимного флуда нет; гость копит локально и
--     отправляет пакет после логина);
--   * админ-чтение — через is_current_user_admin() (миграция 004).
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.product_engagement (
  day         DATE        NOT NULL,
  product_key TEXT        NOT NULL,
  brand_key   TEXT,
  event_type  TEXT        NOT NULL,
  count       INTEGER     NOT NULL DEFAULT 1 CHECK (count > 0),
  PRIMARY KEY (day, product_key, event_type),
  CONSTRAINT product_engagement_event_check
    CHECK (event_type IN ('card_view', 'add_bag', 'wishlist', 'compare', 'routine_pick', 'copy_name'))
);

CREATE INDEX IF NOT EXISTS idx_product_engagement_product
  ON public.product_engagement (product_key, event_type);

ALTER TABLE public.product_engagement ENABLE ROW LEVEL SECURITY;
-- Политик НЕТ намеренно: прямого доступа к таблице нет ни у кого, кроме RPC.

COMMENT ON TABLE public.product_engagement IS
  'Обезличенные агрегаты отклика в «Мэтче» (день × карточка × действие × счётчик).'
  ' Ни user_id, ни строк запросов: связать строку с человеком невозможно.';

-- =============================================================================
-- RPC: приём агрегата отклика (upsert-суммирование по дням)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.report_product_events(entries jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  e jsonb;
  v_day date;
  v_key text;
  v_event text;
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
    v_key   := trim(lower(COALESCE(e->>'productKey', '')));
    v_event := trim(lower(COALESCE(e->>'event', '')));
    v_count := GREATEST(1, LEAST(COALESCE((e->>'count')::int, 1), 10000));
    -- Дата берётся из клиента только в разумных пределах: будущее и далёкое
    -- прошлое означали бы подделку исторического ряда, а не наблюдение.
    v_day   := COALESCE((e->>'day')::date, CURRENT_DATE);
    IF v_day < CURRENT_DATE - 30 OR v_day > CURRENT_DATE THEN
      v_day := CURRENT_DATE;
    END IF;
    IF length(v_key) < 3 OR length(v_key) > 120 THEN
      CONTINUE;
    END IF;
    IF v_event NOT IN ('card_view', 'add_bag', 'wishlist', 'compare', 'routine_pick', 'copy_name') THEN
      CONTINUE;
    END IF;

    INSERT INTO public.product_engagement (day, product_key, brand_key, event_type, count)
    VALUES (
      v_day,
      v_key,
      nullif(trim(lower(COALESCE(e->>'brand', ''))), ''),
      v_event,
      v_count
    )
    ON CONFLICT (day, product_key, event_type) DO UPDATE SET
      count = LEAST(public.product_engagement.count + v_count, 1000000);
  END LOOP;
END;
$$;

-- =============================================================================
-- RPC: свёртка за окно → нормированный балл 0..1 по карточке
-- =============================================================================
-- Веса действий отражают силу намерения, а не частоту: положить в косметичку —
-- более явный сигнал, чем открыть карточку. `copy_name` весит больше `card_view`
-- специально: это человек собирается покупать именно это средство.
CREATE OR REPLACE FUNCTION public.product_engagement_scores(window_days integer DEFAULT 90)
RETURNS TABLE (product_key text, score double precision, events bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH weighted AS (
    SELECT
      g.product_key,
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
      ) AS weight,
      SUM(g.count) AS events
    FROM public.product_engagement g
    WHERE g.day >= CURRENT_DATE - GREATEST(1, LEAST(window_days, 365))
    GROUP BY g.product_key
  ),
  ranked AS (
    SELECT product_key, weight, events,
           MAX(weight) OVER () AS top_weight
    FROM weighted
  )
  SELECT product_key,
         CASE WHEN top_weight > 0 THEN weight / top_weight ELSE 0 END,
         events
  FROM ranked
  ORDER BY weight DESC, product_key;
$$;

REVOKE ALL ON FUNCTION public.product_engagement_scores(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.product_engagement_scores(integer) TO authenticated, service_role;

-- =============================================================================
-- Права на приём отклика (дополнение 16.10.2026, ревью перед применением).
-- Выше был REVOKE/GRANT только для product_engagement_scores, а для
-- report_product_events — нет. PL/pgSQL-функция по умолчанию выдаёт EXECUTE роли
-- PUBLIC, то есть и анониму: внутренняя проверка auth.uid() её и останавливала,
-- но policy миграции 013 («клиентский доступ только через явно выданные права»)
-- требовала закрыть и это. Аноним по-прежнему не может писать в агрегаты.
-- =============================================================================
REVOKE EXECUTE ON FUNCTION public.report_product_events(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_product_events(jsonb) TO authenticated;

-- Проверка: у приёма событий нет прав у PUBLIC/anon, есть у authenticated.
DO $$
BEGIN
  IF has_function_privilege('anon', 'public.report_product_events(jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'report_product_events must not be executable by anon';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.report_product_events(jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'report_product_events must be executable by authenticated';
  END IF;
  RAISE NOTICE '✅ Migration 014 applied: engagement aggregates + rights ready';
END $$;
