-- =============================================================================
-- Migration 008: Update RPC resolve_ingredients_by_names to return ALL fields
-- Safe to re-run — uses DROP IF EXISTS + CREATE OR REPLACE
-- =============================================================================
-- APPLY THIS IN: Supabase Dashboard → SQL Editor → Run
-- =============================================================================

DROP FUNCTION IF EXISTS public.resolve_ingredients_by_names(text[]);

CREATE OR REPLACE FUNCTION public.resolve_ingredients_by_names(search_names text[])
RETURNS TABLE (
  search_name   text,
  matched_id    uuid,
  matched_name  text,
  rating        text,
  category      text,
  description   text,
  functions     text[],
  pregnancy_safe boolean,
  comedogenic   int,
  conflicts     text[],
  synergies     text[],
  typical_concentration text,
  notes         text,
  aliases       text[],
  skin_type_fit jsonb,
  hair_functions text[],
  sulfate_free  boolean,
  water_soluble boolean,
  silicone_free boolean,
  fungal_scalp_safe boolean,
  scalp_irritant boolean,
  hair_porosity_fit jsonb,
  hair_type_fit jsonb,
  scalp_type_fit jsonb,
  film_forming  boolean,
  dht_blocker   boolean,
  protein_sensitive boolean,
  uv_filter_generation smallint,
  min_effective_pct numeric,
  max_safe_pct  numeric,
  fungal_acne_safe boolean,
  endocrine_disruptor boolean,
  carcinogen_flag boolean,
  allergen_flag boolean,
  tier          smallint,
  verified      boolean,
  source        text
)
LANGUAGE sql
STABLE
AS $$
  -- 1. Exact match by primary name
  SELECT
    n AS search_name,
    i.id, i.name, i.rating, i.category, i.description, i.functions,
    i.pregnancy_safe, i.comedogenic, i.conflicts, i.synergies,
    i.typical_concentration, i.notes, i.aliases, i.skin_type_fit,
    i.hair_functions, i.sulfate_free, i.water_soluble, i.silicone_free, i.fungal_scalp_safe,
    i.scalp_irritant, i.hair_porosity_fit, i.hair_type_fit, i.scalp_type_fit,
    i.film_forming, i.dht_blocker, i.protein_sensitive,
    i.uv_filter_generation, i.min_effective_pct, i.max_safe_pct,
    i.fungal_acne_safe, i.endocrine_disruptor, i.carcinogen_flag, i.allergen_flag,
    i.tier, i.verified, i.source
  FROM unnest(search_names) AS n
  JOIN ingredients i ON lower(i.name) = lower(n)

  UNION ALL

  -- 2. Match by aliases (using GIN index)
  SELECT
    n AS search_name,
    i.id, i.name, i.rating, i.category, i.description, i.functions,
    i.pregnancy_safe, i.comedogenic, i.conflicts, i.synergies,
    i.typical_concentration, i.notes, i.aliases, i.skin_type_fit,
    i.hair_functions, i.sulfate_free, i.water_soluble, i.silicone_free, i.fungal_scalp_safe,
    i.scalp_irritant, i.hair_porosity_fit, i.hair_type_fit, i.scalp_type_fit,
    i.film_forming, i.dht_blocker, i.protein_sensitive,
    i.uv_filter_generation, i.min_effective_pct, i.max_safe_pct,
    i.fungal_acne_safe, i.endocrine_disruptor, i.carcinogen_flag, i.allergen_flag,
    i.tier, i.verified, i.source
  FROM unnest(search_names) AS n
  JOIN ingredients i ON i.aliases @> array[n]
  WHERE NOT EXISTS (SELECT 1 FROM ingredients i2 WHERE lower(i2.name) = lower(n))
$$;
