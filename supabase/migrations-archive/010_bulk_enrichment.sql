-- =============================================================================
-- Migration 010: Bulk enrichment — UV gen, comedogenic, skin_type_fit, safety
-- CRITICAL RULE: NEVER touch tier = 1 (golden standard / manually curated)
-- Safe to re-run — all operations are idempotent
-- =============================================================================

-- =============================================================================
-- PART 1: UV FILTER GENERATION
-- Source: scientific consensus on UV filter stability and safety
-- Gen 1 = old chemical, unstable, potential endocrine risk
-- Gen 1 = mineral/physical filter (zinc, titanium)
-- Gen 2 = old chemical, unstable, potential risk
-- Gen 3 = modern chemical, photostable, safer
--
-- CONSTRAINT: uv_filter_generation BETWEEN 1 AND 3
-- =============================================================================

-- Gen 1: Mineral/physical filters
UPDATE ingredients SET uv_filter_generation = 1, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND category = 'uv_filter'
  AND lower(name) ~ '(zinc.oxide|titanium.dioxide|mineral|physical)';

-- Gen 2: Old chemical filters
UPDATE ingredients SET uv_filter_generation = 2, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND category = 'uv_filter'
  AND lower(name) ~ '(avobenzone|oxybenzone|octinoxate|homosalate|octisalate|octocrylene|padimate.o|ensulizole|cinoxate|dioxybenzone|meradimate|sulisobenzone|aminobenzoic.acid|peg-25.paba)';

-- Gen 3: Modern stable filters
UPDATE ingredients SET uv_filter_generation = 3, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND category = 'uv_filter'
  AND lower(name) ~ '(tinosorb|bemotrizinol|bis-ethylhexyloxyphenol|uvinul|diethylamino.hydroxybenzoyl|ethylhexyl.triazone|mexoryl|ecamsule|drometrizole|polysilicone-15|methylene.bis-benzotriazolyl|disodium.phenyl.dibenzimidazole|bisoctrizole|anisyl.triazone)';

-- Any UV filter still without generation → mark as gen 2 (conservative)
UPDATE ingredients SET uv_filter_generation = 2, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND category = 'uv_filter'
  AND uv_filter_generation IS NULL;

-- =============================================================================
-- PART 2: COMEDOGENIC RATINGS (0-5 scale)
-- Source: dermatological literature + cosmetic ingredient databases
-- 0 = won't clog, 5 = highly comedogenic
-- =============================================================================

-- Rating 0 (non-comedogenic)
UPDATE ingredients SET comedogenic = 0, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND lower(name) ~ '(glycerin|hyaluronic.acid|sodium.hyaluronate|panthenol|niacinamide|zinc.oxide|titanium.dioxide|aloe.vera|allantoin|urea|sodium.pca|lactic.acid|glycolic.acid|salicylic.acid|azelaic.acid|squalane|dimethicone|cyclomethicone|water|aqua|butylene.glycol|propylene.glycol|propanediol|pentylene.glycol|caffeine|green.tea|chamomile|centella|madecassoside|ceramide.np|ceramide.ap|ceramide.eop|tocopherol|ascorbic.acid|ferulic.acid|cetearyl.alcohol|cetyl.alcohol|stearyl.alcohol|arbutin|tranexamic.acid|kojic.acid|resveratrol|bakuchiol|peptide|matrixyl|adenosine|bisabolol)'
  AND comedogenic IS NULL;

-- Rating 1 (very low risk)
UPDATE ingredients SET comedogenic = 1, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND lower(name) ~ '(shea.butter|butyrospermum.parkii|safflower.oil|carthamus.tinctorius|sunflower.oil|helianthus.annuus|mineral.oil|paraffinum.liquidum|hemp.seed.oil|cannabis.sativa|grape.seed.oil|vitis.vinifera|cranberry.seed.oil|rosehip.oil|rosa.canina|evening.primrose.oil|oenothera.biennis|pomegranate.seed.oil|punica.granatum|watermelon.seed.oil)'
  AND comedogenic IS NULL;

-- Rating 2 (low risk)
UPDATE ingredients SET comedogenic = 2, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND lower(name) ~ '(sweet.almond.oil|prunus.amygdalus.dulcis|avocado.oil|persea.gratissima|castor.oil|ricinus.communis|olive.oil|olea.europaea|sesame.oil|sesamum.indicum|apricot.kernel.oil|prunus.armeniaca|macadamia.oil|macadamia.ternifolia|corn.oil|zea.mays|soybean.oil|glycine.soja|ceteth-2|ceteth-20|steareth-2|steareth-10|ceteareth-20|oleth-2|oleth-3|peg-16.lanolin|lanolin.oil|lanolin.acid)'
  AND comedogenic IS NULL;

-- Rating 3 (moderate risk)
UPDATE ingredients SET comedogenic = 3, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND lower(name) ~ '(coconut.oil|cocos.nucifera|wheat.germ.oil|triticum.vulgare|isopropyl.palmitate|isopropyl.myristate|isopropyl.isostearate|ethylhexyl.palmitate|octyl.palmitate|octyl.stearate|decyl.oleate|mink.oil|oleyl.alcohol|laureth-4|myristyl.lactate|peg.200.dilaurate|isostearyl.neopentanoate|sorbitan.oleate|cocoa.butter|theobroma.cacao|cottonseed.oil|soybean.oil)'
  AND comedogenic IS NULL;

-- Rating 4 (high risk)
UPDATE ingredients SET comedogenic = 4, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND lower(name) ~ '(coconut.butter|linseed.oil|linum.usitatissimum|peanut.oil|arachis.hypogaea|acetylated.lanolin|peg.8.stearate|glyceryl.stearate.se|isocetyl.stearate|isopropyl.lanolate|myristyl.myristate|oleth-3.phosphate|octyldodecyl.stearate|stearyl.heptanoate|d&c.red)'
  AND comedogenic IS NULL;

-- Rating 5 (severe — very rare, explicitly known)
UPDATE ingredients SET comedogenic = 5, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND lower(name) ~ '(acetylated.lanolin.alcohol|isopropyl.isostearate|laureth-4|myristyl.myristate|oleth-3|isocetyl.alcohol)'
  AND comedogenic IS NULL;

-- =============================================================================
-- PART 3: SKIN TYPE FIT (oily, dry, sensitive, acne: -1 to +1)
-- Based on ingredient category and known properties
-- =============================================================================

-- Emollients/Oils = good for dry, neutral/harmful for oily/acne
UPDATE ingredients SET skin_type_fit = jsonb_build_object(
  'oily', CASE WHEN comedogenic IS NOT NULL AND comedogenic >= 3 THEN -1
               WHEN comedogenic IS NOT NULL AND comedogenic >= 2 THEN 0
               ELSE 0 END,
  'dry', 1,
  'sensitive', CASE WHEN category IN ('fragrance','preservative') THEN -1 ELSE 0 END,
  'acne', CASE WHEN comedogenic IS NOT NULL AND comedogenic >= 3 THEN -1
               WHEN comedogenic IS NOT NULL AND comedogenic >= 2 THEN 0
               ELSE 0 END
), updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND skin_type_fit IS NULL
  AND category IN ('emollient','silicone','botanical');

-- Humectants = good for all, especially dry
UPDATE ingredients SET skin_type_fit = jsonb_build_object(
  'oily', 0, 'dry', 1, 'sensitive', 0, 'acne', 0
), updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND skin_type_fit IS NULL
  AND category IN ('humectant');

-- Surfactants = bad for dry/sensitive
UPDATE ingredients SET skin_type_fit = jsonb_build_object(
  'oily', 1, 'dry', -1, 'sensitive', -1, 'acne', 0
), updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND skin_type_fit IS NULL
  AND category IN ('surfactant');

-- Actives = depends on type
UPDATE ingredients SET skin_type_fit = jsonb_build_object(
  'oily', 0, 'dry', 1, 'sensitive', 0, 'acne', 0
), updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND skin_type_fit IS NULL
  AND category IN ('active','peptide','antioxidant','soothing');

-- Exfoliants = good for oily/acne, bad for sensitive
UPDATE ingredients SET skin_type_fit = jsonb_build_object(
  'oily', 1, 'dry', 0, 'sensitive', -1, 'acne', 1
), updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND skin_type_fit IS NULL
  AND lower(name) ~ '(acid|aha|bha|pha|exfoliating|salicylic|glycolic|lactic|mandelic)'
  AND category != 'emollient';

-- Fragrance = bad for sensitive, neutral otherwise
UPDATE ingredients SET skin_type_fit = jsonb_build_object(
  'oily', 0, 'dry', 0, 'sensitive', -1, 'acne', 0
), updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND skin_type_fit IS NULL
  AND category IN ('fragrance');

-- Preservatives = bad for sensitive
UPDATE ingredients SET skin_type_fit = jsonb_build_object(
  'oily', 0, 'dry', 0, 'sensitive', -1, 'acne', 0
), updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND skin_type_fit IS NULL
  AND category IN ('preservative');

-- UV filters = good for all (protection)
UPDATE ingredients SET skin_type_fit = jsonb_build_object(
  'oily', 0, 'dry', 0, 'sensitive', 0, 'acne', 0
), updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND skin_type_fit IS NULL
  AND category IN ('uv_filter');

-- Everything else = neutral defaults
UPDATE ingredients SET skin_type_fit = jsonb_build_object(
  'oily', 0, 'dry', 0, 'sensitive', 0, 'acne', 0
), updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND skin_type_fit IS NULL
  AND category IN ('emulsifier','solvent','other','thickener','chelating','colorant');

-- =============================================================================
-- PART 4: SAFETY FLAGS (allergen, endocrine_disruptor, carcinogen_flag)
-- Based on EU Cosmetic Regulation, SCCS opinions, and scientific consensus
-- =============================================================================

-- 4a. Allergen flag for EU 26 fragrance allergens
UPDATE ingredients SET allergen_flag = true, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND lower(name) ~ '(limonene|linalool|citral|geraniol|citronellol|coumarin|eugenol|farnesol|hexyl.cinnamal|benzyl.salicylate|benzyl.benzoate|benzyl.alcohol|benzyl.cinnamate|isoeugenol|hydroxycitronellal|anise.alcohol|cinnamal|cinnamyl.alcohol|evernia.prunastri|evernia.furfuracea|methyl.2-octynoate|amyl.cinnamal|hydroxyisohexyl.3-cyclohexene)';

-- 4b. Known endocrine disruptors
UPDATE ingredients SET endocrine_disruptor = true, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND lower(name) ~ '(oxybenzone|octinoxate|homosalate|paraben|triclosan|triclocarban|bha|butylated.hydroxyanisole|bht|butylated.hydroxytoluene|phthalate|resorcinol|4-methylbenzylidene|camphor|benzophenone|cyclotetrasiloxane|cyclopentasiloxane|cyclomethicone|cyclophenylsiloxane|octamethylcyclotetrasiloxane|decamethylcyclopentasiloxane)'
  AND endocrine_disruptor IS NOT true;

-- 4c. Known carcinogens / restricted (IARC, EU)
UPDATE ingredients SET carcinogen_flag = true, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND lower(name) ~ '(formaldehyde|paraformaldehyde|methylene.glycol|quaternium-15|diazolidinyl.urea|imidazolidinyl.urea|dmdm.hydantoin|sodium.hydroxymethylglycinate|bronopol|coal.tar|carbon.black|ethylene.oxide|acrylamide|1.4-dioxane|nitrosamine|arsenic|lead.acetate|mercury|phenylenediamine|aminophenol|diaminotoluene|hydrogen.peroxide)'
  AND carcinogen_flag IS NOT true;

-- 4d. Fungal acne triggers (esters + fatty acids + oils)
UPDATE ingredients SET fungal_acne_safe = false, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND lower(name) ~ '(isopropyl.palmitate|isopropyl.myristate|ethylhexyl.palmitate|isopropyl.isostearate|glyceryl.stearate|peg-|polysorbate|oleic.acid|linoleic.acid|lauric.acid|myristic.acid|palmitic.acid|stearic.acid|coconut.oil|olive.oil|avocado.oil|sweet.almond.oil|cocoa.butter|shea.butter|jojoba.oil|castor.oil|wheat.germ.oil|squalene|octyl.palmitate|decyl.oleate|isocetyl.stearate|oleyl.alcohol|laureth-|oleth-|octyldodecanol)'
  AND fungal_acne_safe IS NOT false;

-- Fungal acne SAFE ingredients (explicit whitelist)
UPDATE ingredients SET fungal_acne_safe = true, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND lower(name) ~ '(squalane|mct.oil|caprylic.capric.triglyceride|dimethicone|mineral.oil|hyaluronic.acid|glycerin|panthenol|niacinamide|zinc.pca|salicylic.acid|azelaic.acid|tepezcohuite|sulfur|clay|green.tea|chamomile|aloe.vera|allantoin|urea|ceramide|tocopherol|ascorbic.acid|arbutin|tranexamic.acid)'
  AND fungal_acne_safe IS NOT true;

-- =============================================================================
-- PART 5: HAIR-SPECIFIC SAFETY FLAGS
-- =============================================================================

-- 5a. Sulfates (should be marked sulfate_free=false)
UPDATE ingredients SET sulfate_free = false, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND lower(name) ~ '(sodium.laureth.sulfate|sodium.lauryl.sulfate|ammonium.laureth.sulfate|ammonium.lauryl.sulfate|tea-lauryl.sulfate|sodium.coco.sulfate|sodium.c14-16.olefin.sulfonate|sodium.xylenesulfonate)';

-- 5b. Silicones (should be marked silicone_free=false)
UPDATE ingredients SET silicone_free = false, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND (category = 'silicone' OR lower(name) ~ '(dimethicone|cyclomethicone|cyclopentasiloxane|cyclohexasiloxane|trimethylsiloxysilicate|dimethiconol|amodimethicone|dimethicone.crosspolymer|peg-.*dimethicone|polysilicone|silsesquioxane|trimethylsiloxy)');

-- 5c. DHT blockers (hair loss)
UPDATE ingredients SET dht_blocker = true, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND lower(name) ~ '(saw.palmetto|serenoa.serrulata|pumpkin.seed|cucurbita.pepo|green.tea|camellia.sinensis|caffeine|rosemary|rosmarinus.officinalis|nettle|urtica.dioica|pygeum|beta-sitosterol|stinging.nettle|biotin|zinc.pca|ketoconazole|oleanolic.acid|fenugreek|trigonella.foenum|horsetail|equisetum.arvense|castor.oil|peppermint|mentha.piperita|ginseng|panax.ginseng|black.seed.oil|nigella.sativa)'
  AND dht_blocker IS NOT true;

-- 5d. Protein-based ingredients (caution for protein-sensitive hair)
UPDATE ingredients SET protein_sensitive = true, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND lower(name) ~ '(hydrolyzed.wheat.protein|hydrolyzed.soy.protein|hydrolyzed.silk.protein|hydrolyzed.keratin|hydrolyzed.collagen|hydrolyzed.rice.protein|hydrolyzed.oat.protein|hydrolyzed.vegetable.protein|hydrolyzed.milk.protein|hydrolyzed.corn.protein|hydrolyzed.pea.protein|hydrolyzed.quinoa|wheat.amino.acids|soy.amino.acids|silk.amino.acids|keratin.amino.acids|hydrolyzed.elastin|hydrolyzed.lupine.protein|hydrolyzed.conchiolin|hydrolyzed.casein|egg.protein|albumen|hydrolyzed.egg.protein|collagen.amino.acids)'
  AND protein_sensitive IS NOT true;

-- 5e. Scalp irritants (known irritants for scalp)
UPDATE ingredients SET scalp_irritant = true, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND lower(name) ~ '(sodium.lauryl.sulfate|sodium.laureth.sulfate|alcohol.denat|sd.alcohol|isopropyl.alcohol|propylene.glycol|methylisothiazolinone|methylchloroisothiazolinone|formaldehyde|dmdm.hydantoin|diazolidinyl.urea|imidazolidinyl.urea|fragrance|parfum|essential.oil|menthol|peppermint.oil|tea.tree.oil|eucalyptus.oil|clove.oil|cinnamon.oil)'
  AND scalp_irritant IS NOT true;

-- 5f. Film-forming agents
UPDATE ingredients SET film_forming = true, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND lower(name) ~ '(pvp|polyvinylpyrrolidone|va.copolymer|acrylates.copolymer|polyquaternium|polyimide-1|vp/va.copolymer|vp/dmapa.copolymer|vinyl.caprolactam|dimethicone|copolymer|polyurethane|polyester|starch|carbomer|cellulose|chitosan|guar.hydroxypropyltrimonium|polyvinyl.alcohol|pullulan|shellac|copernicia.cerifera|cera.alba|beeswax|candelilla.wax)'
  AND film_forming IS NOT true;

-- =============================================================================
-- PART 6: PREGNANCY SAFETY (flag unsafe ingredients)
-- =============================================================================

UPDATE ingredients SET pregnancy_safe = false, updated_at = now()
WHERE (tier IS NULL OR tier != 1)
  AND lower(name) ~ '(retinoid|tretinoin|isotretinoin|adapalene|tazarotene|bexarotene|salicylic.acid|benzoyl.peroxide|hydroquinone|oxybenzone|phthalate|dibutyl.phthalate|formaldehyde|toluene|paraben|aluminum.chloride|hexahydrate|tea.tree.oil)'
  AND pregnancy_safe IS NOT false;

-- =============================================================================
-- VERIFICATION QUERIES (run after migration to check results)
-- =============================================================================

-- UV filter generation check
-- SELECT name, uv_filter_generation, category FROM ingredients WHERE category = 'uv_filter' ORDER BY uv_filter_generation;

-- Comedogenic coverage
-- SELECT count(*) as with_comedo FROM ingredients WHERE comedogenic IS NOT NULL;
-- SELECT comedogenic, count(*) FROM ingredients WHERE comedogenic IS NOT NULL GROUP BY comedogenic ORDER BY comedogenic;

-- Skin type fit coverage
-- SELECT count(*) as with_stf FROM ingredients WHERE skin_type_fit IS NOT NULL;

-- Safety flags
-- SELECT 'allergen', count(*) FROM ingredients WHERE allergen_flag = true
-- UNION ALL SELECT 'endocrine', count(*) FROM ingredients WHERE endocrine_disruptor = true
-- UNION ALL SELECT 'carcinogen', count(*) FROM ingredients WHERE carcinogen_flag = true;
