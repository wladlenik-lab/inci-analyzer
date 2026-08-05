-- =============================================================================
-- 003: Add routine_cards column to user_profiles (additive, Phase 2)
-- =============================================================================
-- Routine cards (RoutineScenario[]) are synced as a JSONB array. Each entry:
--   {
--     "id":              uuid-string,
--     "name":            text,
--     "goals":           CosmeticGoal[] (e.g. ["hydration","acne"]),
--     "manualOverrides": { "<slot>": "<CosmeticBagItem id>" },
--     "autoAssembledAt": timestamptz ISO string | null,
--     "createdAt":       timestamptz ISO string,
--     "items":           CosmeticBagItem[] -- cards own their items for now
--   }
-- NOTE: cosmetic_bag keeps syncing the active bag as before (backward
-- compatibility). The triple-write is removed in the UI migration phase.
-- Column is nullable with no default so existing rows are unaffected.
-- =============================================================================

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS routine_cards jsonb;
