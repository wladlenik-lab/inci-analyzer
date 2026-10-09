-- =============================================================================
-- Migration 007: Add all missing hair-specific and safety columns
-- These columns are referenced by the frontend (IngredientDBEntry) and
-- the RPC resolve_ingredients_by_names (migration 005) but were never created.
-- =============================================================================

-- Hair-specific boolean flags
ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS sulfate_free BOOLEAN DEFAULT true;
ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS water_soluble BOOLEAN DEFAULT true;
ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS silicone_free BOOLEAN DEFAULT true;
ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS fungal_scalp_safe BOOLEAN DEFAULT true;
ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS scalp_irritant BOOLEAN DEFAULT false;
ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS film_forming BOOLEAN DEFAULT false;
ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS dht_blocker BOOLEAN DEFAULT false;
ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS protein_sensitive BOOLEAN DEFAULT false;

-- Hair-specific JSONB fit columns (same pattern as skin_type_fit)
ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS hair_porosity_fit JSONB DEFAULT '{"low":0,"medium":0,"high":0}'::jsonb;
ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS hair_type_fit JSONB DEFAULT '{"fine":0,"medium":0,"thick":0,"curly":0,"color_treated":0,"damaged":0}'::jsonb;
ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS scalp_type_fit JSONB DEFAULT '{"dry":0,"oily":0,"sensitive":0,"dandruff":0}'::jsonb;

-- Indexes for hair-specific queries
CREATE INDEX IF NOT EXISTS idx_ingredients_sulfate_free ON ingredients(sulfate_free) WHERE sulfate_free = false;
CREATE INDEX IF NOT EXISTS idx_ingredients_scalp_irritant ON ingredients(scalp_irritant) WHERE scalp_irritant = true;
CREATE INDEX IF NOT EXISTS idx_ingredients_dht_blocker ON ingredients(dht_blocker) WHERE dht_blocker = true;

COMMENT ON COLUMN ingredients.sulfate_free IS 'True if ingredient is sulfate-free (no SLS/SLES)';
COMMENT ON COLUMN ingredients.water_soluble IS 'True if ingredient is water-soluble';
COMMENT ON COLUMN ingredients.silicone_free IS 'True if ingredient is silicone-free';
COMMENT ON COLUMN ingredients.fungal_scalp_safe IS 'True if safe for fungal acne/scalp conditions';
COMMENT ON COLUMN ingredients.scalp_irritant IS 'True if known scalp irritant';
COMMENT ON COLUMN ingredients.film_forming IS 'True if ingredient forms a film/coating';
COMMENT ON COLUMN ingredients.dht_blocker IS 'True if ingredient blocks DHT (hair loss related)';
COMMENT ON COLUMN ingredients.protein_sensitive IS 'True if ingredient causes protein sensitivity issues';
COMMENT ON COLUMN ingredients.hair_porosity_fit IS 'Compatibility with hair porosity: low/medium/high (-1 to +1)';
COMMENT ON COLUMN ingredients.hair_type_fit IS 'Compatibility with hair type: fine/medium/thick/curly/color_treated/damaged (-1 to +1)';
COMMENT ON COLUMN ingredients.scalp_type_fit IS 'Compatibility with scalp type: dry/oily/sensitive/dandruff (-1 to +1)';
