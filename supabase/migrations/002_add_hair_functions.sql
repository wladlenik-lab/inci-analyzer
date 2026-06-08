-- Migration: Add hair-specific fields to ingredients table for Phase 3 expansion

-- Add hair_functions array for hair product analysis
ALTER TABLE ingredients
  ADD COLUMN IF NOT EXISTS hair_functions TEXT[] DEFAULT '{}';

-- Add index for hair function lookups
CREATE INDEX IF NOT EXISTS idx_ingredients_hair_functions
  ON ingredients USING GIN(hair_functions)
  WHERE array_length(hair_functions, 1) > 0;

-- Add comment documenting the field
COMMENT ON COLUMN ingredients.hair_functions IS 'Hair-specific functions: cleansing, conditioning, moisturizing, growth_stimulation, strengthening, bond_repair, soothing, antioxidant, UV_protection, etc.';
