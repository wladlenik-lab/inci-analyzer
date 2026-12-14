-- =============================================================================
-- INCI Analyzer — Stage 5: atomic profile sync with optimistic revision
-- =============================================================================
-- Adds:
--   * user_profiles.revision       — optimistic concurrency token
--   * user_profiles.personalized   — syncable "profile filled consciously" flag
--   * save_user_profile RPC        — ONE transaction for the full profile DTO
--
-- Security:
--   * SECURITY DEFINER with pinned search_path; writes only auth.uid()'s row.
--   * Explicit column allowlist: privilege/subscription fields are NEVER taken
--     from the client payload.
--   * EXECUTE revoked from PUBLIC/anon, granted only to authenticated.
-- =============================================================================

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS personalized BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.user_profiles
  DROP CONSTRAINT IF EXISTS user_profiles_revision_nonnegative;
ALTER TABLE public.user_profiles
  ADD CONSTRAINT user_profiles_revision_nonnegative CHECK (revision >= 0);

-- =============================================================================
-- RPC: save_user_profile(p_profile jsonb, p_expected_revision integer)
-- Returns {status:'success', revision} | {status:'conflict', revision, profile}
--         | {status:'unauthenticated'}
-- =============================================================================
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
    p_profile->>'email',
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

-- =============================================================================
-- Privileges: authenticated only, never PUBLIC/anon
-- =============================================================================
REVOKE EXECUTE ON FUNCTION public.save_user_profile(jsonb, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_user_profile(jsonb, integer) TO authenticated;

-- =============================================================================
-- Final verification
-- =============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'user_profiles' AND column_name = 'revision'
  ) THEN
    RAISE EXCEPTION 'user_profiles.revision was not created';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'save_user_profile'
  ) THEN
    RAISE EXCEPTION 'save_user_profile function was not created';
  END IF;

  RAISE NOTICE 'Migration applied: atomic revisioned profile sync ready';
END $$;
