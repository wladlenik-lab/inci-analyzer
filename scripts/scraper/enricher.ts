/**
 * Automatic ingredient enrichment.
 * Fills rating, category, pregnancySafe, comedogenic, conflicts, synergies,
 * functions, description, notes using keyword rules + curated known database.
 *
 * No manual input required. Runs entirely automatically.
 */

import * as fs from 'fs';
import { normalizeName } from './normalizer.js';
import { RateLimiter } from './rate-limiter.js';
import type { RawIngredient } from './sources/obf.js';
import { KNOWN_DATABASE } from './known-database.js';

/* ──────────────────────────────
   1. TIER 1 MASTER KNOWN DATABASE
   259+ verified, fully annotated entries
   ────────────────────────────── */

export interface EnrichmentData {
  rating?: number | null;
  category?: string;
  pregnancySafe?: boolean | null;
  comedogenic?: number | null;
  functions?: string[];
  conflicts?: string[];
  synergies?: string[];
  description?: string;
  notes?: string;
  skinTypeFit?: { oily: number; dry: number; sensitive: number; acne: number };
  uvFilterGeneration?: number | null;
  minEffectivePct?: number | null;
  maxSafePct?: number | null;
  typicalConcentration?: string;
  fungalAcneSafe?: boolean | null;
  endocrineDisruptor?: boolean | null;
  carcinogenFlag?: boolean | null;
  allergenFlag?: boolean | null;
  source?: string;
  tier?: number;
  verified?: boolean;
  // ═══════════════════════════════════════════════════════════════
  //  HAIR-SPECIFIC FIELDS (Phase 4 — Hair analysis)
  // ═══════════════════════════════════════════════════════════════
  hairPorosityFit?: { low: number; medium: number; high: number };
  scalpTypeFit?: { dry: number; oily: number; sensitive: number; dandruff: number };
  hairTypeFit?: { fine: number; medium: number; thick: number; curly: number; color_treated: number; damaged: number };
  hairFunctions?: string[];
  sulfateFree?: boolean | null;
  proteinSensitive?: boolean | null;
  filmForming?: boolean | null;
  waterSoluble?: boolean | null;
  scalpIrritant?: boolean | null;
  dhtBlocker?: boolean | null;
  fungalScalpSafe?: boolean | null;
}
/* ──────────────────────────────
   2. KEYWORD RULES FOR AUTO CLASS
   ────────────────────────────── */

interface KeywordRule {
  pattern: RegExp;
  category?: string;
  rating?: number;
  pregnancySafe?: boolean;
  functions?: string[];
}

const KEYWORD_RULES: KeywordRule[] = [
  // ── SURFACTANTS / CLEANSERS ──
  { pattern: /sulfate|sulfonate/, category: 'surfactant', rating: 2, pregnancySafe: true, functions: ['cleansing', 'foaming'] },
  { pattern: /glucoside/, category: 'surfactant', rating: 1, pregnancySafe: true, functions: ['cleansing'] },
  { pattern: /betaine/, category: 'surfactant', rating: 1, pregnancySafe: true, functions: ['cleansing', 'foaming'] },
  { pattern: /cocamidopropyl|coco-glucoside|lauryl glucoside|decyl glucoside/, category: 'surfactant', rating: 1, pregnancySafe: true, functions: ['cleansing'] },
  { pattern: /sodium lauroyl|sodium cocoyl|potassium cocoyl/, category: 'surfactant', rating: 1, pregnancySafe: true, functions: ['cleansing', 'foaming'] },
  { pattern: /coco-betaine|sultaine/, category: 'surfactant', rating: 1, pregnancySafe: true, functions: ['cleansing'] },
  { pattern: /isethionate/, category: 'surfactant', rating: 1, pregnancySafe: true, functions: ['cleansing'] },
  { pattern: /sarcosinate/, category: 'surfactant', rating: 1, pregnancySafe: true, functions: ['cleansing'] },

  // ── PRESERVATIVES / ANTIMICROBIALS ──
  { pattern: /paraben|parahydroxybenzoate/, category: 'preservative', rating: 2, pregnancySafe: false, functions: ['preservative'] },
  { pattern: /phenoxyethanol|ethoxyethanol/, category: 'preservative', rating: 2, pregnancySafe: true, functions: ['preservative'] },
  { pattern: /benzoate|benzoic acid/, category: 'preservative', rating: 1, pregnancySafe: true, functions: ['preservative'] },
  { pattern: /sorbate|sorbic acid/, category: 'preservative', rating: 1, pregnancySafe: true, functions: ['preservative'] },
  { pattern: /dehydroacetic|dehydroacetate/, category: 'preservative', rating: 1, pregnancySafe: true, functions: ['preservative'] },
  { pattern: /benzyl alcohol|benzylalcohol/, category: 'preservative', rating: 2, pregnancySafe: true, functions: ['preservative', 'solvent'] },
  { pattern: /ethylhexylglycerin|caprylyl glycol|pentylene glycol|hexylene glycol/, category: 'preservative', rating: 1, pregnancySafe: true, functions: ['preservative'] },
  { pattern: /iodopropynyl butylcarbamate/, category: 'preservative', rating: 2, pregnancySafe: true, functions: ['preservative'] },
  { pattern: /dmdm hydantoin|imidazolidinyl urea|diazolidinyl urea/, category: 'preservative', rating: 3, pregnancySafe: false, functions: ['preservative'] },
  { pattern: /methylisothiazolinone|methylchloroisothiazolinone/, category: 'preservative', rating: 3, pregnancySafe: false, functions: ['preservative'] },
  { pattern: /quaternium|polyquaternium/, category: 'preservative', rating: 2, pregnancySafe: true, functions: ['preservative', 'conditioning'] },
  { pattern: /triclosan|triclocarban/, category: 'preservative', rating: 3, pregnancySafe: false, functions: ['antimicrobial'] },

  // ── RETINOIDS / VITAMIN A ──
  { pattern: /retinol|retinoid|retinyl|retinal|retinoic|tretinoin|adapalene|tazarotene|isotretinoin/, category: 'active', rating: 2, pregnancySafe: false, functions: ['anti_aging', 'cell_renewal'] },

  // ── ACIDS (AHA, BHA, PHA, ETC.) ──
  { pattern: /salicylic|salicylate/, category: 'active', rating: 2, pregnancySafe: false, functions: ['exfoliant', 'pore_cleansing'] },
  { pattern: /glycolic|glycolate/, category: 'active', rating: 1, pregnancySafe: true, functions: ['exfoliant', 'brightening'] },
  { pattern: /lactic|lactate/, category: 'active', rating: 1, pregnancySafe: true, functions: ['exfoliant', 'brightening', 'hydration'] },
  { pattern: /mandelic|mandelate/, category: 'active', rating: 1, pregnancySafe: true, functions: ['exfoliant', 'brightening'] },
  { pattern: /malic|malate/, category: 'active', rating: 1, pregnancySafe: true, functions: ['exfoliant', 'brightening'] },
  { pattern: /tartaric|tartrate/, category: 'active', rating: 1, pregnancySafe: true, functions: ['exfoliant'] },
  { pattern: /citric|citrate/, category: 'active', rating: 1, pregnancySafe: true, functions: ['exfoliant', 'ph_adjuster'] },
  { pattern: /phytic|phytate/, category: 'active', rating: 1, pregnancySafe: true, functions: ['exfoliant', 'antioxidant'] },
  { pattern: /gluconic|gluconate/, category: 'active', rating: 1, pregnancySafe: true, functions: ['exfoliant', 'hydration'] },
  { pattern: /azelaic|tranexamic|kojic/, category: 'active', rating: 1, pregnancySafe: true, functions: ['brightening', 'anti_inflammatory'] },
  { pattern: /kojic/, category: 'active', rating: 2, pregnancySafe: false, functions: ['brightening'] },
  { pattern: /ascorbic|ascorbyl/, category: 'active', rating: 1, pregnancySafe: true, functions: ['brightening', 'antioxidant'] },
  { pattern: /polyhydroxy|gluconolactone|lactobionic/, category: 'active', rating: 1, pregnancySafe: true, functions: ['exfoliant', 'hydration'] },
  { pattern: /acid$/, category: 'active', rating: 1, pregnancySafe: true, functions: ['exfoliant', 'active'] },

  // ── HUMECTANTS ──
  { pattern: /hyaluron|hyaluronate/, category: 'humectant', rating: 1, pregnancySafe: true, functions: ['hydration', 'plumping'] },
  { pattern: /glycerin|glycerol|glycereth/, category: 'humectant', rating: 1, pregnancySafe: true, functions: ['hydration'] },
  { pattern: /panthenol|provitamin b5|dexpanthenol/, category: 'humectant', rating: 1, pregnancySafe: true, functions: ['hydration', 'barrier_repair', 'soothing'] },
  { pattern: /urea/, category: 'humectant', rating: 1, pregnancySafe: true, functions: ['hydration', 'exfoliant'] },
  { pattern: /sorbitol|sorbitan/, category: 'humectant', rating: 1, pregnancySafe: true, functions: ['hydration'] },
  { pattern: /propylene glycol|propanediol|butylene glycol|pentylene glycol/, category: 'humectant', rating: 1, pregnancySafe: true, functions: ['hydration', 'solvent'] },
  { pattern: /sodium pca|pca$/, category: 'humectant', rating: 1, pregnancySafe: true, functions: ['hydration', 'skin_conditioning'] },
  { pattern: /betaine/, category: 'humectant', rating: 1, pregnancySafe: true, functions: ['hydration'] },
  { pattern: /inositol|erythritol|xylitol/, category: 'humectant', rating: 1, pregnancySafe: true, functions: ['hydration'] },
  { pattern: /trehalose/, category: 'humectant', rating: 1, pregnancySafe: true, functions: ['hydration'] },

  // ── BARRIER / CERAMIDES ──
  { pattern: /ceramide/, category: 'barrier', rating: 1, pregnancySafe: true, functions: ['barrier_repair', 'hydration'] },
  { pattern: /cholesterol/, category: 'barrier', rating: 1, pregnancySafe: true, functions: ['barrier_repair', 'emollient'] },
  { pattern: /phytosphingosine|sphingosine/, category: 'barrier', rating: 1, pregnancySafe: true, functions: ['barrier_repair'] },

  // ── PEPTIDES ──
  { pattern: /peptide|oligopeptide|polypeptide|tripeptide|tetrapeptide|pentapeptide|hexapeptide/, category: 'active', rating: 1, pregnancySafe: true, functions: ['anti_aging', 'collagen_boost'] },
  { pattern: /copper peptide|ghk-cu/, category: 'active', rating: 1, pregnancySafe: true, functions: ['skin_repair', 'anti_aging'] },

  // ── ALCOHOLS (careful: fatty alcohols vs drying) ──
  { pattern: /cetyl alcohol|stearyl alcohol|cetearyl alcohol|behenyl alcohol|lauryl alcohol|myristyl alcohol/, category: 'emollient', rating: 1, pregnancySafe: true, functions: ['emollient'] },
  { pattern: /alcohol$|ethanol$|denat\.?|sd alcohol|isopropyl alcohol/, category: 'solvent', rating: 2, pregnancySafe: true, functions: ['solvent', 'penetration_enhancer'] },

  // ── EMOLLIENTS / OILS / LIPIDS ──
  { pattern: /oil$/, category: 'emollient', rating: 1, pregnancySafe: true, functions: ['emollient'] },
  { pattern: /butter$/, category: 'emollient', rating: 1, pregnancySafe: true, functions: ['emollient'] },
  { pattern: /wax$/, category: 'emollient', rating: 1, pregnancySafe: true, functions: ['emollient'] },
  { pattern: /squalane|squalene/, category: 'emollient', rating: 1, pregnancySafe: true, functions: ['hydration', 'emollient'] },
  { pattern: /triglyceride|caprate|caprylate|laurate|myristate|palmitate|stearate|oleate|linoleate/, category: 'emollient', rating: 1, pregnancySafe: true, functions: ['emollient', 'skin_conditioning'] },
  { pattern: /ester$|esters/, category: 'emollient', rating: 1, pregnancySafe: true, functions: ['emollient'] },
  { pattern: /isopropyl myristate|isopropyl palmitate/, category: 'emollient', rating: 2, pregnancySafe: true, functions: ['emollient'] },
  { pattern: /mineral oil|paraffinum liquidum|petrolatum|petroleum jelly|vaseline/, category: 'emollient', rating: 1, pregnancySafe: true, functions: ['emollient', 'occlusive'] },
  { pattern: /lanolin|lanolate|lanolin alcohol/, category: 'emollient', rating: 2, pregnancySafe: true, functions: ['emollient'] },
  { pattern: /cocoa butter/, category: 'emollient', rating: 2, pregnancySafe: true, functions: ['emollient'] },
  { pattern: /coconut oil/, category: 'emollient', rating: 2, pregnancySafe: true, functions: ['emollient', 'antimicrobial'] },
  { pattern: /jojoba/, category: 'emollient', rating: 1, pregnancySafe: true, functions: ['emollient', 'sebum_control'] },
  { pattern: /rosehip|rose hip/, category: 'emollient', rating: 1, pregnancySafe: true, functions: ['emollient', 'brightening'] },
  { pattern: /argan|marula|baobab|moringa/, category: 'emollient', rating: 1, pregnancySafe: true, functions: ['emollient', 'antioxidant'] },

  // ── SILICONES ──
  { pattern: /silicone|siloxane|dimethicone|trimethicone|cyclomethicone|cyclopentasiloxane|cyclohexasiloxane|phenyl trimethicone|amodimethicone/, category: 'silicone', rating: 1, pregnancySafe: true, functions: ['emollient', 'slip_agent'] },
  { pattern: /dimethiconol/, category: 'silicone', rating: 1, pregnancySafe: true, functions: ['emollient'] },
  { pattern: /polysilicone/, category: 'silicone', rating: 1, pregnancySafe: true, functions: ['emollient'] },

  // ── UV FILTERS ──
  { pattern: /zinc oxide|titanium dioxide/, category: 'uv_filter', rating: 1, pregnancySafe: true, functions: ['uv_protection'] },
  { pattern: /oxybenzone|benzophenone/, category: 'uv_filter', rating: 3, pregnancySafe: false, functions: ['uv_protection'] },
  { pattern: /octinoxate|octyl methoxycinnamate|ethylhexyl methoxycinnamate/, category: 'uv_filter', rating: 2, pregnancySafe: false, functions: ['uv_protection'] },
  { pattern: /avobenzone|butyl methoxydibenzoylmethane/, category: 'uv_filter', rating: 2, pregnancySafe: false, functions: ['uv_protection'] },
  { pattern: /octocrylene|octisalate|homosalate|ensulizole|padimate|tinosorb|meradimate|octyl triazone/, category: 'uv_filter', rating: 2, pregnancySafe: false, functions: ['uv_protection'] },
  { pattern: /nano.*titanium|nano.*zinc/, category: 'uv_filter', rating: 2, pregnancySafe: true, functions: ['uv_protection'] },

  // ── FRAGRANCE / ESSENTIAL OILS ──
  { pattern: /fragrance|parfum|perfume|aroma/, category: 'fragrance', rating: 2, pregnancySafe: false, functions: ['fragrance'] },
  { pattern: /essential oil|essential oils|lavender oil|tea tree oil|peppermint oil|eucalyptus oil|rosemary oil|thyme oil|oregano oil|cinnamon oil|clove oil|lemongrass oil|bergamot oil|orange oil|lemon oil|lime oil|grapefruit oil|mandarin oil|neroli oil|ylang|ylang|patchouli oil|sandalwood oil|cedarwood oil|juniper oil|sage oil|clary sage oil|fennel oil|anise oil|camphor|wintergreen|menthol/, category: 'fragrance', rating: 2, pregnancySafe: false, functions: ['fragrance'] },
  { pattern: /limonene|linalool|citronellol|geraniol|eugenol|coumarin|citral|farnesol|benzyl benzoate|benzyl salicylate|hexyl cinnamal|butylphenyl methylpropional|hydroxycitronellal|amyl cinnamal|alpha-isomethyl ionone/, category: 'fragrance', rating: 2, pregnancySafe: false, functions: ['fragrance'] },

  // ── VITAMINS / ANTIOXIDANTS ──
  { pattern: /vitamin c|ascorbic|ascorbyl/, category: 'active', rating: 1, pregnancySafe: true, functions: ['brightening', 'antioxidant'] },
  { pattern: /vitamin e|tocopherol|tocotrienol/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant'] },
  { pattern: /niacinamide|nicotinamide|vitamin b3/, category: 'active', rating: 1, pregnancySafe: true, functions: ['brightening', 'barrier_repair', 'sebum_control'] },
  { pattern: /panthenol|provitamin b5|calcium pantothenate/, category: 'humectant', rating: 1, pregnancySafe: true, functions: ['hydration', 'barrier_repair'] },
  { pattern: /vitamin a|retinol|retinoid|retinyl|retinal|retinoic|tretinoin/, category: 'active', rating: 2, pregnancySafe: false, functions: ['anti_aging', 'cell_renewal'] },
  { pattern: /vitamin b6|pyridoxine|vitamin b12|cobalamin|biotin|vitamin h/, category: 'vitamin', rating: 1, pregnancySafe: true, functions: ['skin_conditioning'] },
  { pattern: /vitamin d|calciferol|cholecalciferol/, category: 'vitamin', rating: 1, pregnancySafe: true, functions: ['skin_conditioning'] },
  { pattern: /vitamin k|phytonadione/, category: 'vitamin', rating: 1, pregnancySafe: true, functions: ['skin_conditioning'] },
  { pattern: /ferulic acid|ferulate/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'stabilizer'] },
  { pattern: /resveratrol|pterostilbene/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'anti_aging'] },
  { pattern: /coenzyme q10|ubiquinone|ubiquinol|idebenone/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'anti_aging'] },
  { pattern: /glutathione|alpha lipoic|lipoic acid/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant'] },
  { pattern: /green tea|camellia sinensis|egcg|epigallocatechin/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'anti_inflammatory'] },
  { pattern: /grape seed extract|vitis vinifera|proanthocyanidin/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant'] },

  // ── BRIGHTENING / PIGMENTATION ──
  { pattern: /arbutin|alpha arbutin|beta arbutin/, category: 'active', rating: 1, pregnancySafe: true, functions: ['brightening'] },
  { pattern: /tranexamic|kojic|azelaic/, category: 'active', rating: 1, pregnancySafe: true, functions: ['brightening', 'anti_inflammatory'] },
  { pattern: /kojic/, category: 'active', rating: 2, pregnancySafe: false, functions: ['brightening'] },
  { pattern: /hydroquinone|mequinol|arbutin/, category: 'active', rating: 3, pregnancySafe: false, functions: ['depigmenting'] },
  { pattern: /licorice|dipotassium glycyrrhizate|glycyrrhizic|glycyrrhetinic/, category: 'active', rating: 1, pregnancySafe: true, functions: ['brightening', 'anti_inflammatory'] },

  // ── SOOTHING / ANTI-INFLAMMATORY ──
  { pattern: /allantoin/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'skin_repair'] },
  { pattern: /bisabolol|bisabolene/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'anti_inflammatory'] },
  { pattern: /centella|asiaticoside|madecassoside|madecassic|asiatic acid/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'anti_inflammatory', 'barrier_repair'] },
  { pattern: /chamomile|chamomilla|matricaria|bisabolol/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'anti_inflammatory'] },
  { pattern: /aloe|aloe barbadensis|aloe vera/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'hydration'] },
  { pattern: /calendula|marigold/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'anti_inflammatory'] },
  { pattern: /oat|avena sativa|colloidal oat/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'barrier_repair'] },
  { pattern: /cucumber|cucumis sativus/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'hydration'] },
  { pattern: /witch hazel|hamamelis/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'astringent'] },
  { pattern: /willow bark|salix alba/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'anti_inflammatory'] },
  { pattern: /licorice|glycyrrhiza/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'brightening'] },
  { pattern: /cica|tiger grass/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'barrier_repair'] },
  { pattern: /mugwort|artemisia/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'anti_inflammatory'] },
  { pattern: /propolis|bee glue/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'antimicrobial'] },
  { pattern: /snail|snail secretion|snail mucin/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'barrier_repair', 'hydration'] },
  { pattern: /honey|manuka|royal jelly/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'antimicrobial', 'hydration'] },
  { pattern: /caffeine|coffee|theobromine/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'circulation_boost'] },

  // ── BOTANICAL EXTRACTS ──
  { pattern: /extract$/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['botanical_extract'] },
  { pattern: /root extract|leaf extract|flower extract|fruit extract|seed extract|bark extract|stem extract|berry extract/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['botanical_extract'] },
  { pattern: /ginseng|panax ginseng/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['botanical_extract', 'anti_aging'] },

  // ── PROTEINS / COLLAGEN / KERATIN ──
  { pattern: /protein|keratin|collagen|elastin|fibroin|silk|wheat protein|soy protein|rice protein|pea protein|oat protein/, category: 'protein', rating: 1, pregnancySafe: true, functions: ['skin_conditioning', 'barrier_repair'] },
  { pattern: /hydrolyzed|hydrolysate/, category: 'protein', rating: 1, pregnancySafe: true, functions: ['skin_conditioning', 'hydration'] },
  { pattern: /amino acid|arginine|lysine|histidine|glycine|alanine|serine|proline|threonine|valine|leucine|isoleucine|phenylalanine|tyrosine|tryptophan|methionine|cysteine|cystine|aspartic acid|asparagine|glutamic acid|glutamine/, category: 'protein', rating: 1, pregnancySafe: true, functions: ['skin_conditioning', 'barrier_repair'] },

  // ── ENZYMES ──
  { pattern: /enzyme|bromelain|papain|protease|lipase|amylase|subtilisin/, category: 'enzyme', rating: 1, pregnancySafe: true, functions: ['exfoliant'] },

  // ── VITAMIN C DERIVATIVES ──
  { pattern: /sodium ascorbyl phosphate|magnesium ascorbyl phosphate|ascorbyl glucoside|ascorbyl tetraisopalmitate|ethyl ascorbic acid|ascorbyl palmitate/, category: 'active', rating: 1, pregnancySafe: true, functions: ['brightening', 'antioxidant'] },

  // ── NIACINAMIDE DERIVATIVES ──
  { pattern: /niacinamide|nicotinamide|niacin/, category: 'active', rating: 1, pregnancySafe: true, functions: ['brightening', 'barrier_repair', 'sebum_control'] },

  // ── ZINC DERIVATIVES ──
  { pattern: /zinc pca|zinc sulfate|zinc oxide|zinc gluconate|zinc chloride/, category: 'active', rating: 1, pregnancySafe: true, functions: ['sebum_control', 'soothing'] },

  // ── OTHER FUNCTIONAL ──
  { pattern: /caffeine/, category: 'other', rating: 1, pregnancySafe: true, functions: ['circulation_boost'] },
  { pattern: /adenosine/, category: 'other', rating: 1, pregnancySafe: true, functions: ['anti_aging', 'soothing'] },
  { pattern: /ectoin|ectoine/, category: 'other', rating: 1, pregnancySafe: true, functions: ['barrier_repair', 'anti_aging'] },
  { pattern: /squalane|hemisqualane/, category: 'emollient', rating: 1, pregnancySafe: true, functions: ['emollient'] },
  { pattern: /polyquaternium|quaternium/, category: 'other', rating: 1, pregnancySafe: true, functions: ['conditioning'] },
  { pattern: /behentrimonium|cetrimonium|steartrimonium/, category: 'other', rating: 1, pregnancySafe: true, functions: ['conditioning', 'emulsifying'] },
  { pattern: /peg|polyethylene glycol|ppg|propylene glycol/, category: 'other', rating: 1, pregnancySafe: true, functions: ['solvent', 'penetration_enhancer'] },
  { pattern: /peg-[0-9]+|polysorbate|sorbitan/, category: 'other', rating: 1, pregnancySafe: true, functions: ['emulsifier', 'solubilizer'] },
  { pattern: /carbomer|carbopol/, category: 'other', rating: 1, pregnancySafe: true, functions: ['thickener', 'stabilizer'] },
  { pattern: /xanthan|guar|locust bean|carob/, category: 'other', rating: 1, pregnancySafe: true, functions: ['thickener', 'stabilizer'] },
  { pattern: /cellulose|microcrystalline cellulose|cellulose gum/, category: 'other', rating: 1, pregnancySafe: true, functions: ['thickener', 'stabilizer'] },
  { pattern: /mica|talc|silica|kaolin|bentonite|montmorillonite/, category: 'other', rating: 1, pregnancySafe: true, functions: ['absorbent', 'texture'] },
  { pattern: /titanium dioxide|zinc oxide.*nano/, category: 'other', rating: 1, pregnancySafe: true, functions: ['uv_protection', 'white_pigment'] },
  { pattern: /edta|etidronate|phytate/, category: 'other', rating: 1, pregnancySafe: true, functions: ['chelating_agent'] },
  { pattern: /triethanolamine|tea$|dea$|mea$/, category: 'other', rating: 2, pregnancySafe: true, functions: ['ph_adjuster', 'emulsifier'] },
  { pattern: /sodium hydroxide|potassium hydroxide|ammonium hydroxide/, category: 'other', rating: 2, pregnancySafe: true, functions: ['ph_adjuster'] },
  { pattern: /citric acid|sodium citrate|potassium citrate/, category: 'other', rating: 1, pregnancySafe: true, functions: ['ph_adjuster'] },
  { pattern: /lactic acid|sodium lactate/, category: 'other', rating: 1, pregnancySafe: true, functions: ['ph_adjuster', 'hydration'] },

  // ── WATER / SOLVENTS ──
  { pattern: /water|aqua$/, category: 'solvent', rating: 1, pregnancySafe: true, functions: ['solvent', 'hydration'] },
  { pattern: /ethanol$|ethyl alcohol|sd alcohol|alcohol denat/, category: 'solvent', rating: 2, pregnancySafe: true, functions: ['solvent', 'penetration_enhancer'] },
  { pattern: /isopropyl alcohol|isopropanol/, category: 'solvent', rating: 2, pregnancySafe: true, functions: ['solvent', 'antimicrobial'] },

  // ── ACTIVE ACNE TREATMENTS ──
  { pattern: /benzoyl peroxide/, category: 'active', rating: 2, pregnancySafe: false, functions: ['acne_treatment', 'antimicrobial'] },
  { pattern: /tea tree|melaleuca/, category: 'active', rating: 2, pregnancySafe: false, functions: ['acne_treatment', 'antimicrobial'] },
  { pattern: /sulfur|precipitated sulfur|colloidal sulfur/, category: 'active', rating: 2, pregnancySafe: true, functions: ['acne_treatment', 'antimicrobial'] },

  // ── HAIR CARE SPECIFIC ──
  { pattern: /behentrimonium methosulfate|cetrimonium chloride|stearalkonium chloride|polyquaternium/, category: 'other', rating: 1, pregnancySafe: true, functions: ['conditioning', 'antistatic'] },
  { pattern: /panthenol.*hair|hydrolyzed.*protein.*hair|keratin.*hair|collagen.*hair/, category: 'protein', rating: 1, pregnancySafe: true, functions: ['conditioning', 'strengthening'] },

  // ── ANTIBACTERIALS / ANTIFUNGALS ──
  { pattern: /chlorhexidine|povidone-iodine|benzalkonium|cetrimide/, category: 'preservative', rating: 2, pregnancySafe: true, functions: ['antimicrobial'] },

  // ── MINERALS / CLAYS ──
  { pattern: /kaolin|bentonite|montmorillonite|zeolite| Fuller|fuller/, category: 'other', rating: 1, pregnancySafe: true, functions: ['absorbent', 'detoxifying'] },

  // ── COLLAGEN BOOSTERS / MATRIXYL ──
  { pattern: /matrixyl|palmitoyl.*peptide|acetyl.*peptide/, category: 'active', rating: 1, pregnancySafe: true, functions: ['anti_aging', 'collagen_boost'] },
  { pattern: /bakuchiol/, category: 'active', rating: 1, pregnancySafe: true, functions: ['anti_aging', 'cell_renewal'] },

  // ── EXFOLIANTS / PHYSICAL ──
  { pattern: /microbead|microsphere|jojoba ester.*scrub|apricot kernel|walnut shell|bamboo.*powder|sugar.*scrub|salt.*scrub/, category: 'other', rating: 1, pregnancySafe: true, functions: ['physical_exfoliant'] },

  // ── RETINOID-LIKE (non-prescription) ──
  { pattern: /bakuchiol|phyto-retinol|bidens pilosa/, category: 'active', rating: 1, pregnancySafe: true, functions: ['anti_aging', 'cell_renewal'] },
  { pattern: /granactive retinoid|hydroxypinacolone retinoate/, category: 'active', rating: 2, pregnancySafe: false, functions: ['anti_aging', 'cell_renewal'] },

  // ── HAIR CARE EXPANDED ──
  { pattern: /keratin|hydrolyzed keratin|keratin amino acids/, category: 'protein', rating: 1, pregnancySafe: true, functions: ['conditioning', 'strengthening', 'hair_repair'] },
  { pattern: /silk amino acid|silk protein|sericin|fibroin/, category: 'protein', rating: 1, pregnancySafe: true, functions: ['conditioning', 'smoothing'] },
  { pattern: /wheat amino acid|soy amino acid|rice amino acid|oat amino acid/, category: 'protein', rating: 1, pregnancySafe: true, functions: ['conditioning', 'strengthening'] },
  { pattern: /quaternium|behentrimonium|cetrimonium|steartrimonium|dicetyldimonium/, category: 'other', rating: 1, pregnancySafe: true, functions: ['conditioning', 'antistatic', 'detangling'] },
  { pattern: /amodimethicone|trimethylsilylamodimethicone/, category: 'silicone', rating: 1, pregnancySafe: true, functions: ['conditioning', 'heat_protection'] },
  { pattern: /dimethicone copolyol|peg-.*dimethicone|ppg-.*dimethicone/, category: 'silicone', rating: 1, pregnancySafe: true, functions: ['conditioning', 'water_soluble'] },
  { pattern: /cyclopentasiloxane|cyclohexasiloxane|cyclotetrasiloxane/, category: 'silicone', rating: 1, pregnancySafe: true, functions: ['conditioning', 'volatile'] },
  { pattern: /zinc pyrithione|pyrithione zinc/, category: 'active', rating: 1, pregnancySafe: true, functions: ['anti_dandruff', 'antimicrobial'] },
  { pattern: /ketoconazole|climbazole|octopirox|piroctone olamine/, category: 'active', rating: 2, pregnancySafe: true, functions: ['anti_dandruff', 'antifungal'] },
  { pattern: /selenium sulfide/, category: 'active', rating: 2, pregnancySafe: false, functions: ['anti_dandruff', 'antifungal'] },
  { pattern: /salicylic acid.*scalp|salicylic.*hair/, category: 'active', rating: 2, pregnancySafe: false, functions: ['anti_dandruff', 'exfoliant'] },
  { pattern: /minoxidil/, category: 'active', rating: 2, pregnancySafe: false, functions: ['hair_growth'] },
  { pattern: /finasteride|dutasteride/, category: 'active', rating: 2, pregnancySafe: false, functions: ['hair_growth', 'dht_blocker'] },
  { pattern: /biotin|vitamin h/, category: 'vitamin', rating: 1, pregnancySafe: true, functions: ['hair_growth', 'strengthening'] },
  { pattern: /caffeine.*scalp|caffeine.*hair/, category: 'other', rating: 1, pregnancySafe: true, functions: ['hair_growth', 'circulation_boost'] },
  { pattern: /saw palmetto|pygeum/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['hair_growth', 'dht_blocker'] },
  { pattern: /rosemary.*oil|rosemary extract|rosmarinus/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['hair_growth', 'circulation_boost'] },
  { pattern: /castor oil|ricinus communis/, category: 'emollient', rating: 1, pregnancySafe: true, functions: ['hair_growth', 'emollient'] },
  { pattern: /peppermint oil|mentha piperita/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['circulation_boost', 'cooling'] },
  { pattern: /honey|manuka honey|propolis|royal jelly/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['conditioning', 'antimicrobial', 'hydration'] },
  { pattern: /argan oil.*hair|moroccan oil/, category: 'emollient', rating: 1, pregnancySafe: true, functions: ['conditioning', 'heat_protection'] },
  { pattern: /coconut oil.*hair/, category: 'emollient', rating: 1, pregnancySafe: true, functions: ['conditioning', 'penetration'] },
  { pattern: /shea butter.*hair|mango butter.*hair/, category: 'emollient', rating: 1, pregnancySafe: true, functions: ['conditioning', 'moisturizing'] },
  { pattern: /aloe.*hair|aloe vera.*hair/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['conditioning', 'soothing'] },
  { pattern: /amla|indian gooseberry|emblica/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['hair_growth', 'strengthening'] },
  { pattern: /brahmi|bacopa monnieri/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['hair_growth', 'strengthening'] },
  { pattern: /bhringraj|eclipta alba/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['hair_growth', 'strengthening'] },
  { pattern: /hibiscus|hibiscus rosa-sinensis/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['conditioning', 'shine'] },
  { pattern: /shikakai|acacia concinna/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['cleansing', 'conditioning'] },
  { pattern: /reetha|soapnut|sapindus/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['cleansing', 'conditioning'] },
  { pattern: /henna|lawsonia inermis/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['colorant', 'conditioning'] },
  { pattern: /indigo|indigofera tinctoria/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['colorant'] },
  { pattern: /cassia|senna italica/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['conditioning', 'colorant'] },

  // ── UV FILTERS DETAILED ──
  // Physical / inorganic
  { pattern: /zinc oxide|titanium dioxide/, category: 'uv_filter', rating: 1, pregnancySafe: true, functions: ['uv_protection', 'physical_filter'] },
  // Old chemical filters (potentially problematic)
  { pattern: /oxybenzone|benzophenone-3/, category: 'uv_filter', rating: 3, pregnancySafe: false, functions: ['uv_protection', 'chemical_filter'] },
  { pattern: /octinoxate|ethylhexyl methoxycinnamate|octyl methoxycinnamate/, category: 'uv_filter', rating: 2, pregnancySafe: false, functions: ['uv_protection', 'chemical_filter'] },
  { pattern: /homosalate/, category: 'uv_filter', rating: 2, pregnancySafe: false, functions: ['uv_protection', 'chemical_filter'] },
  { pattern: /octocrylene/, category: 'uv_filter', rating: 2, pregnancySafe: false, functions: ['uv_protection', 'chemical_filter'] },
  { pattern: /octisalate|ethylhexyl salicylate/, category: 'uv_filter', rating: 2, pregnancySafe: false, functions: ['uv_protection', 'chemical_filter'] },
  { pattern: /padimate o|octyl dimethyl paba/, category: 'uv_filter', rating: 3, pregnancySafe: false, functions: ['uv_protection', 'chemical_filter'] },
  // New / modern chemical filters (better safety profile)
  { pattern: /avobenzone|butyl methoxydibenzoylmethane/, category: 'uv_filter', rating: 2, pregnancySafe: true, functions: ['uv_protection', 'chemical_filter', 'uva'] },
  { pattern: /tinosorb s|bis-ethylhexyloxyphenol methoxyphenyl triazine|bemotrizinol/, category: 'uv_filter', rating: 1, pregnancySafe: true, functions: ['uv_protection', 'chemical_filter', 'broad_spectrum'] },
  { pattern: /tinosorb m|methylene bis-benzotriazolyl tetramethylbutylphenol/, category: 'uv_filter', rating: 1, pregnancySafe: true, functions: ['uv_protection', 'chemical_filter', 'broad_spectrum'] },
  { pattern: /uvinul a plus|diethylamino hydroxybenzoyl hexyl benzoate|dhhb/, category: 'uv_filter', rating: 1, pregnancySafe: true, functions: ['uv_protection', 'chemical_filter', 'uva'] },
  { pattern: /uvinul t 150|ethylhexyl triazone/, category: 'uv_filter', rating: 1, pregnancySafe: true, functions: ['uv_protection', 'chemical_filter', 'uvb'] },
  { pattern: /polysilicone-15|parsol slx/, category: 'uv_filter', rating: 1, pregnancySafe: true, functions: ['uv_protection', 'chemical_filter', 'uvb'] },
  { pattern: /iscotrizinol|uva guards|triasorb/, category: 'uv_filter', rating: 1, pregnancySafe: true, functions: ['uv_protection', 'chemical_filter', 'broad_spectrum'] },
  { pattern: /meradimate|menthyl anthranilate/, category: 'uv_filter', rating: 2, pregnancySafe: true, functions: ['uv_protection', 'chemical_filter'] },
  { pattern: /ensulizole|phenylbenzimidazole sulfonic acid/, category: 'uv_filter', rating: 2, pregnancySafe: true, functions: ['uv_protection', 'chemical_filter', 'uvb'] },
  // Nano versions
  { pattern: /nano.*zinc oxide|nano.*titanium dioxide|micronized zinc|micronized titanium/, category: 'uv_filter', rating: 2, pregnancySafe: true, functions: ['uv_protection', 'physical_filter', 'nano'] },

  // ── SILICONES WATER-SOLUBLE vs NON-SOLUBLE ──
  { pattern: /dimethicone|cyclomethicone|phenyl trimethicone|trimethylsiloxysilicate/, category: 'silicone', rating: 1, pregnancySafe: true, functions: ['emollient', 'slip_agent', 'water_insoluble'] },
  { pattern: /dimethiconol|dimethicone copolyol|peg-.*dimethicone|ppg-.*dimethicone|bis-peg.*dimethicone/, category: 'silicone', rating: 1, pregnancySafe: true, functions: ['emollient', 'water_soluble'] },
  { pattern: /amodimethicone|trimethylsilylamodimethicone/, category: 'silicone', rating: 1, pregnancySafe: true, functions: ['conditioning', 'heat_protection'] },
  { pattern: /cyclopentasiloxane|cyclohexasiloxane|decamethylcyclopentasiloxane|d5|d4|d6/, category: 'silicone', rating: 1, pregnancySafe: true, functions: ['emollient', 'volatile', 'spreading_agent'] },

  // ── SURFACTANTS: SULFATES vs GENTLE ──
  { pattern: /sodium lauryl sulfate|sls|sodium dodecyl sulfate/, category: 'surfactant', rating: 2, pregnancySafe: true, functions: ['cleansing', 'foaming', 'sulfate'] },
  { pattern: /sodium laureth sulfate|sles|sodium lauryl ether sulfate/, category: 'surfactant', rating: 2, pregnancySafe: true, functions: ['cleansing', 'foaming', 'sulfate'] },
  { pattern: /ammonium lauryl sulfate|ammonium laureth sulfate/, category: 'surfactant', rating: 2, pregnancySafe: true, functions: ['cleansing', 'foaming', 'sulfate'] },
  { pattern: /tea-lauryl sulfate|tea-dodecylbenzenesulfonate/, category: 'surfactant', rating: 2, pregnancySafe: true, functions: ['cleansing', 'foaming', 'sulfate'] },
  { pattern: /sodium coco-sulfate|sodium cocoyl sulfate/, category: 'surfactant', rating: 2, pregnancySafe: true, functions: ['cleansing', 'foaming', 'sulfate'] },
  // Gentle / non-sulfate surfactants
  { pattern: /sodium cocoyl isethionate|sci/, category: 'surfactant', rating: 1, pregnancySafe: true, functions: ['cleansing', 'foaming', 'gentle'] },
  { pattern: /sodium lauroyl methyl isethionate|slmi/, category: 'surfactant', rating: 1, pregnancySafe: true, functions: ['cleansing', 'foaming', 'gentle'] },
  { pattern: /cocamidopropyl betaine|capb/, category: 'surfactant', rating: 1, pregnancySafe: true, functions: ['cleansing', 'foaming', 'gentle'] },
  { pattern: /decyl glucoside|lauryl glucoside|coco-glucoside|caprylyl\/capryl glucoside/, category: 'surfactant', rating: 1, pregnancySafe: true, functions: ['cleansing', 'gentle', 'plant_derived'] },
  { pattern: /disodium cocoamphodiacetate|disodium laureth sulfosuccinate|mipa-laureth sulfate/, category: 'surfactant', rating: 1, pregnancySafe: true, functions: ['cleansing', 'gentle'] },
  { pattern: /sodium methyl cocoyl taurate|sodium cocoyl glutamate|sodium cocoyl alaninate/, category: 'surfactant', rating: 1, pregnancySafe: true, functions: ['cleansing', 'gentle', 'amino_acid_based'] },
  { pattern: /potassium cocoate|potassium olivate|sodium olivate|sodium cocoate/, category: 'surfactant', rating: 1, pregnancySafe: true, functions: ['cleansing', 'gentle', 'soap'] },

  // ── PIGMENTS / COLORANTS ──
  { pattern: /iron oxide|iron oxides|ci 77491|ci 77492|ci 77499/, category: 'pigment', rating: 1, pregnancySafe: true, functions: ['colorant'] },
  { pattern: /titanium dioxide.*pigment|ci 77891/, category: 'pigment', rating: 1, pregnancySafe: true, functions: ['colorant', 'white_pigment'] },
  { pattern: /mica|ci 77019/, category: 'pigment', rating: 1, pregnancySafe: true, functions: ['colorant', 'shimmer'] },
  { pattern: /carmine|cochineal|ci 75470/, category: 'pigment', rating: 1, pregnancySafe: true, functions: ['colorant', 'red'] },
  { pattern: /ultramarine|ci 77007/, category: 'pigment', rating: 1, pregnancySafe: true, functions: ['colorant', 'blue'] },
  { pattern: /chromium oxide|ci 77288/, category: 'pigment', rating: 1, pregnancySafe: true, functions: ['colorant', 'green'] },
  { pattern: /manganese violet|ci 77742/, category: 'pigment', rating: 1, pregnancySafe: true, functions: ['colorant', 'purple'] },
  { pattern: /barium sulfate|ci 77120/, category: 'pigment', rating: 1, pregnancySafe: true, functions: ['colorant', 'white'] },
  { pattern: /zinc sulfide|ci 77975/, category: 'pigment', rating: 1, pregnancySafe: true, functions: ['colorant', 'white'] },
  { pattern: /fd&c|d&c|ci 15|ci 16|ci 17|ci 18|ci 19|ci 20|ci 21|ci 22|ci 23|ci 24|ci 25|ci 26|ci 27|ci 28|ci 29|ci 30|ci 31|ci 32|ci 33|ci 34|ci 35|ci 36|ci 37|ci 38|ci 39|ci 40/, category: 'pigment', rating: 2, pregnancySafe: false, functions: ['colorant', 'synthetic'] },
  { pattern: /lake|aluminum lake|calcium lake|barium lake|strontium lake/, category: 'pigment', rating: 2, pregnancySafe: true, functions: ['colorant'] },

  // ── EMULSIFIERS ──
  { pattern: /glyceryl stearate|peg-.*stearate|glycol stearate/, category: 'other', rating: 1, pregnancySafe: true, functions: ['emulsifier'] },
  { pattern: /cetearyl alcohol|cetyl alcohol|stearyl alcohol/, category: 'emollient', rating: 1, pregnancySafe: true, functions: ['emulsifier', 'emollient'] },
  { pattern: /polysorbate|sorbitan|peg-.*sorbitan/, category: 'other', rating: 1, pregnancySafe: true, functions: ['emulsifier', 'solubilizer'] },
  { pattern: /lecithin|hydrogenated lecithin|phospholipid/, category: 'other', rating: 1, pregnancySafe: true, functions: ['emulsifier', 'penetration_enhancer'] },
  { pattern: /sorbitan olivate|cetearyl olivate|glyceryl oleate/, category: 'other', rating: 1, pregnancySafe: true, functions: ['emulsifier', 'plant_derived'] },
  { pattern: /xanthan gum|guar gum|locust bean gum|carob gum/, category: 'other', rating: 1, pregnancySafe: true, functions: ['thickener', 'stabilizer'] },
  { pattern: /carbomer|acrylates\/c10-30 alkyl acrylate crosspolymer/, category: 'other', rating: 1, pregnancySafe: true, functions: ['thickener', 'stabilizer'] },

  // ── ASTRINGENTS / TONERS ──
  { pattern: /witch hazel|hamamelis virginiana/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['astringent', 'soothing'] },
  { pattern: /alcohol.*witch hazel|hamamelis.*alcohol/, category: 'soothing', rating: 2, pregnancySafe: true, functions: ['astringent', 'soothing'] },
  { pattern: /apple cider vinegar|acv|vinegar/, category: 'other', rating: 2, pregnancySafe: true, functions: ['astringent', 'ph_adjuster'] },
  { pattern: /rose water|rosa damascena water|rose hydrosol/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'hydration', 'toner'] },
  { pattern: /orange blossom water|neroli water|citrus aurantium amara/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['soothing', 'hydration', 'toner'] },

  // ── FILM FORMERS / OPACIFIERS ──
  { pattern: /polyvinyl alcohol|pva|pvp|polyvinylpyrrolidone/, category: 'other', rating: 1, pregnancySafe: true, functions: ['film_former', 'holding_agent'] },
  { pattern: /vp\/va copolymer|acrylates copolymer/, category: 'other', rating: 1, pregnancySafe: true, functions: ['film_former', 'holding_agent'] },
  { pattern: /styrene\/acrylates copolymer|styrene\/vp copolymer/, category: 'other', rating: 1, pregnancySafe: true, functions: ['film_former', 'water_resistant'] },
  { pattern: /opacifier|styrene\/acrylates/, category: 'other', rating: 1, pregnancySafe: true, functions: ['opacifier'] },

  // ── ANTIOXIDANTS EXPANDED ──
  { pattern: /green tea|camellia sinensis|egcg|epigallocatechin gallate/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'anti_inflammatory', 'uv_protection'] },
  { pattern: /white tea|silver needle|camellia sinensis.*white/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'anti_inflammatory'] },
  { pattern: /black tea|kombucha|camellia sinensis.*black/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'anti_inflammatory'] },
  { pattern: /grape seed|vitis vinifera|proanthocyanidin|opc/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'anti_inflammatory'] },
  { pattern: /pomegranate|punica granatum|ellagic acid/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'brightening'] },
  { pattern: /curcumin|turmeric|curcuma longa/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'anti_inflammatory', 'brightening'] },
  { pattern: /astaxanthin|haematococcus pluvialis/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'anti_aging'] },
  { pattern: /lycopene|tomato extract|solanum lycopersicum/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'uv_protection'] },
  { pattern: /silymarin|milk thistle|silybum marianum/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'anti_inflammatory'] },
  { pattern: /quercetin|rutin|hesperidin|kaempferol|myricetin/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'anti_inflammatory'] },
  { pattern: /carnosine|l-carnosine/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'anti_aging', 'glycation_inhibitor'] },
  { pattern: /ergothioneine/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'anti_aging'] },
  { pattern: /superoxide dismutase|sod/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'enzyme'] },
  { pattern: /catalase/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'enzyme'] },
  { pattern: /peroxidase|glutathione peroxidase/, category: 'antioxidant', rating: 1, pregnancySafe: true, functions: ['antioxidant', 'enzyme'] },

  // ── PEPTIDES EXPANDED ──
  { pattern: /palmitoyl tripeptide|palmitoyl tetrapeptide|palmitoyl pentapeptide|palmitoyl hexapeptide/, category: 'active', rating: 1, pregnancySafe: true, functions: ['anti_aging', 'collagen_boost', 'peptide'] },
  { pattern: /acetyl hexapeptide|argireline|acetyl octapeptide|snap-8/, category: 'active', rating: 1, pregnancySafe: true, functions: ['anti_aging', 'muscle_relaxant', 'peptide'] },
  { pattern: /copper tripeptide|ghk-cu|copper peptide/, category: 'active', rating: 1, pregnancySafe: true, functions: ['skin_repair', 'anti_aging', 'collagen_boost'] },
  { pattern: /matrixyl|matrixyl 3000|matrixyl synthe'6/, category: 'active', rating: 1, pregnancySafe: true, functions: ['anti_aging', 'wrinkle_reduction', 'collagen_boost'] },
  { pattern: /reproage|juvenessence|telomerase/, category: 'active', rating: 1, pregnancySafe: true, functions: ['anti_aging', 'cell_renewal'] },

  // ── PROBIOTICS / PREBIOTICS ──
  { pattern: /lactobacillus|bifidobacterium|streptococcus thermophilus|saccharomyces/, category: 'other', rating: 1, pregnancySafe: true, functions: ['probiotic', 'barrier_repair', 'microbiome'] },
  { pattern: /galactomyces|saccharomyces ferment|yeast ferment/, category: 'other', rating: 1, pregnancySafe: true, functions: ['ferment', 'brightening', 'anti_aging'] },
  { pattern: /prebiotic|inulin|fructooligosaccharide|fos|glucomannan|xylooligosaccharide/, category: 'other', rating: 1, pregnancySafe: true, functions: ['prebiotic', 'microbiome'] },

  // ── ADAPTOGENS ──
  { pattern: /ashwagandha|withania somnifera/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['adaptogen', 'anti_stress', 'anti_aging'] },
  { pattern: /rhodiola|rhodiola rosea/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['adaptogen', 'anti_stress', 'antioxidant'] },
  { pattern: /schisandra|schisandra chinensis/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['adaptogen', 'antioxidant'] },
  { pattern: /holy basil|tulsi|ocimum sanctum/, category: 'botanical', rating: 1, pregnancySafe: true, functions: ['adaptogen', 'anti_inflammatory', 'antimicrobial'] },
  { pattern: /gotu kola|centella asiatica|madecassoside|asiaticoside/, category: 'soothing', rating: 1, pregnancySafe: true, functions: ['adaptogen', 'barrier_repair', 'anti_inflammatory'] },

  // ── MISC SAFETY FLAGS ──
  { pattern: /formaldehyde|formalin|methylene glycol|quaternium-15|dmdm hydantoin|imidazolidinyl urea|diazolidinyl urea|sodium hydroxymethylglycinate|2-bromo-2-nitropropane-1,3-diol|bronopol/, category: 'preservative', rating: 3, pregnancySafe: false, functions: ['preservative', 'formaldehyde_releaser'] },
  { pattern: /mercury|thimerosal|merthiolate|phenylmercuric/, category: 'preservative', rating: 3, pregnancySafe: false, functions: ['preservative', 'toxic_metal'] },
  { pattern: /lead acetate|lead\s+|lead oxide|lead chromate/, category: 'other', rating: 3, pregnancySafe: false, functions: ['colorant', 'toxic_metal'] },
  { pattern: /coal tar|tar\s+|coal tar extract/, category: 'other', rating: 3, pregnancySafe: false, functions: ['colorant', 'carcinogen'] },
  { pattern: /talc.*asbestos|talc.*contaminated/, category: 'other', rating: 3, pregnancySafe: false, functions: ['absorbent', 'contaminated'] },
  { pattern: /microbead|microplastic|polyethylene microbead/, category: 'other', rating: 2, pregnancySafe: true, functions: ['physical_exfoliant', 'environmental_concern'] },
  { pattern: /triclosan|triclocarban/, category: 'preservative', rating: 3, pregnancySafe: false, functions: ['antimicrobial', 'endocrine_disruptor'] },
  { pattern: /phthalate|dibutyl phthalate|diethyl phthalate| DEP|DBP/, category: 'other', rating: 3, pregnancySafe: false, functions: ['plasticizer', 'endocrine_disruptor'] },
  { pattern: /butylated hydroxyanisole|bha|butylated hydroxytoluene|bht/, category: 'antioxidant', rating: 2, pregnancySafe: true, functions: ['antioxidant', 'preservative'] },
];

/* ──────────────────────────────
   3. COMEDOGENIC RULES
   ────────────────────────────── */

const COMEDOGENIC_KNOWN: Record<string, number> = {
  'isopropyl myristate': 5,
  'isopropyl palmitate': 4,
  'oleic acid': 2,
  'coconut oil': 4,
  'cocoa butter': 4,
  'wheat germ oil': 5,
  'linseed oil': 4,
  'soybean oil': 3,
  'corn oil': 3,
  'safflower oil': 3,
  'sesame oil': 3,
  'apricot kernel oil': 2,
  'peanut oil': 2,
  'lanolin': 4,
  'lanolin alcohol': 5,
  'oleyl alcohol': 2,
  'isostearyl isostearate': 4,
  'myristyl myristate': 5,
  'butyl stearate': 3,
  'isopropyl isostearate': 4,
  'stearyl heptanoate': 4,
  'isostearyl neopentanoate': 4,
};

const NON_COMEDOGENIC_PATTERNS = [
  /dimethicone/, /cyclomethicone/, /glycerin/, /hyaluron/, /niacinamide/,
  /water/, /aqua/, /ceramide/, /squalane/, /jojoba/, /mineral oil/,
  /petrolatum/, /zinc oxide/, /titanium dioxide/,
];

/* ──────────────────────────────
   4. CONFLICT / SYNERGY RULES
   (applied after all ingredients enriched)
   ────────────────────────────── */

interface ConflictRule {
  trigger: RegExp;
  conflicts: string[];
}

interface SynergyRule {
  trigger: RegExp;
  synergies: string[];
}

const CONFLICT_RULES: ConflictRule[] = [
  { trigger: /retinol|retinoid|tretinoin/, conflicts: ['benzoyl peroxide', 'aha', 'bha', 'salicylic acid', 'glycolic acid', 'lactic acid', 'vitamin c', 'ascorbic acid'] },
  { trigger: /ascorbic acid|vitamin c/, conflicts: ['copper peptide', 'benzoyl peroxide', 'retinol'] },
  { trigger: /aha|glycolic|lactic|mandelic/, conflicts: ['retinol', 'benzoyl peroxide', 'vitamin c'] },
  { trigger: /salicylic|bha/, conflicts: ['retinol', 'benzoyl peroxide', 'vitamin c'] },
  { trigger: /benzoyl peroxide/, conflicts: ['retinol', 'vitamin c', 'aha', 'bha'] },
  { trigger: /copper peptide/, conflicts: ['vitamin c', 'ascorbic acid'] },
  { trigger: /niacinamide/, conflicts: ['vitamin c'] }, // old rule; kept as mild conflict
];

const SYNERGY_RULES: SynergyRule[] = [
  { trigger: /niacinamide/, synergies: ['zinc pca', 'hyaluronic acid', 'glycerin'] },
  { trigger: /ascorbic acid|vitamin c/, synergies: ['vitamin e', 'tocopherol', 'ferulic acid'] },
  { trigger: /aha|glycolic|lactic/, synergies: ['bha', 'salicylic acid', 'hyaluronic acid'] },
  { trigger: /retinol|retinoid/, synergies: ['niacinamide', 'hyaluronic acid', 'peptide'] },
  { trigger: /ceramide/, synergies: ['cholesterol', 'fatty acid', 'niacinamide'] },
  { trigger: /hyaluronic acid/, synergies: ['niacinamide', 'glycerin', 'ceramide'] },
  { trigger: /panthenol/, synergies: ['allantoin', 'centella', 'niacinamide'] },
  { trigger: /zinc oxide|titanium dioxide/, synergies: ['iron oxides'] },
];

/* ──────────────────────────────
   5. ENRICHMENT ENGINE
   ────────────────────────────── */

function applyKnownDatabase(ing: RawIngredient): RawIngredient {
  const key = normalizeName(ing.name);
  const known = KNOWN_DATABASE[key];
  if (!known) return ing;

  return {
    ...ing,
    rating: known.rating ?? ing.rating,
    category: known.category ?? ing.category,
    pregnancySafe: known.pregnancySafe ?? ing.pregnancySafe,
    comedogenic: known.comedogenic ?? ing.comedogenic,
    functions: known.functions ?? ing.functions,
    conflicts: known.conflicts ?? ing.conflicts,
    synergies: known.synergies ?? ing.synergies,
    description: known.description || ing.description,
    notes: known.notes || ing.notes,
    skinTypeFit: known.skinTypeFit ?? ing.skinTypeFit,
    uvFilterGeneration: known.uvFilterGeneration ?? ing.uvFilterGeneration,
    minEffectivePct: known.minEffectivePct ?? ing.minEffectivePct,
    maxSafePct: known.maxSafePct ?? ing.maxSafePct,
    typicalConcentration: known.typicalConcentration || ing.typicalConcentration,
    fungalAcneSafe: known.fungalAcneSafe ?? ing.fungalAcneSafe,
    endocrineDisruptor: known.endocrineDisruptor ?? ing.endocrineDisruptor,
    carcinogenFlag: known.carcinogenFlag ?? ing.carcinogenFlag,
    allergenFlag: known.allergenFlag ?? ing.allergenFlag,
    tier: known.tier ?? ing.tier,
    verified: known.verified ?? ing.verified,
  };
}

function applyKeywordRules(ing: RawIngredient): RawIngredient {
  const name = ing.name;
  let category = ing.category;
  let rating = ing.rating;
  let pregnancySafe = ing.pregnancySafe;
  const functions = new Set<string>(ing.functions || []);

  for (const rule of KEYWORD_RULES) {
    if (rule.pattern.test(name)) {
      if (rule.category && (!category || category === 'other')) {
        category = rule.category;
      }
      if (rule.rating !== undefined && (rating === null || rating === undefined)) {
        rating = rule.rating;
      }
      if (rule.pregnancySafe !== undefined && (pregnancySafe === null || pregnancySafe === undefined)) {
        pregnancySafe = rule.pregnancySafe;
      }
      if (rule.functions) {
        for (const f of rule.functions) functions.add(f);
      }
    }
  }

  return {
    ...ing,
    category: category || 'other',
    rating: rating ?? null,
    pregnancySafe: pregnancySafe ?? null,
    functions: Array.from(functions),
  };
}

function applyComedogenicRules(ing: RawIngredient): RawIngredient {
  if (ing.comedogenic !== null) return ing;

  const name = ing.name;

  // Check known comedogenic ingredients
  for (const [known, rating] of Object.entries(COMEDOGENIC_KNOWN)) {
    if (name.includes(known)) {
      return { ...ing, comedogenic: rating };
    }
  }

  // Check non-comedogenic patterns
  for (const pattern of NON_COMEDOGENIC_PATTERNS) {
    if (pattern.test(name)) {
      return { ...ing, comedogenic: 0 };
    }
  }

  // Heuristic: oils are potentially comedogenic
  if (/oil$/.test(name) && !/mineral oil|jojoba|squalane/.test(name)) {
    return { ...ing, comedogenic: 2 };
  }

  // Fatty alcohols are generally non-comedogenic
  if (/cetyl alcohol|stearyl alcohol|cetearyl alcohol/.test(name)) {
    return { ...ing, comedogenic: 2 };
  }

  return { ...ing, comedogenic: null };
}

function applyConflictSynergyRules(allIngredients: RawIngredient[]): RawIngredient[] {
  // Build normalized name map
  const nameMap = new Map<string, number>();
  for (let i = 0; i < allIngredients.length; i++) {
    nameMap.set(allIngredients[i].name, i);
  }

  const enriched = allIngredients.map((ing) => ({ ...ing }));

  for (let i = 0; i < enriched.length; i++) {
    const ing = enriched[i];
    const conflicts = new Set<string>(ing.conflicts || []);
    const synergies = new Set<string>(ing.synergies || []);

    // Apply conflict rules
    for (const rule of CONFLICT_RULES) {
      if (rule.trigger.test(ing.name)) {
        for (const conflictName of rule.conflicts) {
          // Find matching ingredients
          for (const [idxName, idx] of nameMap) {
            if (idxName.includes(conflictName) || conflictName.includes(idxName)) {
              if (idx !== i) {
                conflicts.add(enriched[idx].displayName);
              }
            }
          }
        }
      }
    }

    // Apply synergy rules
    for (const rule of SYNERGY_RULES) {
      if (rule.trigger.test(ing.name)) {
        for (const synergyName of rule.synergies) {
          for (const [idxName, idx] of nameMap) {
            if (idxName.includes(synergyName) || synergyName.includes(idxName)) {
              if (idx !== i) {
                synergies.add(enriched[idx].displayName);
              }
            }
          }
        }
      }
    }

    enriched[i] = {
      ...ing,
      conflicts: Array.from(conflicts).slice(0, 10),
      synergies: Array.from(synergies).slice(0, 10),
    };
  }

  return enriched;
}

/* ──────────────────────────────
   6. PUBCHEM CLASSIFICATION ENRICHMENT (optional)
   ────────────────────────────── */

async function fetchPubChemClassification(name: string, limiter: RateLimiter): Promise<string[] | null> {
  try {
    const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(name)}/classification/JSON`;
    const res = await limiter.fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const classes = data?.Hierarchies?.Hierarchy?.[0]?.Node?.map((n: any) => n?.Information?.[0]?.Value?.StringWithMarkup?.[0]?.String) || [];
    return classes.filter((c: string) => c && c.length < 100);
  } catch {
    return null;
  }
}

async function enrichWithPubChemClassification(ingredients: RawIngredient[]): Promise<RawIngredient[]> {
  const limiter = new RateLimiter(300, 400);
  const enriched: RawIngredient[] = [];

  for (let i = 0; i < ingredients.length; i++) {
    const ing = ingredients[i];

    // Only fetch for ingredients missing category or with 'other'
    if (ing.category && ing.category !== 'other') {
      enriched.push(ing);
      continue;
    }

    if (i % 500 === 0) {
      console.log(`[PubChem Class] ${i + 1}/${ingredients.length}...`);
    }

    const classes = await fetchPubChemClassification(ing.displayName, limiter);
    if (!classes) {
      enriched.push(ing);
      continue;
    }

    // Map chemical classes to cosmetic categories
    const classStr = classes.join(' ').toLowerCase();
    let category = ing.category;

    if (classStr.includes('surfactant') || classStr.includes('detergent')) {
      category = 'surfactant';
    } else if (classStr.includes('preservative') || classStr.includes('antimicrobial')) {
      category = 'preservative';
    } else if (classStr.includes('antioxidant')) {
      category = 'antioxidant';
    } else if (classStr.includes('vitamin')) {
      category = 'vitamin';
    } else if (classStr.includes('lipid') || classStr.includes('fatty acid') || classStr.includes('triglyceride')) {
      category = 'emollient';
    } else if (classStr.includes('alcohol') && classStr.includes('fatty')) {
      category = 'emollient';
    }

    enriched.push({
      ...ing,
      category: category || 'other',
      notes: ing.notes + (classes.length ? ` PubChem: ${classes.slice(0, 3).join(', ')}.` : ''),
    });
  }

  return enriched;
}

/* ──────────────────────────────
   7. MAIN ENRICHMENT PIPELINE
   ────────────────────────────── */

export async function enrichIngredients(ingredients: RawIngredient[], options: {
  pubchemClass?: boolean;
} = {}): Promise<RawIngredient[]> {
  console.log(`\n=== ENRICHMENT ===`);
  console.log(`Input: ${ingredients.length} ingredients`);

  // Step 1: Apply known database
  console.log('Step 1/5: Applying known ingredient database...');
  let enriched = ingredients.map(applyKnownDatabase);

  // Step 2: Apply keyword rules
  console.log('Step 2/5: Applying keyword classification rules...');
  enriched = enriched.map(applyKeywordRules);

  // Step 3: Apply comedogenic rules
  console.log('Step 3/5: Applying comedogenicity rules...');
  enriched = enriched.map(applyComedogenicRules);

  // Step 4: Optional PubChem classification
  if (options.pubchemClass) {
    console.log('Step 4/5: Fetching PubChem classifications (slow)...');
    enriched = await enrichWithPubChemClassification(enriched);
  } else {
    console.log('Step 4/5: Skipping PubChem classification (use --pubchem-class to enable)');
  }

  // Step 5: Apply conflict/synergy rules (pairwise)
  console.log('Step 5/5: Computing conflicts and synergies...');
  enriched = applyConflictSynergyRules(enriched);

  // Stats
  const withRating = enriched.filter((i) => i.rating !== null).length;
  const withCategory = enriched.filter((i) => i.category && i.category !== 'other').length;
  const withPregnancy = enriched.filter((i) => i.pregnancySafe !== null).length;
  const withComedogenic = enriched.filter((i) => i.comedogenic !== null).length;
  const withConflicts = enriched.filter((i) => i.conflicts && i.conflicts.length > 0).length;
  const withSynergies = enriched.filter((i) => i.synergies && i.synergies.length > 0).length;

  console.log(`\nEnrichment stats:`);
  console.log(`  With rating: ${withRating}/${enriched.length} (${((withRating / enriched.length) * 100).toFixed(1)}%)`);
  console.log(`  With category: ${withCategory}/${enriched.length} (${((withCategory / enriched.length) * 100).toFixed(1)}%)`);
  console.log(`  With pregnancy info: ${withPregnancy}/${enriched.length} (${((withPregnancy / enriched.length) * 100).toFixed(1)}%)`);
  console.log(`  With comedogenicity: ${withComedogenic}/${enriched.length} (${((withComedogenic / enriched.length) * 100).toFixed(1)}%)`);
  console.log(`  With conflicts: ${withConflicts}`);
  console.log(`  With synergies: ${withSynergies}`);

  return enriched;
}

/* ──────────────────────────────
   8. CLI ENTRY POINT
   ────────────────────────────── */

async function main() {
  const inputFile = process.argv[2] || 'data/ingredients-scraped.json';
  const outputFile = process.argv[3] || 'data/ingredients-enriched.json';
  const usePubChem = process.argv.includes('--pubchem-class');

  if (!fs.existsSync(inputFile)) {
    console.error(`File not found: ${inputFile}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(inputFile, 'utf-8');
  const ingredients: RawIngredient[] = JSON.parse(raw);

  const enriched = await enrichIngredients(ingredients, { pubchemClass: usePubChem });

  fs.writeFileSync(outputFile, JSON.stringify(enriched, null, 2), 'utf-8');
  console.log(`\nWritten ${enriched.length} enriched ingredients to ${outputFile}`);
}

// CLI entry point: run if executed directly
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
