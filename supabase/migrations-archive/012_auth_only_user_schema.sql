-- =============================================================================
-- Migration 012: Auth-Only User Schema (COSING-First Architecture)
-- Creates minimal tables for user data: profiles, routines, analyses, ratings
-- Target size: ~40 MB for 7,000 users (down from 790 MB with ingredients)
--
-- This migration supports the new COSING-local architecture where ALL
-- ingredient data lives in PWA bundle (src/data/cosing.json), and Supabase
-- is used ONLY for authentication and user-generated content.
-- =============================================================================

-- =============================================================================
-- PART 1: USER PROFILES
-- Stores user preferences, skin/hair profile, concerns, allergies
-- Size estimate: ~1 MB for 7,000 users (~150 bytes/user)
-- =============================================================================

CREATE TABLE IF NOT EXISTS user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Basic info
  name TEXT,
  age INTEGER CHECK (age > 0 AND age < 150),
  gender TEXT CHECK (gender IN ('male', 'female', 'non-binary', 'prefer-not-to-say')),

  -- Skin profile
  skin_type TEXT CHECK (skin_type IN ('normal', 'dry', 'oily', 'combination', 'sensitive')),
  sensitivity TEXT CHECK (sensitivity IN ('low', 'medium', 'high')),
  concerns TEXT[] DEFAULT '{}',  -- ['acne', 'aging', 'pigmentation', 'hydration', 'barrier', 'brightening']

  -- Hair profile
  hair_type TEXT CHECK (hair_type IN ('straight', 'wavy', 'curly', 'coily')),
  hair_thickness TEXT CHECK (hair_thickness IN ('fine', 'medium', 'thick')),
  hair_density TEXT CHECK (hair_density IN ('low', 'medium', 'high')),
  hair_porosity TEXT CHECK (hair_porosity IN ('low', 'medium', 'high')),
  scalp_type TEXT CHECK (scalp_type IN ('normal', 'dry', 'oily', 'sensitive', 'dandruff')),
  curl_type TEXT,  -- 2A-4C classification
  is_colored BOOLEAN DEFAULT false,
  hair_concerns TEXT[] DEFAULT '{}',  -- ['growth', 'breakage', 'dryness', 'frizz', etc.]

  -- Safety flags
  is_pregnant BOOLEAN DEFAULT false,
  strict_mode BOOLEAN DEFAULT false,
  allergies TEXT[] DEFAULT '{}',  -- user-entered allergen names

  -- Preferences
  language TEXT DEFAULT 'ru' CHECK (language IN ('ru', 'en')),
  theme TEXT DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
  concentration_format TEXT DEFAULT 'percent' CHECK (concentration_format IN ('percent', 'ratio', 'ppm')),
  show_unknown_ingredients BOOLEAN DEFAULT true,

  -- Subscription
  subscription_tier TEXT DEFAULT 'free' CHECK (subscription_tier IN ('free', 'pro', 'premium')),
  subscription_expires_at TIMESTAMPTZ,
  stars_balance INTEGER DEFAULT 0,  -- Telegram Stars balance

  -- Security
  pin_hash TEXT,
  pin_timeout_minutes INTEGER DEFAULT 5 CHECK (pin_timeout_minutes IN (5, 15, 30)),

  -- Metadata
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- RLS: Users can only see/edit their own profile
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile" ON user_profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON user_profiles
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile" ON user_profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

-- Index for fast profile lookup
CREATE INDEX idx_user_profiles_subscription ON user_profiles(subscription_tier, subscription_expires_at);

-- =============================================================================
-- PART 2: USER ROUTINES (Cosmetic Bag)
-- Stores user skincare/haircare routines with products and scheduling
-- Size estimate: ~10 MB for 7,000 users (~3-5 routines per user, ~500 bytes each)
-- =============================================================================

CREATE TABLE IF NOT EXISTS user_routines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Routine metadata
  name TEXT NOT NULL,  -- "Утренняя рутина", "Вечерняя рутина", "Летняя рутина"
  is_active BOOLEAN DEFAULT true,
  routine_type TEXT DEFAULT 'face' CHECK (routine_type IN ('face', 'hair', 'body')),

  -- Products in routine
  items JSONB DEFAULT '[]'::jsonb,
  -- Structure: [
  --   {
  --     "id": "uuid",
  --     "name": "Product Name",
  --     "type": "serum",
  --     "composition": "AQUA, NIACINAMIDE, ...",
  --     "timeOfDay": "am|pm|both|shelf",
  --     "order": 1,
  --     "archived": false,
  --     "expiryDate": "2026-12-31",
  --     "score": 85
  --   }
  -- ]

  -- Schedule (for weekly rotation)
  schedule JSONB DEFAULT '{}'::jsonb,
  -- Structure: { "monday": ["productId1", "productId2"], "tuesday": [...], ... }

  -- Analysis cache (computed by frontend)
  health_status TEXT DEFAULT 'unknown' CHECK (health_status IN ('good', 'warning', 'critical', 'unknown')),
  conflicts_count INTEGER DEFAULT 0,
  synergies_count INTEGER DEFAULT 0,
  last_analyzed_at TIMESTAMPTZ,

  -- Metadata
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- RLS: Users can only see/edit their own routines
ALTER TABLE user_routines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own routines" ON user_routines
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own routines" ON user_routines
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own routines" ON user_routines
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own routines" ON user_routines
  FOR DELETE USING (auth.uid() = user_id);

-- Indexes
CREATE INDEX idx_user_routines_user_id ON user_routines(user_id, is_active);
CREATE INDEX idx_user_routines_type ON user_routines(user_id, routine_type);

-- =============================================================================
-- PART 3: USER ANALYSES (History)
-- Stores analysis results history (last 20-50 per user to prevent bloat)
-- Size estimate: ~20-40 MB for 7,000 users (~20-50 analyses per user, ~2 KB each)
-- =============================================================================

CREATE TABLE IF NOT EXISTS user_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Product metadata
  product_name TEXT,
  product_type TEXT,  -- cleanser, serum, cream, shampoo, etc.
  raw_composition TEXT NOT NULL,  -- original INCI list as entered

  -- Analysis result (summary only to reduce size)
  score INTEGER CHECK (score BETWEEN 0 AND 100),
  rating TEXT,  -- good, warning, bad
  total_ingredients INTEGER,
  good_count INTEGER,
  warning_count INTEGER,
  bad_count INTEGER,
  unknown_count INTEGER,

  -- Key flags (for filtering)
  has_conflicts BOOLEAN DEFAULT false,
  has_synergies BOOLEAN DEFAULT false,
  comedogenic_risk TEXT CHECK (comedogenic_risk IN ('low', 'medium', 'high')),
  pregnancy_safe BOOLEAN DEFAULT true,

  -- Full result (stored as JSONB, can be large)
  result JSONB,
  -- Structure: full AnalysisResult object from frontend

  -- Metadata
  analyzed_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- RLS: Users can only see/edit their own analyses
ALTER TABLE user_analyses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own analyses" ON user_analyses
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own analyses" ON user_analyses
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own analyses" ON user_analyses
  FOR DELETE USING (auth.uid() = user_id);

-- Indexes
CREATE INDEX idx_user_analyses_user_id ON user_analyses(user_id, analyzed_at DESC);
CREATE INDEX idx_user_analyses_score ON user_analyses(user_id, score);
CREATE INDEX idx_user_analyses_type ON user_analyses(user_id, product_type);

-- =============================================================================
-- PART 4: PRODUCT RATINGS (Community)
-- Stores user ratings for products (for future community features)
-- Size estimate: ~2 MB for 7,000 users (~5-10 ratings per user, ~50 bytes each)
-- =============================================================================

CREATE TABLE IF NOT EXISTS product_ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Product identification (hash of composition for deduplication)
  product_hash TEXT NOT NULL,  -- SHA-256 of normalized composition
  product_name TEXT,
  product_type TEXT,

  -- Rating
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review TEXT,  -- optional text review

  -- Metadata
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),

  -- Unique constraint: one rating per product per user
  UNIQUE(product_hash, user_id)
);

-- RLS: Users can see all ratings (community), but only edit their own
ALTER TABLE product_ratings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view ratings" ON product_ratings
  FOR SELECT USING (true);

CREATE POLICY "Users can insert own ratings" ON product_ratings
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own ratings" ON product_ratings
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own ratings" ON product_ratings
  FOR DELETE USING (auth.uid() = user_id);

-- Indexes
CREATE INDEX idx_product_ratings_hash ON product_ratings(product_hash);
CREATE INDEX idx_product_ratings_user_id ON product_ratings(user_id);

-- =============================================================================
-- PART 5: SHARED ANALYSES (Deep Links)
-- Stores shared analysis links (for /shared/:id route)
-- Size estimate: ~1 MB (lightweight)
-- =============================================================================

CREATE TABLE IF NOT EXISTS shared_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,  -- nullable for guests

  -- Product data
  product_name TEXT,
  product_type TEXT,
  raw_composition TEXT NOT NULL,

  -- Analysis result (full)
  result JSONB NOT NULL,

  -- Access control
  is_public BOOLEAN DEFAULT true,
  expires_at TIMESTAMPTZ,

  -- Metadata
  created_at TIMESTAMPTZ DEFAULT now()
);

-- RLS: Anyone can view public shared analyses
ALTER TABLE shared_analyses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view public shared analyses" ON shared_analyses
  FOR SELECT USING (is_public = true AND (expires_at IS NULL OR expires_at > now()));

CREATE POLICY "Users can insert shared analyses" ON shared_analyses
  FOR INSERT WITH CHECK (user_id IS NULL OR auth.uid() = user_id);

-- Index
CREATE INDEX idx_shared_analyses_expires ON shared_analyses(expires_at) WHERE expires_at IS NOT NULL;

-- =============================================================================
-- PART 6: ADMIN AUDIT LOG (Lightweight)
-- Minimal logging for admin actions (auto-cleanup after 30 days)
-- Size estimate: ~1 MB (with automatic cleanup)
-- =============================================================================

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,

  -- Action details
  action TEXT NOT NULL,  -- 'user_ban', 'subscription_grant', 'data_export', etc.
  target_user_id UUID,
  details JSONB DEFAULT '{}'::jsonb,

  -- Metadata
  created_at TIMESTAMPTZ DEFAULT now()
);

-- RLS: Only admins can view audit log
ALTER TABLE admin_audit_log ENABLE ROW LEVEL SECURITY;

-- Helper function to check if user is admin (must be implemented separately)
CREATE OR REPLACE FUNCTION is_admin(user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- TODO: Implement admin check logic (e.g., check user email or role)
  -- For now, return false (no admins)
  RETURN false;
END;
$$;

CREATE POLICY "Admins can view audit log" ON admin_audit_log
  FOR SELECT USING (is_admin(auth.uid()));

CREATE POLICY "Admins can insert audit log" ON admin_audit_log
  FOR INSERT WITH CHECK (is_admin(auth.uid()));

-- Index
CREATE INDEX idx_admin_audit_log_created ON admin_audit_log(created_at DESC);

-- =============================================================================
-- PART 7: AUTO-CLEANUP FUNCTIONS
-- Prevent table bloat by auto-deleting old records
-- =============================================================================

-- Auto-delete audit logs older than 30 days
CREATE OR REPLACE FUNCTION cleanup_old_audit_logs()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM admin_audit_log
  WHERE created_at < now() - interval '30 days';
END;
$$;

-- Auto-delete expired shared analyses
CREATE OR REPLACE FUNCTION cleanup_expired_shared_analyses()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM shared_analyses
  WHERE expires_at IS NOT NULL AND expires_at < now();
END;
$$;

-- Limit user_analyses to last 50 per user (prevent bloat)
CREATE OR REPLACE FUNCTION cleanup_old_user_analyses()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM user_analyses
  WHERE id IN (
    SELECT id FROM user_analyses
    WHERE user_id IN (
      SELECT user_id FROM user_analyses
      GROUP BY user_id
      HAVING count(*) > 50
    )
    ORDER BY analyzed_at ASC
    LIMIT (SELECT count(*) - 50 FROM user_analyses WHERE user_id = user_analyses.user_id)
  );
END;
$$;

-- Note: Schedule these functions with pg_cron or edge functions
-- Example: SELECT cron.schedule('cleanup-audit', '0 3 * * *', 'SELECT cleanup_old_audit_logs()');

-- =============================================================================
-- PART 8: HELPER FUNCTIONS FOR FRONTEND
-- =============================================================================

-- Get user profile with computed fields
CREATE OR REPLACE FUNCTION get_user_profile(user_uuid UUID)
RETURNS TABLE (
  id UUID,
  name TEXT,
  skin_type TEXT,
  concerns TEXT[],
  subscription_tier TEXT,
  is_premium BOOLEAN,
  analyses_count BIGINT,
  routines_count BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT
    p.id,
    p.name,
    p.skin_type,
    p.concerns,
    p.subscription_tier,
    (p.subscription_tier IN ('pro', 'premium') AND
     (p.subscription_expires_at IS NULL OR p.subscription_expires_at > now())) as is_premium,
    (SELECT count(*) FROM user_analyses WHERE user_id = user_uuid),
    (SELECT count(*) FROM user_routines WHERE user_id = user_uuid AND is_active = true)
  FROM user_profiles p
  WHERE p.id = user_uuid;
END;
$$;

-- =============================================================================
-- VERIFICATION QUERIES (commented out for production)
-- =============================================================================

-- Check table sizes
-- SELECT
--   schemaname,
--   tablename,
--   pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
-- FROM pg_tables
-- WHERE schemaname = 'public'
-- ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;

-- Count records
-- SELECT
--   'user_profiles' as table_name, count(*) as records FROM user_profiles
-- UNION ALL
-- SELECT 'user_routines', count(*) FROM user_routines
-- UNION ALL
-- SELECT 'user_analyses', count(*) FROM user_analyses
-- UNION ALL
-- SELECT 'product_ratings', count(*) FROM product_ratings
-- UNION ALL
-- SELECT 'shared_analyses', count(*) FROM shared_analyses;

-- =============================================================================
-- END OF MIGRATION 012
-- =============================================================================
