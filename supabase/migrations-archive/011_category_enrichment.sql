-- =============================================================================
-- Migration 011: Category-based enrichment (NO LLM needed)
-- Fills: comedogenic, functions, hair_functions, water_soluble, rating
-- for all technical/neutral categories where rules are deterministic.
--
-- GOLDEN RULE: Never touch tier = 1 (manually curated)
-- Safe to re-run — only updates NULL/default fields
-- =============================================================================

-- =============================================================================
-- PART 1: COMEDOGENIC = 0 for ALL non-emollient categories
-- These categories never clog pores — they're technical ingredients
-- =============================================================================

UPDATE ingredients SET comedogenic = 0, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND comedogenic IS NULL
  AND category IN (
    'preservative', 'emulsifier', 'chelating', 'colorant',
    'thickener', 'solvent', 'surfactant', 'uv_filter',
    'humectant', 'active', 'peptide', 'antioxidant',
    'soothing', 'other', 'fragrance'
  );

-- Emollients/silicone/botanical WITHOUT comedogenic → default 1 (low, safe assumption)
UPDATE ingredients SET comedogenic = 1, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND comedogenic IS NULL
  AND category IN ('emollient', 'silicone');

-- Botanical: default 2 (moderate — many botanical oils are somewhat comedogenic)
UPDATE ingredients SET comedogenic = 2, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND comedogenic IS NULL
  AND category IN ('botanical');

-- =============================================================================
-- PART 2: FUNCTIONS — category-based defaults
-- Only sets functions for ingredients with EMPTY functions array
-- =============================================================================

-- Preservatives
UPDATE ingredients SET functions = ARRAY['preservative'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'preservative';

-- Emulsifiers
UPDATE ingredients SET functions = ARRAY['emulsifying'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'emulsifier';

-- Chelating agents
UPDATE ingredients SET functions = ARRAY['chelating'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'chelating';

-- Colorants
UPDATE ingredients SET functions = ARRAY['colorant'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'colorant';

-- Thickeners
UPDATE ingredients SET functions = ARRAY['thickener'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'thickener';

-- Solvents
UPDATE ingredients SET functions = ARRAY['solvent'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'solvent';

-- Surfactants
UPDATE ingredients SET functions = ARRAY['cleansing','foaming'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'surfactant';

-- UV filters
UPDATE ingredients SET functions = ARRAY['uv_protection'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'uv_filter';

-- Humectants
UPDATE ingredients SET functions = ARRAY['hydration'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'humectant';

-- Fragrances
UPDATE ingredients SET functions = ARRAY['perfuming'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'fragrance';

-- Emollients
UPDATE ingredients SET functions = ARRAY['emollient','skin_conditioning'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'emollient';

-- Silicones
UPDATE ingredients SET functions = ARRAY['emollient','film_forming'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'silicone';

-- Botanicals (extracts)
UPDATE ingredients SET functions = ARRAY['antioxidant','soothing'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'botanical';

-- Actives — broad, set generic
UPDATE ingredients SET functions = ARRAY['skin_conditioning'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'active';

-- Peptides
UPDATE ingredients SET functions = ARRAY['anti_aging','collagen_boost'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'peptide';

-- Antioxidants
UPDATE ingredients SET functions = ARRAY['antioxidant'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'antioxidant';

-- Soothing
UPDATE ingredients SET functions = ARRAY['soothing','anti_inflammatory'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'soothing';

-- Other (catch-all)
UPDATE ingredients SET functions = ARRAY['skin_conditioning'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (functions IS NULL OR functions = '{}' OR functions = '{}')
  AND category = 'other';

-- =============================================================================
-- PART 3: HAIR_FUNCTIONS — category-based defaults
-- =============================================================================

-- Humectants → moisturizing
UPDATE ingredients SET hair_functions = ARRAY['moisturizing'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (hair_functions IS NULL OR hair_functions = '{}' OR hair_functions = '{}')
  AND category IN ('humectant');

-- Emollients → conditioning
UPDATE ingredients SET hair_functions = ARRAY['conditioning'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (hair_functions IS NULL OR hair_functions = '{}' OR hair_functions = '{}')
  AND category IN ('emollient', 'silicone');

-- Botanicals → conditioning (gentle)
UPDATE ingredients SET hair_functions = ARRAY['conditioning'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (hair_functions IS NULL OR hair_functions = '{}' OR hair_functions = '{}')
  AND category = 'botanical';

-- Surfactants → cleansing
UPDATE ingredients SET hair_functions = ARRAY['cleansing'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (hair_functions IS NULL OR hair_functions = '{}' OR hair_functions = '{}')
  AND category = 'surfactant';

-- Peptides → strengthening
UPDATE ingredients SET hair_functions = ARRAY['strengthening'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (hair_functions IS NULL OR hair_functions = '{}' OR hair_functions = '{}')
  AND category = 'peptide';

-- Actives → varies, set growth_stimulation as generic
UPDATE ingredients SET hair_functions = ARRAY['conditioning'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (hair_functions IS NULL OR hair_functions = '{}' OR hair_functions = '{}')
  AND category = 'active';

-- UV filters → uv_protection for hair
UPDATE ingredients SET hair_functions = ARRAY['uv_protection'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (hair_functions IS NULL OR hair_functions = '{}' OR hair_functions = '{}')
  AND category = 'uv_filter';

-- Preservatives/emulsifiers/chelating/colorant/thickener/solvent → neutral
UPDATE ingredients SET hair_functions = ARRAY['conditioning'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (hair_functions IS NULL OR hair_functions = '{}' OR hair_functions = '{}')
  AND category IN ('preservative','emulsifier','chelating','colorant','thickener','solvent','other');

-- Fragrance → perfuming
UPDATE ingredients SET hair_functions = ARRAY['perfuming'], updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (hair_functions IS NULL OR hair_functions = '{}' OR hair_functions = '{}')
  AND category = 'fragrance';

-- =============================================================================
-- PART 4: WATER_SOLUBLE by category
-- =============================================================================

-- Water-soluble categories
UPDATE ingredients SET water_soluble = true, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND water_soluble IS NULL
  AND category IN ('humectant','surfactant','preservative','chelating','solvent','active','peptide','antioxidant','soothing');

-- Non-water-soluble categories
UPDATE ingredients SET water_soluble = false, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND water_soluble IS NULL
  AND category IN ('emollient','silicone','uv_filter','botanical');

-- Emulsifiers, thickeners, colorants, fragrance → mixed, default true
UPDATE ingredients SET water_soluble = true, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND water_soluble IS NULL
  AND category IN ('emulsifier','thickener','colorant','fragrance','other');

-- =============================================================================
-- PART 5: RATING — category-based defaults for unrated ingredients
-- Only touches ingredients with 'unknown' or NULL rating
-- =============================================================================

-- Technical ingredients = good (safe, functional, necessary)
UPDATE ingredients SET rating = 'good', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (rating IS NULL OR rating = 'unknown')
  AND category IN ('emulsifier','chelating','thickener','solvent','humectant','colorant');

-- Preservatives = good (most are safe at cosmetic levels)
UPDATE ingredients SET rating = 'good', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (rating IS NULL OR rating = 'unknown')
  AND category = 'preservative'
  AND carcinogen_flag IS NOT true
  AND endocrine_disruptor IS NOT true;

-- Preservatives that ARE endocrine/carcinogen = bad
UPDATE ingredients SET rating = 'bad', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (rating IS NULL OR rating = 'unknown')
  AND category = 'preservative'
  AND (carcinogen_flag = true OR endocrine_disruptor = true);

-- Fragrances = warning (potential irritant)
UPDATE ingredients SET rating = 'warning', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (rating IS NULL OR rating = 'unknown')
  AND category = 'fragrance';

-- Surfactants = good (functional, mild ones already good)
UPDATE ingredients SET rating = 'good', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (rating IS NULL OR rating = 'unknown')
  AND category = 'surfactant';

-- Emollients = good (most are beneficial)
UPDATE ingredients SET rating = 'good', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (rating IS NULL OR rating = 'unknown')
  AND category IN ('emollient','silicone','botanical');

-- UV filters = good (protective)
UPDATE ingredients SET rating = 'good', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (rating IS NULL OR rating = 'unknown')
  AND category = 'uv_filter';

-- Actives/peptides/antioxidants/soothing = good
UPDATE ingredients SET rating = 'good', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (rating IS NULL OR rating = 'unknown')
  AND category IN ('active','peptide','antioxidant','soothing');

-- Other = neutral (good)
UPDATE ingredients SET rating = 'good', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (rating IS NULL OR rating = 'unknown')
  AND category = 'other';

-- Endocrine disruptors that aren't preservatives → warning (not bad unless carcinogen)
UPDATE ingredients SET rating = 'warning', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND rating = 'good'
  AND endocrine_disruptor = true
  AND carcinogen_flag IS NOT true;

-- Carcinogens → bad regardless of category
UPDATE ingredients SET rating = 'bad', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND rating != 'bad'
  AND carcinogen_flag = true;

-- =============================================================================
-- PART 6: TYPICAL_CONCENTRATION ranges by category
-- =============================================================================

UPDATE ingredients SET typical_concentration = '0.1-1%', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (typical_concentration IS NULL OR typical_concentration = '')
  AND category = 'preservative';

UPDATE ingredients SET typical_concentration = '1-5%', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (typical_concentration IS NULL OR typical_concentration = '')
  AND category = 'emulsifier';

UPDATE ingredients SET typical_concentration = '0.05-0.5%', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (typical_concentration IS NULL OR typical_concentration = '')
  AND category = 'chelating';

UPDATE ingredients SET typical_concentration = '0.1-2%', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (typical_concentration IS NULL OR typical_concentration = '')
  AND category = 'fragrance';

UPDATE ingredients SET typical_concentration = '2-10%', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (typical_concentration IS NULL OR typical_concentration = '')
  AND category IN ('humectant','emollient');

UPDATE ingredients SET typical_concentration = '5-20%', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (typical_concentration IS NULL OR typical_concentration = '')
  AND category IN ('surfactant','silicone');

UPDATE ingredients SET typical_concentration = '0.01-5%', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (typical_concentration IS NULL OR typical_concentration = '')
  AND category IN ('active','peptide','antioxidant','soothing');

UPDATE ingredients SET typical_concentration = '1-10%', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (typical_concentration IS NULL OR typical_concentration = '')
  AND category = 'uv_filter';

UPDATE ingredients SET typical_concentration = '0.1-5%', updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (typical_concentration IS NULL OR typical_concentration = '')
  AND category IN ('thickener','colorant','botanical');

-- =============================================================================
-- VERIFICATION QUERIES
-- =============================================================================

-- How many now have comedogenic?
-- SELECT count(*) as with_comedo FROM ingredients WHERE comedogenic IS NOT NULL;

-- How many now have functions?
-- SELECT count(*) as with_funcs FROM ingredients WHERE functions IS NOT NULL AND functions != '{}';

-- How many now have hair_functions?
-- SELECT count(*) as with_hf FROM ingredients WHERE hair_functions IS NOT NULL AND hair_functions != '{}';

-- Rating distribution
-- SELECT rating, count(*) FROM ingredients GROUP BY rating ORDER BY count DESC;

-- Unknown rating remaining
-- SELECT count(*) as unknown_rating FROM ingredients WHERE rating = 'unknown' OR rating IS NULL;
