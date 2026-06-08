-- Supabase schema for ingredient intelligence database
-- Tier 1: Master curated (~5,000 entries with full metadata)
-- Tier 2: Rule-enriched (~10,000 entries with partial metadata)
-- Tier 3: Raw names (~50,000+ entries with basic category only)

CREATE TYPE ingredient_category AS ENUM (
  'active', 'emollient', 'surfactant', 'uv_filter', 'antioxidant',
  'soothing', 'humectant', 'peptide', 'botanical', 'preservative',
  'emulsifier', 'fragrance', 'silicone', 'other'
);

CREATE TYPE ingredient_rating AS ENUM ('good', 'warning', 'bad', 'unknown');

CREATE TABLE ingredients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  aliases TEXT[] DEFAULT '{}',
  category ingredient_category DEFAULT 'other',
  rating ingredient_rating DEFAULT 'unknown',
  pregnancy_safe BOOLEAN,
  comedogenic SMALLINT CHECK (comedogenic BETWEEN 0 AND 5),
  functions TEXT[] DEFAULT '{}',
  conflicts TEXT[] DEFAULT '{}',
  synergies TEXT[] DEFAULT '{}',
  skin_type_fit JSONB DEFAULT '{"oily":0,"dry":0,"sensitive":0,"acne":0}'::jsonb,
  uv_filter_generation SMALLINT CHECK (uv_filter_generation BETWEEN 1 AND 3),
  min_effective_pct NUMERIC,
  max_safe_pct NUMERIC,
  typical_concentration TEXT,
  fungal_acne_safe BOOLEAN,
  endocrine_disruptor BOOLEAN,
  carcinogen_flag BOOLEAN,
  allergen_flag BOOLEAN,
  description TEXT,
  notes TEXT,
  source TEXT DEFAULT 'known',
  tier SMALLINT NOT NULL DEFAULT 3 CHECK (tier BETWEEN 1 AND 3),
  verified BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Fast lookup indexes
CREATE INDEX idx_ingredients_name ON ingredients(name);
CREATE INDEX idx_ingredients_aliases ON ingredients USING GIN(aliases);
CREATE INDEX idx_ingredients_functions ON ingredients USING GIN(functions);
CREATE INDEX idx_ingredients_category ON ingredients(category);
CREATE INDEX idx_ingredients_tier ON ingredients(tier);
CREATE INDEX idx_ingredients_verified ON ingredients(verified);
CREATE INDEX idx_ingredients_comedogenic ON ingredients(comedogenic) WHERE comedogenic IS NOT NULL;
CREATE INDEX idx_ingredients_uv_generation ON ingredients(uv_filter_generation) WHERE uv_filter_generation IS NOT NULL;

-- Materialized view for fast alias resolution
CREATE MATERIALIZED VIEW ingredient_aliases AS
SELECT
  id,
  name,
  UNNEST(aliases) AS alias
FROM ingredients
WHERE array_length(aliases, 1) > 0;

CREATE INDEX idx_alias_lookup ON ingredient_aliases(alias);

-- Junction table for conflict graph analysis
CREATE TABLE ingredient_conflicts (
  ingredient_a UUID REFERENCES ingredients(id) ON DELETE CASCADE,
  ingredient_b UUID REFERENCES ingredients(id) ON DELETE CASCADE,
  reason TEXT,
  severity SMALLINT DEFAULT 2 CHECK (severity BETWEEN 1 AND 3),
  PRIMARY KEY (ingredient_a, ingredient_b)
);

CREATE INDEX idx_conflicts_a ON ingredient_conflicts(ingredient_a);
CREATE INDEX idx_conflicts_b ON ingredient_conflicts(ingredient_b);

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_ingredients_updated_at
  BEFORE UPDATE ON ingredients
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Row-level security: public read access, authenticated write
ALTER TABLE ingredients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access" ON ingredients
  FOR SELECT USING (true);

CREATE POLICY "Allow authenticated insert" ON ingredients
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Allow authenticated update" ON ingredients
  FOR UPDATE USING (auth.role() = 'authenticated');
