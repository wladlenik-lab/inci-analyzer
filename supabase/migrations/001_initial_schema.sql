-- =============================================================================
-- INCI Analyzer — Minimal Supabase schema (auth + essentials only)
-- Optimized for 7,000 – 10,000 users, 500MB plan
-- =============================================================================
-- Architecture decision:
--   • Ingredient data (COSING 2026, 36k entries) lives in the PWA bundle
--     as static JSON — NO Supabase table needed for ingredients.
--   • Analysis history — stored locally in IndexedDB (full records)
--     with lightweight metadata in Zustand persist (localStorage ~5KB).
--   • Supabase stores ONLY: auth, user_profiles, shared_analysis (optional),
--     progress_entries (optional).
-- =============================================================================

-- =============================================================================
-- 1. USER PROFILES (1 row per auth user — settings, hair profile, cosmetic bag)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  email           TEXT,
  first_name      TEXT DEFAULT '',
  last_name       TEXT DEFAULT '',
  age             SMALLINT,
  gender          TEXT DEFAULT '',
  skin_type       TEXT DEFAULT 'normal',
  sensitivity     TEXT DEFAULT 'low',
  concerns        TEXT[] DEFAULT '{}',
  allergies       TEXT[] DEFAULT '{}',
  pregnancy       BOOLEAN DEFAULT false,
  -- Hair profile
  hair_type       TEXT,
  hair_thickness  TEXT,
  hair_density    TEXT,
  scalp_type      TEXT,
  hair_porosity   TEXT,
  curl_type       TEXT,
  color_treated   BOOLEAN DEFAULT false,
  hair_concerns   TEXT[] DEFAULT '{}',
  -- App settings
  strict_mode     BOOLEAN DEFAULT false,
  show_unknown_ingredients BOOLEAN DEFAULT true,
  concentration_unit TEXT DEFAULT 'percent',
  show_conflicts  BOOLEAN DEFAULT true,
  language        TEXT DEFAULT 'ru',
  theme           TEXT DEFAULT 'system',
  notifications_enabled BOOLEAN DEFAULT true,
  haptics         BOOLEAN DEFAULT true,
  app_lock_enabled BOOLEAN DEFAULT false,
  app_lock_pin_hash TEXT,
  app_lock_timeout_minutes SMALLINT DEFAULT 5,
  -- Cosmetic bag (JSONB array of products)
  cosmetic_bag    JSONB DEFAULT '[]'::jsonb,
  -- Admin/subscription flags
  is_premium      BOOLEAN DEFAULT false,
  is_admin        BOOLEAN DEFAULT false,
  auth_provider   TEXT DEFAULT 'email',
  -- Telegram Stars integration (payment webhook user lookup)
  telegram_id     BIGINT,
  subscription_tier TEXT DEFAULT 'free',
  subscription_expiry TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_user_profiles_user_id ON public.user_profiles (user_id);
CREATE INDEX idx_user_profiles_email ON public.user_profiles (email) WHERE email IS NOT NULL;
CREATE INDEX idx_user_profiles_telegram_id ON public.user_profiles (telegram_id) WHERE telegram_id IS NOT NULL;

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- RLS: user can read/update ONLY own profile
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user_profiles_select_own"
  ON public.user_profiles FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "user_profiles_insert_own"
  ON public.user_profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "user_profiles_update_own"
  ON public.user_profiles FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Admin policies: is_admin users can manage all profiles
CREATE POLICY "user_profiles_admin_select"
  ON public.user_profiles FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE user_id = auth.uid() AND is_admin = true
    )
  );

CREATE POLICY "user_profiles_admin_update"
  ON public.user_profiles FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE user_id = auth.uid() AND is_admin = true
    )
  );

-- Auto-create user_profiles row on new user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.user_profiles (user_id, email, auth_provider)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_app_meta_data->>'provider', 'email')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =============================================================================
-- 2. SHARED ANALYSIS (ephemeral share links — small, optional)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.shared_analysis (
  share_id    TEXT PRIMARY KEY,
  created_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  analysis_data JSONB NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ
);

CREATE INDEX idx_shared_analysis_created_at ON public.shared_analysis (created_at DESC);

ALTER TABLE public.shared_analysis ENABLE ROW LEVEL SECURITY;

CREATE POLICY "shared_analysis_public_read"
  ON public.shared_analysis FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "shared_analysis_owner_insert"
  ON public.shared_analysis FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = created_by);

CREATE POLICY "shared_analysis_owner_update"
  ON public.shared_analysis FOR UPDATE TO authenticated
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

-- =============================================================================
-- 3. PROGRESS ENTRIES (skin progress tracking — optional, per user)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.progress_entries (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id     TEXT NOT NULL,
  analysis_id   TEXT,
  mood_score    SMALLINT,
  symptom_level SMALLINT,
  note          TEXT DEFAULT '',
  photo_url     TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_progress_entries_user_id ON public.progress_entries (user_id);
CREATE INDEX idx_progress_entries_client_id ON public.progress_entries (client_id);
CREATE INDEX idx_progress_entries_created_at ON public.progress_entries (created_at DESC);

ALTER TABLE public.progress_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "progress_entries_select_own"
  ON public.progress_entries FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "progress_entries_insert_own"
  ON public.progress_entries FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "progress_entries_delete_own"
  ON public.progress_entries FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- =============================================================================
-- 4. PAYMENTS (Telegram Stars — dedup + audit trail)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.payments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  telegram_user_id  BIGINT,
  amount            INTEGER NOT NULL,
  currency          TEXT NOT NULL DEFAULT 'XTR',
  status            TEXT NOT NULL DEFAULT 'completed',
  provider_charge_id TEXT NOT NULL UNIQUE,
  payload           TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_payments_user_id ON public.payments (user_id);
CREATE INDEX idx_payments_provider_charge_id ON public.payments (provider_charge_id);

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "payments_select_own"
  ON public.payments FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
