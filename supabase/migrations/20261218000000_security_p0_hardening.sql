-- =============================================================================
-- INCI Analyzer — SECURITY P0 HARDENING (независимый аудит 12.2026, Этап 1)
-- =============================================================================
-- Закрывает (по матрице аудита):
--   SEC-01 (P0): клиентская правка user_profiles.email → захват чужого аккаунта
--                через telegram-miniapp generateLink. Теперь email/telegram_id/
--                auth_provider/revision защищены триггером, save_user_profile
--                берёт email ТОЛЬКО из auth.users.
--   SEC-02 (P0): клиентская правка telegram_id → перехват Stars-платежей.
--                INSERT-гвард сбрасывает telegram_id, UPDATE-гвард блокирует.
--   SEC-05 (P1): admin_toggle_premium синхронизирует все 3 колонки подписки.
--   SEC-07 (P1): error_logs — WITH CHECK на user_id (конец FK-оракула),
--                rate-limit триггер, серверная очистка url от query/hash.
--   SEC-09 (P2): product_engagement_scores — только админ/service_role;
--                report_* — лимиты массива, строк и счётчиков.
--   SEC-10 (P2): shared_analysis/product_ratings — клиентские политики сняты,
--                доступ через RPC; жёсткий 30-дневный TTL шар.
--   SEC-11 (P2): SET search_path на SECURITY DEFINER/триггерах,
--                (select auth.uid()) в RLS, индекс shared_analysis(created_by).
-- =============================================================================

-- =============================================================================
-- 1. UPDATE-ГВАРД: +email, telegram_id, auth_provider, revision (SEC-01/02)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.prevent_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF OLD.is_admin IS DISTINCT FROM NEW.is_admin
     OR OLD.is_premium IS DISTINCT FROM NEW.is_premium
     OR OLD.subscription_tier IS DISTINCT FROM NEW.subscription_tier
     OR OLD.subscription_expiry IS DISTINCT FROM NEW.subscription_expiry
     OR OLD.email IS DISTINCT FROM NEW.email
     OR OLD.telegram_id IS DISTINCT FROM NEW.telegram_id
     OR OLD.auth_provider IS DISTINCT FROM NEW.auth_provider
     OR OLD.revision IS DISTINCT FROM NEW.revision
  THEN
    RAISE EXCEPTION 'Security: Cannot modify privilege fields via client update'
      USING HINT = 'Use service_role access through Edge Functions or Dashboard';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS block_privilege_escalation ON public.user_profiles;
CREATE TRIGGER block_privilege_escalation
  BEFORE UPDATE OF is_admin, is_premium, subscription_tier, subscription_expiry,
                   email, telegram_id, auth_provider, revision
  ON public.user_profiles
  FOR EACH ROW
  WHEN (pg_catalog.current_user() = 'authenticated'::name
        OR pg_catalog.current_user() LIKE 'authenticator%')
  EXECUTE FUNCTION public.prevent_privilege_escalation();

-- =============================================================================
-- 2. INSERT-ГВАРД: идентичность берётся из auth.users, не из клиента (SEC-02)
-- =============================================================================
-- SECURITY DEFINER нужен, чтобы прочитать auth.users (у authenticated нет
-- прав на схему auth). WHEN-условие триггера ограничивает срабатывание
-- клиентскими ролями: service_role и DEFINER-функции работают как прежде.
CREATE OR REPLACE FUNCTION public.force_safe_privileges()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.is_admin := false;
  NEW.is_premium := false;
  NEW.subscription_tier := 'free';
  NEW.subscription_expiry := NULL;
  -- Привязка Telegram — только через telegram-miniapp (service_role).
  NEW.telegram_id := NULL;
  -- Email и провайдер — из auth-идентичности, а не из клиентского payload:
  -- подстановка чужого email при INSERT больше не проходит.
  NEW.email := (SELECT u.email FROM auth.users u WHERE u.id = NEW.user_id);
  NEW.auth_provider := COALESCE(
    (SELECT u.raw_app_meta_data->>'provider' FROM auth.users u WHERE u.id = NEW.user_id),
    'email'
  );
  NEW.revision := 0;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS force_safe_privileges_insert ON public.user_profiles;
CREATE TRIGGER force_safe_privileges_insert
  BEFORE INSERT ON public.user_profiles
  FOR EACH ROW
  WHEN (pg_catalog.current_user() = 'authenticated'::name
        OR pg_catalog.current_user() LIKE 'authenticator%')
  EXECUTE FUNCTION public.force_safe_privileges();

-- =============================================================================
-- 3. save_user_profile: email ТОЛЬКО из auth.users (SEC-01, RPC-вектор)
-- =============================================================================
-- Триггеры выше не срабатывают для DEFINER-функций, поэтому сам RPC обязан
-- не доверять p_profile->>'email'. Остальная логика (ревизии, allowlist)
-- идентична миграции 20261203000000.
CREATE OR REPLACE FUNCTION public.save_user_profile(
  p_profile jsonb,
  p_expected_revision integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_auth_email text;
  v_revision integer;
  v_existing integer;
  v_profile jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('status', 'unauthenticated');
  END IF;

  IF p_profile IS NULL OR jsonb_typeof(p_profile) <> 'object' THEN
    RAISE EXCEPTION 'Invalid profile payload';
  END IF;

  IF p_expected_revision IS NULL OR p_expected_revision < 0 THEN
    RAISE EXCEPTION 'Invalid expected revision';
  END IF;

  -- SEC-01: единственный доверенный источник e-mail — auth.users.
  SELECT u.email INTO v_auth_email FROM auth.users u WHERE u.id = v_uid;

  INSERT INTO public.user_profiles AS up (
    user_id,
    first_name, last_name, email, age, gender,
    skin_type, sensitivity, concerns, allergies, pregnancy,
    hair_type, hair_thickness, hair_density, scalp_type, curl_type,
    color_treated, hair_concerns,
    strict_mode, show_unknown_ingredients, concentration_unit, show_conflicts,
    language, theme, personalized,
    cosmetic_bag, routine_cards,
    revision
  ) VALUES (
    v_uid,
    p_profile->>'first_name',
    p_profile->>'last_name',
    v_auth_email,
    NULLIF(p_profile->>'age', '')::smallint,
    p_profile->>'gender',
    COALESCE(p_profile->>'skin_type', 'normal'),
    COALESCE(p_profile->>'sensitivity', 'low'),
    CASE WHEN jsonb_typeof(p_profile->'concerns') = 'array'
      THEN ARRAY(SELECT jsonb_array_elements_text(p_profile->'concerns'))
      ELSE '{}'::text[] END,
    CASE WHEN jsonb_typeof(p_profile->'allergies') = 'array'
      THEN ARRAY(SELECT jsonb_array_elements_text(p_profile->'allergies'))
      ELSE '{}'::text[] END,
    COALESCE((p_profile->>'pregnancy')::boolean, false),
    p_profile->>'hair_type',
    p_profile->>'hair_thickness',
    p_profile->>'hair_density',
    p_profile->>'scalp_type',
    p_profile->>'curl_type',
    NULLIF(p_profile->>'color_treated', '')::boolean,
    CASE WHEN jsonb_typeof(p_profile->'hair_concerns') = 'array'
      THEN ARRAY(SELECT jsonb_array_elements_text(p_profile->'hair_concerns'))
      ELSE '{}'::text[] END,
    COALESCE((p_profile->>'strict_mode')::boolean, false),
    COALESCE((p_profile->>'show_unknown_ingredients')::boolean, true),
    COALESCE(p_profile->>'concentration_unit', 'percent'),
    COALESCE((p_profile->>'show_conflicts')::boolean, true),
    COALESCE(p_profile->>'language', 'ru'),
    COALESCE(p_profile->>'theme', 'system'),
    COALESCE((p_profile->>'personalized')::boolean, false),
    COALESCE(p_profile->'cosmetic_bag', '[]'::jsonb),
    p_profile->'routine_cards',
    1
  )
  ON CONFLICT (user_id) DO UPDATE SET
    first_name = EXCLUDED.first_name,
    last_name = EXCLUDED.last_name,
    email = EXCLUDED.email,
    age = EXCLUDED.age,
    gender = EXCLUDED.gender,
    skin_type = EXCLUDED.skin_type,
    sensitivity = EXCLUDED.sensitivity,
    concerns = EXCLUDED.concerns,
    allergies = EXCLUDED.allergies,
    pregnancy = EXCLUDED.pregnancy,
    hair_type = EXCLUDED.hair_type,
    hair_thickness = EXCLUDED.hair_thickness,
    hair_density = EXCLUDED.hair_density,
    scalp_type = EXCLUDED.scalp_type,
    curl_type = EXCLUDED.curl_type,
    color_treated = EXCLUDED.color_treated,
    hair_concerns = EXCLUDED.hair_concerns,
    strict_mode = EXCLUDED.strict_mode,
    show_unknown_ingredients = EXCLUDED.show_unknown_ingredients,
    concentration_unit = EXCLUDED.concentration_unit,
    show_conflicts = EXCLUDED.show_conflicts,
    language = EXCLUDED.language,
    theme = EXCLUDED.theme,
    personalized = EXCLUDED.personalized,
    cosmetic_bag = EXCLUDED.cosmetic_bag,
    routine_cards = EXCLUDED.routine_cards,
    revision = up.revision + 1,
    updated_at = now()
  WHERE up.revision = p_expected_revision
  RETURNING up.revision INTO v_revision;

  IF v_revision IS NULL THEN
    SELECT up.revision INTO v_existing
    FROM public.user_profiles up
    WHERE up.user_id = v_uid;

    IF v_existing IS NULL THEN
      RAISE EXCEPTION 'Profile row missing after revision conflict';
    END IF;

    SELECT jsonb_build_object(
      'first_name', up.first_name,
      'last_name', up.last_name,
      'email', up.email,
      'age', up.age,
      'gender', up.gender,
      'skin_type', up.skin_type,
      'sensitivity', up.sensitivity,
      'concerns', to_jsonb(up.concerns),
      'allergies', to_jsonb(up.allergies),
      'pregnancy', up.pregnancy,
      'hair_type', up.hair_type,
      'hair_thickness', up.hair_thickness,
      'hair_density', up.hair_density,
      'scalp_type', up.scalp_type,
      'curl_type', up.curl_type,
      'color_treated', up.color_treated,
      'hair_concerns', to_jsonb(up.hair_concerns),
      'strict_mode', up.strict_mode,
      'show_unknown_ingredients', up.show_unknown_ingredients,
      'concentration_unit', up.concentration_unit,
      'show_conflicts', up.show_conflicts,
      'language', up.language,
      'theme', up.theme,
      'personalized', up.personalized,
      'cosmetic_bag', up.cosmetic_bag,
      'routine_cards', up.routine_cards,
      'revision', up.revision
    ) INTO v_profile
    FROM public.user_profiles up
    WHERE up.user_id = v_uid;

    RETURN jsonb_build_object(
      'status', 'conflict',
      'revision', v_existing,
      'profile', v_profile
    );
  END IF;

  RETURN jsonb_build_object('status', 'success', 'revision', v_revision);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.save_user_profile(jsonb, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_user_profile(jsonb, integer) TO authenticated;

-- =============================================================================
-- 4. admin_toggle_premium: синхронизация всех 3 колонок (SEC-05)
-- =============================================================================
-- Выдача: is_premium=true + tier='premium' + expiry=NULL (бессрочный админ-грант;
-- клиент трактует NULL как «не истёк»). Отзыв: все три поля сбрасываются —
-- Stars-подписку теперь тоже можно отозвать, и истёкший expiry не мешает выдаче.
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
     SET is_premium = p_is_premium,
         subscription_tier = CASE WHEN p_is_premium THEN 'premium' ELSE 'free' END,
         subscription_expiry = NULL,
         updated_at = now()
   WHERE user_id = p_user_id;

  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected = 0 THEN
    RAISE EXCEPTION 'Profile not found for user %', p_user_id;
  END IF;

  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_toggle_premium(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_toggle_premium(UUID, BOOLEAN) TO authenticated;

-- =============================================================================
-- 5. search_path на handle_new_user и служебных триггерах (SEC-11)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.user_profiles (user_id, email, auth_provider)
  VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_app_meta_data->>'provider', 'email'));
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- =============================================================================
-- 6. error_logs: WITH CHECK на user_id + rate-limit + очистка url (SEC-07)
-- =============================================================================
DROP POLICY IF EXISTS "error_logs_insert_any" ON public.error_logs;
CREATE POLICY "error_logs_insert_any"
  ON public.error_logs FOR INSERT TO anon, authenticated
  WITH CHECK (user_id IS NULL OR user_id = (SELECT auth.uid()));

-- Подделка чужого user_id теперь даёт одинаковый отказ для любого UUID —
-- FK-оракул «существует ли пользователь» закрыт. Частота ограничена триггером:
-- 20 записей/час на аккаунт, 100/час суммарно для анонимов (журнал гостя
-- остаётся рабочим, флуд — нет). SECURITY DEFINER: SELECT-политики у таблицы
-- нет намеренно, считать строки должен владелец.
CREATE OR REPLACE FUNCTION public.limit_error_logs_rate()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  recent integer;
BEGIN
  -- Серверная страховка SEC-07: query/hash (tgWebAppData, access_token)
  -- не попадают в журнал, даже если клиент их прислал.
  NEW.url := split_part(split_part(NEW.url, '#', 1), '?', 1);

  IF NEW.user_id IS NOT NULL THEN
    SELECT count(*) INTO recent FROM public.error_logs
     WHERE user_id = NEW.user_id AND created_at > now() - interval '1 hour';
    IF recent >= 20 THEN
      RAISE EXCEPTION 'error_logs rate limit exceeded (20/hour per user)';
    END IF;
  ELSE
    SELECT count(*) INTO recent FROM public.error_logs
     WHERE user_id IS NULL AND created_at > now() - interval '1 hour';
    IF recent >= 100 THEN
      RAISE EXCEPTION 'error_logs rate limit exceeded (100/hour anonymous)';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS error_logs_rate_limit ON public.error_logs;
CREATE TRIGGER error_logs_rate_limit
  BEFORE INSERT ON public.error_logs
  FOR EACH ROW EXECUTE FUNCTION public.limit_error_logs_rate();

-- =============================================================================
-- 7. report_*: лимиты массива, строк и счётчиков (SEC-09)
-- =============================================================================
-- Клиентские очереди ограничены 300–500 записями на устройство; серверный
-- предел 600 покрывает легитимный пакет и режет флуд. Счётчик записи ≤ 100
-- (реальная сессия столько не набирает), строки — по разумной длине.
CREATE OR REPLACE FUNCTION public.report_unknown_products(entries jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  e jsonb;
  v_query text;
  v_brand text;
  v_count int;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Security: authenticated required';
  END IF;

  IF jsonb_typeof(entries) <> 'array' THEN
    RAISE EXCEPTION 'entries must be a json array';
  END IF;
  IF jsonb_array_length(entries) > 600 THEN
    RAISE EXCEPTION 'too many entries (max 600)';
  END IF;

  FOR e IN SELECT * FROM jsonb_array_elements(entries)
  LOOP
    v_query := trim(regexp_replace(lower(COALESCE(e->>'query', '')), '\s+', ' ', 'g'));
    v_count := GREATEST(1, LEAST(COALESCE((e->>'count')::int, 1), 100));
    v_brand := nullif(trim(regexp_replace(lower(COALESCE(e->>'brand', '')), '\s+', ' ', 'g')), '');
    IF length(v_query) < 3 OR length(v_query) > 200 THEN
      CONTINUE;
    END IF;

    INSERT INTO public.product_verification_queue (query, brand, count)
    VALUES (v_query, left(v_brand, 120), v_count)
    ON CONFLICT (query) DO UPDATE SET
      count     = LEAST(public.product_verification_queue.count + v_count, 1000000),
      last_seen = now(),
      brand     = COALESCE(EXCLUDED.brand, public.product_verification_queue.brand);
  END LOOP;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.report_unknown_products(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_unknown_products(jsonb) TO authenticated;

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
  IF jsonb_array_length(entries) > 600 THEN
    RAISE EXCEPTION 'too many entries (max 600)';
  END IF;

  FOR e IN SELECT * FROM jsonb_array_elements(entries)
  LOOP
    v_name := lower(trim(COALESCE(e->>'name', '')));
    v_count := GREATEST(1, LEAST(COALESCE((e->>'count')::int, 1), 100));
    v_reason := COALESCE(NULLIF(e->>'reason', ''), 'unknown');
    IF v_reason NOT IN ('unknown', 'thin') THEN
      v_reason := 'unknown';
    END IF;
    IF length(v_name) < 3 OR length(v_name) > 200 THEN
      CONTINUE;
    END IF;

    INSERT INTO public.ingredient_verification_queue (name, count, example, reason)
    VALUES (v_name, v_count, left(e->>'example', 500), v_reason)
    ON CONFLICT (name) DO UPDATE SET
      count     = LEAST(public.ingredient_verification_queue.count + v_count, 1000000),
      last_seen = now(),
      example   = COALESCE(EXCLUDED.example, public.ingredient_verification_queue.example),
      reason    = CASE
                    WHEN public.ingredient_verification_queue.reason = 'unknown' THEN 'unknown'
                    ELSE EXCLUDED.reason
                  END;
  END LOOP;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.report_unknown_ingredients(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_unknown_ingredients(jsonb) TO authenticated;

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
  IF jsonb_array_length(entries) > 600 THEN
    RAISE EXCEPTION 'too many entries (max 600)';
  END IF;

  FOR e IN SELECT * FROM jsonb_array_elements(entries)
  LOOP
    v_key   := trim(lower(COALESCE(e->>'productKey', '')));
    v_event := trim(lower(COALESCE(e->>'event', '')));
    -- Накрутка рейтинга: счётчик записи режется до 100 (было 10000).
    v_count := GREATEST(1, LEAST(COALESCE((e->>'count')::int, 1), 100));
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
      left(nullif(trim(lower(COALESCE(e->>'brand', ''))), ''), 120),
      v_event,
      v_count
    )
    ON CONFLICT (day, product_key, event_type) DO UPDATE SET
      count = LEAST(public.product_engagement.count + v_count, 1000000);
  END LOOP;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.report_product_events(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_product_events(jsonb) TO authenticated;

-- =============================================================================
-- 8. product_engagement_scores: только админ или service_role (SEC-09)
-- =============================================================================
-- LANGUAGE sql не умеет RAISE — переводим в plpgsql с гейтом. service_role
-- (офлайн-скрипт mine-product-engagement.ts) определяется по GUC `role`,
-- который PostgREST выставляет вызывающей роли; внутри DEFINER-функции
-- current_user — владелец, не вызывающий.
CREATE OR REPLACE FUNCTION public.product_engagement_scores(window_days integer DEFAULT 90)
RETURNS TABLE (product_key text, score double precision, events bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('role', true) IS DISTINCT FROM 'service_role'
     AND NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Security: admin access required'
      USING HINT = 'Engagement scores are readable by admins and service_role only';
  END IF;

  RETURN QUERY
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
END;
$$;

REVOKE ALL ON FUNCTION public.product_engagement_scores(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.product_engagement_scores(integer) TO authenticated, service_role;

-- =============================================================================
-- 9. shared_analysis: RPC-обёртки + жёсткий 30d TTL (SEC-10)
-- =============================================================================
-- Легаси-уборка ДО создания триггера: вечные шары (expires_at NULL) получают
-- TTL от даты создания, просроченные удаляются.
UPDATE public.shared_analysis
   SET expires_at = created_at + interval '30 days'
 WHERE expires_at IS NULL;
DELETE FROM public.shared_analysis WHERE expires_at < now();

CREATE OR REPLACE FUNCTION public.shared_analysis_enforce_ttl()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  -- INSERT: срок всегда 30 дней от момента создания, клиентское значение
  -- игнорируется. UPDATE: срок НЕ продлевается (иначе шару можно было бы
  -- держать вечно повторяющимися правками).
  IF TG_OP = 'UPDATE' THEN
    NEW.expires_at := OLD.expires_at;
  ELSE
    NEW.expires_at := now() + interval '30 days';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS shared_analysis_ttl ON public.shared_analysis;
CREATE TRIGGER shared_analysis_ttl
  BEFORE INSERT OR UPDATE ON public.shared_analysis
  FOR EACH ROW EXECUTE FUNCTION public.shared_analysis_enforce_ttl();

CREATE INDEX IF NOT EXISTS idx_shared_analysis_created_by
  ON public.shared_analysis (created_by);

-- Запись: created_by = auth.uid(), длина полей ограничена, дубль идемпотентен.
CREATE OR REPLACE FUNCTION public.create_shared_analysis(
  p_share_id text,
  p_product_name text,
  p_product_type text,
  p_overall_score integer,
  p_ingredient_count integer
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Security: authenticated required';
  END IF;
  IF p_share_id IS NULL OR length(p_share_id) < 3 OR length(p_share_id) > 128 THEN
    RAISE EXCEPTION 'Invalid share id';
  END IF;

  INSERT INTO public.shared_analysis
    (share_id, created_by, product_name, product_type, overall_score, ingredient_count)
  VALUES (
    p_share_id,
    v_uid,
    left(COALESCE(p_product_name, 'Product'), 200),
    left(p_product_type, 80),
    CASE WHEN p_overall_score IS NULL THEN NULL
         ELSE GREATEST(0, LEAST(p_overall_score, 10)) END,
    CASE WHEN p_ingredient_count IS NULL THEN NULL
         ELSE GREATEST(0, LEAST(p_ingredient_count, 1000)) END
  )
  ON CONFLICT (share_id) DO NOTHING;

  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_shared_analysis(text, text, text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_shared_analysis(text, text, text, integer, integer) TO authenticated;

-- Чтение: точечно по share_id, только непросроченные. Анониму доступна одна
-- шара по ссылке — но не дамп всей таблицы с UUID авторов.
CREATE OR REPLACE FUNCTION public.get_shared_analysis(p_share_id text)
RETURNS TABLE (
  share_id text,
  product_name text,
  product_type text,
  overall_score smallint,
  ingredient_count smallint
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.share_id, s.product_name, s.product_type, s.overall_score, s.ingredient_count
  FROM public.shared_analysis s
  WHERE s.share_id = p_share_id
    AND s.expires_at > now()
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.get_shared_analysis(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_analysis(text) TO anon, authenticated;

-- Клиентские политики снимаются: чтение/запись только через RPC выше.
-- Владелец по-прежнему может удалить свою шару (GDPR/кнопка «отозвать»).
DROP POLICY IF EXISTS "shared_analysis_public_read" ON public.shared_analysis;
DROP POLICY IF EXISTS "shared_analysis_owner_insert" ON public.shared_analysis;
DROP POLICY IF EXISTS "shared_analysis_owner_delete" ON public.shared_analysis;
CREATE POLICY "shared_analysis_owner_delete"
  ON public.shared_analysis FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = created_by);

-- =============================================================================
-- 10. product_ratings: агрегат вместо дампа строк (SEC-10)
-- =============================================================================
-- Клиентских политик больше нет: публичная агрегация и голосование — через RPC,
-- чужие user_id анониму не видны. (ratingService в текущем клиенте не
-- используется; обёртки сохраняют контракт для будущего возвращения оценок.)
DROP POLICY IF EXISTS "product_ratings_public_read" ON public.product_ratings;
DROP POLICY IF EXISTS "product_ratings_insert_own" ON public.product_ratings;
DROP POLICY IF EXISTS "product_ratings_update_own" ON public.product_ratings;
DROP POLICY IF EXISTS "product_ratings_delete_own" ON public.product_ratings;

CREATE OR REPLACE FUNCTION public.get_product_rating(p_product_hash text)
RETURNS TABLE (avg_rating numeric, votes bigint)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT round(avg(r.rating)::numeric, 2), count(*)
  FROM public.product_ratings r
  WHERE r.product_hash = p_product_hash;
$$;

REVOKE EXECUTE ON FUNCTION public.get_product_rating(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_product_rating(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.rate_product(p_product_hash text, p_rating integer)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Security: authenticated required';
  END IF;
  IF p_product_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid product hash';
  END IF;
  IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN
    RAISE EXCEPTION 'Rating must be 1..5';
  END IF;

  INSERT INTO public.product_ratings (product_hash, user_id, rating)
  VALUES (p_product_hash, v_uid, p_rating)
  ON CONFLICT (product_hash, user_id) DO UPDATE SET
    rating = EXCLUDED.rating,
    updated_at = now();
END;
$$;

REVOKE EXECUTE ON FUNCTION public.rate_product(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rate_product(text, integer) TO authenticated;

-- =============================================================================
-- 11. (select auth.uid()) в клиентских RLS-политиках (SEC-11, производительность)
-- =============================================================================
-- Bare auth.uid() вызывается на каждую строку; обёртка в SELECT кэшируется
-- планировщиком как initplan. Заодно закрывает аудит-замечание по 8 политикам.
DROP POLICY IF EXISTS "user_profiles_select_own" ON public.user_profiles;
CREATE POLICY "user_profiles_select_own"
  ON public.user_profiles FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_profiles_insert_own" ON public.user_profiles;
CREATE POLICY "user_profiles_insert_own"
  ON public.user_profiles FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_profiles_update_own" ON public.user_profiles;
CREATE POLICY "user_profiles_update_own"
  ON public.user_profiles FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "payments_select_own" ON public.payments;
CREATE POLICY "payments_select_own"
  ON public.payments FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- =============================================================================
-- 12. ФИНАЛЬНАЯ ПРОВЕРКА
-- =============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
    WHERE c.relname = 'user_profiles' AND t.tgname = 'block_privilege_escalation'
  ) THEN
    RAISE EXCEPTION 'block_privilege_escalation trigger missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
    WHERE c.relname = 'error_logs' AND t.tgname = 'error_logs_rate_limit'
  ) THEN
    RAISE EXCEPTION 'error_logs_rate_limit trigger missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
    WHERE c.relname = 'shared_analysis' AND t.tgname = 'shared_analysis_ttl'
  ) THEN
    RAISE EXCEPTION 'shared_analysis_ttl trigger missing';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'shared_analysis'
      AND policyname IN ('shared_analysis_public_read', 'shared_analysis_owner_insert')
  ) THEN
    RAISE EXCEPTION 'shared_analysis dump/insert policies must be dropped';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'product_ratings'
  ) THEN
    RAISE EXCEPTION 'product_ratings client policies must be dropped (RPC-only)';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'create_shared_analysis'
  ) THEN
    RAISE EXCEPTION 'create_shared_analysis RPC missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'idx_shared_analysis_created_by'
  ) THEN
    RAISE EXCEPTION 'shared_analysis(created_by) index missing';
  END IF;

  RAISE NOTICE '✅ Security P0 hardening applied: identity guards, RPC-only shares/ratings, rate limits, admin gates';
END $$;

-- =============================================================================
-- ПОСТ-ПРИМЕНЕНИЕ (живые пробы, audit:security):
--   PATCH user_profiles.email/telegram_id/auth_provider/revision → отказ
--   save_user_profile с чужим email в payload → email не меняется
--   rpc product_engagement_scores от не-админа → 'admin access required'
--   INSERT error_logs с чужим user_id → отказ (одинаковый для любого UUID)
--   SELECT shared_analysis/product_ratings анонимом → пусто (политик нет)
--   rpc get_shared_analysis по валидной ссылке → одна строка
-- =============================================================================