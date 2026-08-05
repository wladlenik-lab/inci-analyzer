-- =============================================================================
-- 002: Add analysis_focus column to user_profiles (additive, Phase 1)
-- =============================================================================
-- UserProfile.analysisFocus: 'balanced' | 'anti-age' | 'acne-prone' |
-- 'sensitive-skin' — stored as plain text (nullable = unset/'balanced').
-- Column is nullable with no default so existing rows are unaffected.
-- NOTE: notifications_enabled column is intentionally kept as-is.
-- =============================================================================

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS analysis_focus text;
