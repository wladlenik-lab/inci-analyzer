/**
 * enrich-brand-catalog-and-photos.ts — Phase P3 catalog expansion, deduplication,
 * and unified white-background studio photo standardization (+ multi-angle `imgs[]`).
 *
 * Actions:
 *   1. Adds verified real-INCI flagship lineups for SKIN1004, Dr.Althea, Round Lab,
 *      Anua, Torriden, Celimax, Beauty of Joseon, and COSRX using the exact
 *      productsCompile pipeline (authentic CosIng resolution, traits, quality, hero actives).
 *   2. Matches every product of these 8 brands to official studio multi-angle packshots
 *      (`cdn.shopify.com`, `?width=600`, up to 4 angles in `imgs[]`) from the cached
 *      official Shopify store snapshot.
 *   3. Removes known OBF typo/barcode/mislabeled duplicates (e.g. `Hyrdrating`,
 *      `3606000537750`, `Herbal essences` under CeraVe, `nettoyant moussant visage`).
 *   4. Applies the Pillow white-background quality gate (`obf_bg_audit.json`) across
 *      all OBF images: clean white-bg packshots upgrade `.200.jpg` -> `.400.jpg`,
 *      hand-held/bathroom-sink/back-label photos are cleared (`img: ""`) so no
 *      non-studio photo pollutes the catalog.
 *
 * Run:
 *   npx tsx scripts/enrich-brand-catalog-and-photos.ts           # dry-run
 *   npx tsx scripts/enrich-brand-catalog-and-photos.ts --write   # apply to JSON
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildInciNameIndex,
  computePopularity,
  computeQuality,
  enrichProduct,
  extractTraits,
  parseSpf,
  resolveInci,
  retailersForBrand,
  tierForBrand,
  type BudgetTier,
  type CompactProduct,
  type MatchCategoryId,
  type TraitContext,
} from '../src/services/match/productsCompile';
import { findUvFilter } from '../src/data/uvRegistry';

interface ShopifyDumpProduct {
  title: string;
  handle: string;
  type: string;
  tags: string[];
  body: string;
  imgs: string[];
}

interface CuratedExpansionItem {
  id: string;
  brand: string;
  name: string;
  categories: MatchCategoryId[];
  inci: string[];
  spf?: number;
  /** Keywords to match the exact product in the official Shopify store dump */
  shopifyMatch: string[];
}

const SCRATCH_DIR =
  'C:/Users/yeahg/.gemini/antigravity/brain/03c7f400-617d-428c-87fd-e99d4de25d88/scratch';
const SHOPIFY_PATH = join(SCRATCH_DIR, 'shopify_brands.json');
const OBF_AUDIT_PATH = join(SCRATCH_DIR, 'obf_bg_audit.json');

// OBF garbage/typo/duplicate IDs confirmed during audit
const REMOVE_OBF_IDS = new Set<string>([
  'obf:3606000559950', // CeraVe "Hyrdrating Cream To Foam Cleanser" typo dup
  'obf:3606000537750', // CeraVe bare barcode "3606000537750"
  'obf:8001841768946', // "Herbal essences" misfiled under CeraVe
  'obf:3606000552593', // CeraVe "nettoyant moussant visage" back-of-bottle dup
  'obf:3337875598996', // CeraVe lowercase duplicate "moisturising cream"
  'obf:3337875597470', // CeraVe duplicate "Cerave Moisturising Cream"
  'obf:8809576261592', // lowercase Skin1004 "centella sun cream" (replaced by clean SKIN1004 SPF)
]);

const BRAND_NORMALIZE: Record<string, string> = {
  skin1004: 'SKIN1004',
  'absorblab co. ltd.': 'Celimax',
  'dr. althea': 'Dr.Althea',
  'dr althea': 'Dr.Althea',
};

const CURATED_EXPANSION: CuratedExpansionItem[] = [
  // ── SKIN1004 (Madagascar Centella, Hyalu-Cica, Tone Brightening, Poremizing, Tea-Trica) ──
  {
    id: 'skin1004-centella-ampoule-foam',
    brand: 'SKIN1004',
    name: 'Madagascar Centella Ampoule Foam',
    categories: ['cleanser'],
    inci: [
      'Centella Asiatica Extract', 'Sodium Cocoyl Isethionate', 'Glycerin', 'Water',
      'Sodium Methyl Cocoyl Taurate', 'Coco-Betaine', 'Potassium Cocoyl Glycinate',
      '1,2-Hexanediol', 'Sodium Chloride', 'Potassium Cocoate', 'Potassium Benzoate',
      'Polyquaternium-67', 'Citric Acid', 'Dextrin', 'Sodium Bicarbonate',
      'Theobroma Cacao (Cocoa) Extract', 'Disodium EDTA', 'Sodium Acetate',
      'Butylene Glycol', 'Coptis Chinensis Root Extract', 'Sodium Hyaluronate',
      'Eclipta Prostrata Extract', 'Coccinia Indica Fruit Extract',
    ],
    shopifyMatch: ['ampoule foam', 'centella ampoule foam'],
  },
  {
    id: 'skin1004-centella-light-cleansing-oil',
    brand: 'SKIN1004',
    name: 'Madagascar Centella Light Cleansing Oil',
    categories: ['cleanser'],
    inci: [
      'Ethylhexyl Stearate', 'Cetyl Ethylhexanoate', 'Sorbeth-30 Tetraoleate',
      'Centella Asiatica Extract', 'Helianthus Annuus (Sunflower) Seed Oil',
      'Citrus Aurantium Bergamia (Bergamot) Fruit Oil', 'Olea Europaea (Olive) Fruit Oil',
      'Simmondsia Chinensis (Jojoba) Seed Oil', 'Ethylhexylglycerin',
      'Pelargonium Graveolens Flower Oil', 'Rosa Damascena Flower Oil', 'Limonene', 'Linalool',
    ],
    shopifyMatch: ['light cleansing oil', 'cleansing oil'],
  },
  {
    id: 'skin1004-centella-toning-toner',
    brand: 'SKIN1004',
    name: 'Madagascar Centella Toning Toner',
    categories: ['toner'],
    inci: [
      'Centella Asiatica Extract', 'Water', 'Dipropylene Glycol', '1,2-Hexanediol',
      'Niacinamide', 'Gluconolactone', 'Tromethamine', 'Carbomer', 'Sodium Citrate',
      'Adenosine', 'Disodium EDTA', 'Dipotassium Glycyrrhizate', 'Betaine',
      'Hyaluronic Acid', 'Ethylhexylglycerin',
    ],
    shopifyMatch: ['toning toner', 'centella toning toner'],
  },
  {
    id: 'skin1004-centella-soothing-cream',
    brand: 'SKIN1004',
    name: 'Madagascar Centella Soothing Cream',
    categories: ['cream'],
    inci: [
      'Centella Asiatica Extract', 'Glycerin', 'Propanediol', 'Dipropylene Glycol',
      'Cyclomethicone', 'Water', '1,2-Hexanediol', 'Trehalose', 'Caprylyl Methicone',
      'C12-14 Pareth-12', 'Carbomer', 'Tromethamine', 'Ammonium Acryloyldimethyltaurate/VP Copolymer',
      'C30-45 Alkyl Cetearyl Dimethicone Crosspolymer', 'Xanthan Gum', 'Mentha Piperita (Peppermint) Leaf Extract',
      'Zingiber Officinale (Ginger) Root Extract', 'Butylene Glycol', 'Ethylhexylglycerin',
      'Dipotassium Glycyrrhizate', 'Tranexamic Acid', 'Coptis Chinensis Root Extract',
      'Theobroma Cacao (Cocoa) Extract', 'Dextrin', 'Leuconostoc/Radish Root Ferment Filtrate',
      'Biosaccharide Gum-1', 'Disodium EDTA', 'Sodium Hyaluronate', 'Beta-Glucan',
      'Ceramide EOP', 'Ceramide NS', 'Ceramide NP', 'Ceramide AP', 'Phytosphingosine',
      'Hydrogenated Lecithin', 'Cetearyl Alcohol', 'Stearic Acid', 'Cholesterol',
    ],
    shopifyMatch: ['centella soothing cream', 'soothing cream'],
  },
  {
    id: 'skin1004-centella-cream',
    brand: 'SKIN1004',
    name: 'Madagascar Centella Cream',
    categories: ['cream'],
    inci: [
      'Water', 'Centella Asiatica Extract', 'Cetyl Ethylhexanoate', 'Glycerin',
      'Pentylene Glycol', 'Hydrogenated Lecithin', 'Niacinamide', 'Macadamia Ternifolia Seed Oil',
      'Butyrospermum Parkii (Shea) Butter', 'Limnanthes Alba (Meadowfoam) Seed Oil',
      'Squalane', 'Carbomer', 'Caprylyl Glycol', '1,2-Hexanediol', 'Tromethamine',
      'Panthenol', 'Sodium Carbomer', 'Erythritol', 'Trehalose', 'Betaine',
      'Butylene Glycol', 'Caprylhydroxamic Acid', 'Caprylic/Capric Triglyceride',
      'Adenosine', 'Xanthan Gum', 'Olea Europaea (Olive) Fruit Oil', 'Lavandula Angustifolia (Lavender) Oil',
      'Hydroxyethylcellulose', 'Citrus Aurantium Dulcis (Orange) Oil', 'Madecassoside',
      'Biosaccharide Gum-1', 'Asiaticoside', 'Madecassic Acid', 'Asiatic Acid',
      'Glycine Soja (Soybean) Sprout Extract', 'Glycyrrhiza Glabra (Licorice) Root Extract',
      'Ceramide NP', 'Chamomilla Recutita (Matricaria) Flower Extract', 'Linoleic Acid',
      'Ethylhexylglycerin', 'Sodium Hyaluronate', 'Linolenic Acid',
    ],
    shopifyMatch: ['centella cream'],
  },
  {
    id: 'skin1004-tone-brightening-ampoule',
    brand: 'SKIN1004',
    name: 'Madagascar Centella Tone Brightening Capsule Ampoule',
    categories: ['serum'],
    inci: [
      'Centella Asiatica Extract', 'Butylene Glycol', 'Glycerin', 'Niacinamide',
      'Tranexamic Acid', '1,2-Hexanediol', 'Water', 'Betaine', 'Madecassoside',
      'Hydrogenated Lecithin', 'Xylitylglucoside', 'Anhydroxylitol', 'Xylitol',
      'Panthenol', 'Zea Mays (Corn) Starch', 'Arginine', 'Mannitol',
      '3-O-Ethyl Ascorbic Acid', 'Microcrystalline Cellulose', 'Lactobacillus Ferment',
      'Hydroxyethylcellulose', 'Pentylene Glycol', 'Glucose', 'Ethylhexylglycerin',
      'Acrylates/C10-30 Alkyl Acrylate Crosspolymer', 'Xanthan Gum',
    ],
    shopifyMatch: ['tone brightening capsule ampoule', 'tone brightening ampoule'],
  },
  {
    id: 'skin1004-tone-brightening-toner',
    brand: 'SKIN1004',
    name: 'Madagascar Centella Tone Brightening Boosting Toner',
    categories: ['toner'],
    inci: [
      'Centella Asiatica Extract', '1,2-Hexanediol', 'Niacinamide', 'Pentylene Glycol',
      'Butylene Glycol', 'Glycerin', 'Propanediol', 'Betaine', 'Allantoin',
      'Panthenol', 'Madecassoside', 'Xylitylglucoside', 'Anhydroxylitol', 'Xylitol',
      '3-O-Ethyl Ascorbic Acid', 'Prunus Mume Fruit Extract', 'Pyrus Malus (Apple) Fruit Extract',
      'Carica Papaya (Papaya) Fruit Extract', 'Vitis Vinifera (Grape) Fruit Extract',
      'Water', 'Glucose', 'Disodium EDTA', 'Xanthan Gum', 'Ethylhexylglycerin',
    ],
    shopifyMatch: ['tone brightening boosting toner', 'tone brightening toner'],
  },
  {
    id: 'skin1004-poremizing-fresh-ampoule',
    brand: 'SKIN1004',
    name: 'Madagascar Centella Poremizing Fresh Ampoule',
    categories: ['serum'],
    inci: [
      'Centella Asiatica Extract', 'Water', 'Butylene Glycol', 'Propanediol',
      '1,2-Hexanediol', 'Aloe Barbadensis Leaf Extract', 'Glycereth-26',
      'Hydroxyacetophenone', 'Glycerin', 'Carbomer', 'Tromethamine', 'Panthenol',
      'Ethylhexylglycerin', 'Disodium EDTA', 'Dipotassium Glycyrrhizate',
      'Ammonium Polyacryloyldimethyl Taurate', 'Biosaccharide Gum-1', 'Hyaluronic Acid',
      'Hydrolyzed Hyaluronic Acid', 'Sodium Hyaluronate', 'Hydroxyethylcellulose',
      'Chamomilla Recutita (Matricaria) Flower Extract', 'Mineral Salts',
      'Tripeptide-3', 'Acetyl Hexapeptide-8', 'Acetyl Octapeptide-3', 'Copper Tripeptide-1',
      'Palmitoyl Pentapeptide-4', 'Palmitoyl Tetrapeptide-7', 'Palmitoyl Tripeptide-1',
      'Tripeptide-1', 'Tripeptide-2',
    ],
    shopifyMatch: ['poremizing fresh ampoule'],
  },
  {
    id: 'skin1004-poremizing-clay-stick',
    brand: 'SKIN1004',
    name: 'Madagascar Centella Poremizing Quick Clay Stick Mask',
    categories: ['mask'],
    inci: [
      'Water', 'Kaolin', 'Dipropylene Glycol', 'Glycerin', 'Titanium Dioxide',
      'Butylene Glycol', 'Sodium Stearate', 'Centella Asiatica Extract',
      '1,2-Hexanediol', 'Phaseolus Angularis Seed Powder', 'Aloe Barbadensis Leaf Extract',
      'Cetearyl Olivate', 'Propanediol', 'Sorbitan Olivate', 'Dimethicone',
      'Iron Oxides (CI 77491)', 'Ethylhexylglycerin', 'Sodium Phytate', 'Bentonite',
      'Illite', 'Mineral Salts', 'Montmorillonite', 'Calamine',
    ],
    shopifyMatch: ['poremizing quick clay stick', 'clay stick mask'],
  },
  {
    id: 'skin1004-tea-trica-ampoule',
    brand: 'SKIN1004',
    name: 'Madagascar Centella Tea-Trica Relief Ampoule',
    categories: ['serum'],
    inci: [
      'Centella Asiatica Extract', 'Chamaecyparis Obtusa Water', 'Melaleuca Alternifolia (Tea Tree) Leaf Water',
      'Butylene Glycol', 'Water', 'Propanediol', 'Phenyl Trimethicone', '1,2-Hexanediol',
      'Pinus Palustris Leaf Extract', 'Oenothera Biennis (Evening Primrose) Flower Extract',
      'Ulmus Davidiana Root Extract', 'Pueraria Lobata Root Extract', 'Carbomer',
      'Tromethamine', 'Xanthan Gum', 'Ethylhexylglycerin', 'Disodium EDTA',
      'Pentylene Glycol', 'Caprylyl Glycol',
    ],
    shopifyMatch: ['tea-trica relief ampoule'],
  },
  {
    id: 'skin1004-hyalu-cica-first-ampoule',
    brand: 'SKIN1004',
    name: 'Madagascar Centella Hyalu-Cica First Ampoule',
    categories: ['serum'],
    inci: [
      'Centella Asiatica Extract', 'Butylene Glycol', 'Glycerin', '1,2-Hexanediol',
      'Niacinamide', 'Water', 'Betaine', 'Sodium Hyaluronate', 'Hydrolyzed Hyaluronic Acid',
      'Hyaluronic Acid', 'Hibiscus Esculentus Fruit Extract', 'Xylitol',
      'Polyglyceryl-10 Oleate', 'Polyglyceryl-10 Myristate', 'Polyglyceryl-6 Dioleate',
      'Pyrus Communis (Pear) Fruit Extract', 'Pentylene Glycol', 'Polyglyceryl-4 Laurate',
      'Ethylhexylglycerin', 'Rosa Damascena Flower Water', 'Adenosine',
      'Cucumis Melo (Melon) Fruit Extract', 'Iris Florentina Root Extract',
      'Hedera Helix (Ivy) Leaf/Stem Extract', 'Sodium Phytate', 'Methylpropanediol',
      'Xanthan Gum', 'Citric Acid', 'Artemisia Princeps Leaf Extract', 'Caprylic/Capric Triglyceride',
      'Polyglutamic Acid', 'Hydrogenated Lecithin', 'Ceramide NP',
    ],
    shopifyMatch: ['hyalu-cica first ampoule', 'hyalu-cica blue serum'],
  },
  {
    id: 'skin1004-hyalu-cica-sleeping-pack',
    brand: 'SKIN1004',
    name: 'Madagascar Centella Hyalu-Cica Sleeping Pack',
    categories: ['mask', 'cream'],
    inci: [
      'Centella Asiatica Leaf Water', 'Water', 'Butylene Glycol', 'Glycerin',
      '1,2-Hexanediol', 'Niacinamide', 'Polyglutamic Acid', 'Pantolactone',
      'Hibiscus Esculentus Fruit Extract', 'Carbomer', 'Panthenol', 'Sodium Hyaluronate',
      'Hydrolyzed Hyaluronic Acid', 'Hyaluronic Acid', 'Cetearyl Olivate',
      'Methylpropanediol', 'Arginine', 'Pullulan', 'Propanediol', 'Sorbitan Olivate',
      'Pyrus Communis (Pear) Fruit Extract', 'Adenosine', 'Rosa Damascena Flower Water',
      'Cucumis Melo (Melon) Fruit Extract', 'Iris Florentina Root Extract',
      'Ethylhexylglycerin', 'Hedera Helix (Ivy) Leaf/Stem Extract', 'Sodium Phytate',
      'Xanthan Gum', 'Maltodextrin', 'Artemisia Princeps Leaf Extract',
      'Hydrolyzed Gardenia Florida Extract', 'Melatonin', 'Illicium Verum (Anise) Fruit Extract',
      'Sodium Hyaluronate Crosspolymer', 'Ceramide NP',
    ],
    shopifyMatch: ['hyalu-cica sleeping pack'],
  },
  {
    id: 'skin1004-air-fit-suncream-plus',
    brand: 'SKIN1004',
    name: 'Madagascar Centella Air-Fit Suncream Plus SPF50+ PA++++',
    categories: ['spf'],
    spf: 50,
    inci: [
      'Centella Asiatica Extract', 'Cyclopentasiloxane', 'Zinc Oxide', 'Butyloctyl Salicylate',
      'Titanium Dioxide', 'Propanediol', 'Benzotriazolyl Dodecyl p-Cresol',
      'Coptis Chinensis Root Extract', 'PEG-10 Dimethicone', 'Niacinamide',
      'Disteardimonium Hectorite', 'Butylene Glycol', 'Magnesium Sulfate',
      '1,2-Hexanediol', 'Caprylic/Capric Glycerides', 'Dimethicone', 'VP/Hexadecene Copolymer',
      'Polymethylsilsesquioxane', 'Aluminum Hydroxide', 'Stearic Acid', 'Sorbitan Sesquioleate',
      'Triethoxycaprylylsilane', 'Dimethicone Crosspolymer', 'Dimethicone/Vinyl Dimethicone Crosspolymer',
      'Dextrin', 'Theobroma Cacao (Cocoa) Extract', 'Pelargonium Graveolens Flower Oil',
      'Water', 'Citrus Aurantium Bergamia (Bergamot) Fruit Oil', 'Betaine',
      'Scutellaria Baicalensis Root Extract', 'Polygonum Cuspidatum Root Extract',
      'Glycyrrhiza Glabra (Licorice) Root Extract', 'Camellia Sinensis Leaf Extract',
      'Sodium Hyaluronate', 'Rosmarinus Officinalis (Rosemary) Leaf Extract',
      'Chamomilla Recutita (Matricaria) Flower Extract', 'Rosa Damascena Flower Oil',
      'Pentylene Glycol', 'Madecassoside', 'Citronellol', 'Geraniol', 'Linalool',
    ],
    shopifyMatch: ['air-fit suncream plus', 'air-fit suncream'],
  },

  // ── Dr.Althea (Full official lineup from shopdralthea.com) ──
  {
    id: 'dralthea-345-relief-cream',
    brand: 'Dr.Althea',
    name: '345 Relief Cream',
    categories: ['cream'],
    inci: [
      'Water', 'Propanediol', 'Glycerin', 'Cyclohexasiloxane', '1,2-Hexanediol',
      'Niacinamide', 'Caprylic/Capric Triglyceride', 'Panthenol', 'Polyglycerin-3',
      'Polyglyceryl-10 Stearate', 'Hydrogenated Poly(C6-14 Olefin)', 'Hydrogenated Polydecene',
      'Coptis Japonica Root Extract', 'Houttuynia Cordata Extract', 'Oenothera Biennis (Evening Primrose) Flower Extract',
      'Lavandula Angustifolia (Lavender) Flower Extract', 'Centella Asiatica Leaf Extract',
      'Opuntia Ficus-Indica Stem Extract', 'Gardenia Florida Fruit Extract',
      'Hibiscus Sabdariffa Flower Extract', 'Corallina Officinalis Extract',
      'Sodium Hyaluronate', 'Dicaprylyl Carbonate', 'C14-22 Alcohols',
      'Ammonium Acryloyldimethyltaurate/VP Copolymer', 'Polymethylsilsesquioxane',
      'C12-20 Alkyl Glucoside', 'Butylene Glycol', 'Acrylates/C10-30 Alkyl Acrylate Crosspolymer',
      'Ethylhexylglycerin', 'Polyquaternium-51', 'Tromethamine', 'Beta-Glucan',
      'Resveratrol', 'Hydrolyzed Hyaluronic Acid', 'Tocopherol', 'Ceramide NP', 'Phenoxyethanol',
    ],
    shopifyMatch: ['345 relief cream'],
  },
  {
    id: 'dralthea-147-barrier-cream',
    brand: 'Dr.Althea',
    name: '147 Barrier Cream',
    categories: ['cream'],
    inci: [
      'Water', 'Glycerin', 'Dipropylene Glycol', 'Cetearyl Alcohol', 'Caprylic/Capric Triglyceride',
      'Methyl Trimethicone', 'Hydrogenated Polydecene', '1,2-Hexanediol', 'Phenyl Trimethicone',
      'Vegetable Oil', 'Dimethicone/Vinyl Dimethicone Crosspolymer', 'Glyceryl Stearate SE',
      'Coptis Japonica Root Extract', 'Artemisia Capillaris Extract', 'Persea Gratissima (Avocado) Fruit Extract',
      'Brassica Oleracea Acephala Leaf Extract', 'Hydrolyzed Hyaluronic Acid', 'Sodium Hyaluronate',
      'Ceramide NP', 'Ceramide NS', 'Ceramide AS', 'Ceramide EOP', 'Ceramide AP',
      'Squalane', 'Panthenol', 'Tocopherol', 'Cholesterol', 'Hydrogenated Lecithin',
      'Guaiazulene', 'Butylene Glycol', 'Ethylhexylglycerin',
    ],
    shopifyMatch: ['147 barrier cream'],
  },
  {
    id: 'dralthea-pure-grinding-cleansing-balm',
    brand: 'Dr.Althea',
    name: 'Pure Grinding Cleansing Balm',
    categories: ['cleanser'],
    inci: [
      'Cetyl Ethylhexanoate', 'Caprylic/Capric Triglyceride', 'PEG-20 Glyceryl Triisostearate',
      'Synthetic Wax', 'PEG-10 Isostearate', 'Camellia Sinensis Seed Oil',
      'Vitis Vinifera (Grape) Seed Oil', 'Madecassoside', 'Centella Asiatica Extract',
      'Asiaticoside', 'Water', 'Sorbitan Sesquioleate', 'Caprylyl Glycol', 'Ethylhexylglycerin',
    ],
    shopifyMatch: ['pure grinding cleansing balm'],
  },
  {
    id: 'dralthea-vitamin-c-boosting-serum',
    brand: 'Dr.Althea',
    name: 'Vitamin C Boosting Serum',
    categories: ['serum'],
    inci: [
      'Hippophae Rhamnoides Water', 'Centella Asiatica Leaf Water', 'Niacinamide',
      'Butylene Glycol', 'Dipropylene Glycol', '1,2-Hexanediol', '3-O-Ethyl Ascorbic Acid',
      'Water', 'Glycerin', 'Tranexamic Acid', 'Panthenol', 'Sodium Hyaluronate',
      'Hydrolyzed Hyaluronic Acid', 'Hyaluronic Acid', 'Allantoin', 'Tocopherol',
      'Adenosine', 'Bisabolol', 'Ascorbic Acid', 'Ethylhexylglycerin', 'Disodium EDTA',
    ],
    shopifyMatch: ['vitamin c boosting serum'],
  },
  {
    id: 'dralthea-pdrn-reju-5000-cream',
    brand: 'Dr.Althea',
    name: 'PDRN Reju 5000 Cream',
    categories: ['cream'],
    inci: [
      'Water', 'Glycerin', 'Butylene Glycol', 'Caprylic/Capric Triglyceride',
      'Niacinamide', 'Squalane', 'Sodium DNA', 'Panthenol', 'Centella Asiatica Extract',
      'Madecassoside', 'Sodium Hyaluronate', 'Ceramide NP', 'Allantoin', 'Adenosine',
      '1,2-Hexanediol', 'Ethylhexylglycerin', 'Tocopherol',
    ],
    shopifyMatch: ['pdrn reju 5000 cream'],
  },
  {
    id: 'dralthea-hypochlorous-rescue-mist',
    brand: 'Dr.Althea',
    name: 'Rapid Hypochlorous Acid Rescue Mist',
    categories: ['toner'],
    inci: ['Water', 'Sodium Chloride', 'Hypochlorous Acid'],
    shopifyMatch: ['hypochlorous acid rescue mist'],
  },

  // ── Anua (Flagship Heartleaf / Niacinamide TXA / Azelaic / Peach / Rice / SPF) ──
  {
    id: 'anua-heartleaf-cleansing-oil',
    brand: 'Anua',
    name: 'Heartleaf Pore Control Cleansing Oil',
    categories: ['cleanser'],
    inci: [
      'Ethylhexyl Palmitate', 'Sorbeth-30 Tetraoleate', 'Sorbitan Sesquioleate',
      'Caprylic/Capric Triglyceride', 'Butyl Avocadate', 'Fragrance',
      'Helianthus Annuus (Sunflower) Seed Oil', 'Macadamia Ternifolia Seed Oil',
      'Olea Europaea (Olive) Fruit Oil', 'Simmondsia Chinensis (Jojoba) Seed Oil',
      'Vitis Vinifera (Grape) Seed Oil', 'Caprylyl Glycol', 'Ethylhexylglycerin',
      'Curcuma Longa (Turmeric) Root Extract', 'Melia Azadirachta Flower Extract',
      'Tocopherol', 'Melia Azadirachta Leaf Extract', 'Houttuynia Cordata Extract',
      'Corallina Officinalis Extract', 'Melia Azadirachta Bark Extract',
      'Moringa Oleifera Seed Oil', 'Ocimum Sanctum Leaf Extract',
    ],
    shopifyMatch: ['heartleaf pore control cleansing oil'],
  },
  {
    id: 'anua-heartleaf-cleansing-foam',
    brand: 'Anua',
    name: 'Heartleaf Quercetinol Pore Deep Cleansing Foam',
    categories: ['cleanser'],
    inci: [
      'Houttuynia Cordata Flower/Leaf/Stem Water', 'Glycerin', 'Sodium Cocoyl Glycinate',
      'Water', 'Sodium Lauroyl Glutamate', 'Coco-Glucoside', 'Sodium Cocoamphoacetate',
      'Hectorite', 'Sodium Chloride', '1,2-Hexanediol', 'Salicylic Acid',
      'Butylene Glycol', 'Lecithin', 'Glyceryl Stearate SE', 'Potassium Benzoate',
      'Polyquaternium-67', 'Houttuynia Cordata Powder', 'Quercetin',
      'Oenothera Biennis (Evening Primrose) Flower Extract', 'Ulmus Davidiana Root Extract',
      'Pinus Palustris Leaf Extract', 'Pueraria Lobata Root Extract', 'Capryloyl Salicylic Acid',
      'Tocopherol', 'Sodium Hyaluronate', 'Hydroxypropyltrimonium Hyaluronate',
      'Sodium Acetylated Hyaluronate', 'Hydrolyzed Hyaluronic Acid', 'Potassium Hyaluronate',
      'Sodium Hyaluronate Crosspolymer', 'Hyaluronic Acid', 'Ethylhexylglycerin',
    ],
    shopifyMatch: ['heartleaf quercetinol pore deep cleansing foam'],
  },
  {
    id: 'anua-niacinamide-txa-serum',
    brand: 'Anua',
    name: 'Niacinamide 10% + TXA 4% Dark Spot Correcting Serum',
    categories: ['serum'],
    inci: [
      'Water', 'Glycerin', 'Niacinamide', 'Tranexamic Acid', 'Butylene Glycol',
      'Diethoxyethyl Succinate', '1,2-Hexanediol', 'Arbutin', 'Sodium Hyaluronate',
      'Alpha-Arbutin', 'Coccinia Indica Fruit Extract', 'Eclipta Prostrata Extract',
      'Macadamia Integrifolia Seed Oil', 'Olea Europaea (Olive) Fruit Oil',
      'Simmondsia Chinensis (Jojoba) Seed Oil', 'Vitis Vinifera (Grape) Seed Oil',
      'Theobroma Cacao (Cocoa) Extract', 'Hydrolyzed Hyaluronic Acid',
      'Chamaecyparis Obtusa Leaf Extract', 'Prunus Persica (Peach) Flower Extract',
      'Camellia Sinensis Seed Oil', 'Yeast Ferment Extract', 'Centella Asiatica Extract',
      'Artemisia Princeps Leaf Extract', 'Candida Bombicola/Glucose/Methyl Rapeseedate Ferment',
      'Hyaluronic Acid', 'Pentylene Glycol', 'Betaine Salicylate', 'Sucrose Palmitate',
      'Hydrogenated Lecithin', 'Gellan Gum', 'Sodium Phytate', 'Cellulose',
      'Caprylic/Capric Triglyceride', 'Panthenol', 'Cyanocobalamin', 'Polyglutamic Acid',
      '3-O-Ethyl Ascorbic Acid', 'Ceramide NP', 'Dextrin', 'Asiaticoside',
      'Madecassic Acid', 'Asiatic Acid', 'Dimethylsilanol Hyaluronate',
      'Hydrolyzed Sodium Hyaluronate', 'Potassium Hyaluronate',
      'Hydroxypropyltrimonium Hyaluronate', 'Sodium Hyaluronate Crosspolymer',
      'Sodium Hyaluronate Dimethylsilanol', 'Sodium Acetylated Hyaluronate', 'Xanthan Gum',
    ],
    shopifyMatch: ['niacinamide 10 txa 4', 'niacinamide 10% + txa 4%'],
  },
  {
    id: 'anua-azelaic-10-serum',
    brand: 'Anua',
    name: 'Azelaic Acid 10 Hyaluron Redness Soothing Serum',
    categories: ['serum'],
    inci: [
      'Water', 'Azelaic Acid', 'Propylene Glycol', 'Sodium Hydroxide', 'Dipropylene Glycol',
      '1,2-Hexanediol', 'Panthenol', 'Hydroxyethylcellulose', 'Betaine Salicylate',
      'Glycerin', 'Biosaccharide Gum-1', 'Ethylhexylglycerin', 'Allantoin',
      'Dipotassium Glycyrrhizate', 'Melia Azadirachta Leaf Extract', 'Camellia Sinensis Leaf Water',
      'Sodium Hyaluronate', 'Melia Azadirachta Flower Extract', 'Niacinamide',
      'Aloe Barbadensis Leaf Juice', 'Beta-Glucan', 'Centella Asiatica Extract',
      'Centella Asiatica Leaf Extract', 'Centella Asiatica Root Extract',
      'Madecassic Acid', 'Asiaticoside', 'Asiatic Acid', 'Squalane', 'Zinc PCA',
      'Butylene Glycol', 'Pentylene Glycol', 'Caprylyl Glycol', 'Erythritol',
      'Chondrus Crispus Extract', 'Polyglyceryl-10 Laurate', 'Hydrogenated Lecithin',
      'Ubiquinone', 'Hydrolyzed Hyaluronic Acid', 'Sodium Acetylated Hyaluronate',
      'Ceramide NP', 'Madecassoside',
    ],
    shopifyMatch: ['azelaic acid 10 hyaluron'],
  },
  {
    id: 'anua-peach-70-serum',
    brand: 'Anua',
    name: 'Peach 70% Niacinamide Serum',
    categories: ['serum'],
    inci: [
      'Prunus Persica (Peach) Fruit Extract', 'Glycerin', 'Niacinamide', 'Butylene Glycol',
      'Diethoxyethyl Succinate', 'Water', '1,2-Hexanediol', 'Lactobacillus Ferment',
      'Sodium Hyaluronate', 'Sphingomonas Ferment Extract', 'Alpha-Arbutin',
      'Melia Azadirachta Flower Extract', 'Ocimum Sanctum Leaf Extract',
      'Melia Azadirachta Leaf Extract', 'Carthamus Tinctorius (Safflower) Seed Oil',
      'Salvia Hispanica Seed Oil', 'Curcuma Longa (Turmeric) Root Extract',
      'Corallina Officinalis Extract', 'Hydrolyzed Hyaluronic Acid',
      'Chamaecyparis Obtusa Leaf Extract', 'Prunus Persica (Peach) Flower Extract',
      'Centella Asiatica Extract', 'Artemisia Princeps Leaf Extract', 'Pentylene Glycol',
      'Polyglyceryl-10 Laurate', 'Betaine Salicylate', 'Sodium Phytate', 'Cellulose',
      'Caprylic/Capric Triglyceride', 'Hydrogenated Lecithin', 'Panthenol',
      'Polyglutamic Acid', 'Linoleic Acid', 'Linolenic Acid', 'Polyglyceryl-10 Oleate',
      'Sucrose Palmitate', 'Cyanocobalamin', '3-O-Ethyl Ascorbic Acid', 'Ceramide NP',
      'Asiaticoside', 'Madecassic Acid', 'Asiatic Acid', 'Xanthan Gum', 'Fragrance',
    ],
    shopifyMatch: ['peach 70 niacin', 'peach 70% niacinamide'],
  },
  {
    id: 'anua-heartleaf-77-clear-pad',
    brand: 'Anua',
    name: 'Heartleaf 77% Clear Pad',
    categories: ['pads', 'toner'],
    inci: [
      'Houttuynia Cordata Extract', 'Water', 'Gluconolactone', 'Propanediol',
      'Tromethamine', 'Butylene Glycol', '1,2-Hexanediol', 'Betaine',
      'Ammonium Acryloyldimethyltaurate/VP Copolymer', 'Ulmus Davidiana Root Extract',
      'Pueraria Lobata Root Extract', 'Pinus Palustris Leaf Extract',
      'Oenothera Biennis (Evening Primrose) Flower Extract', 'Camellia Sinensis Leaf Extract',
      'Coix Lacryma-Jobi Ma-yuen Seed Extract', 'Portulaca Oleracea Extract',
      'Centella Asiatica Extract', 'Madecassoside', 'Asiatic Acid', 'Asiaticoside',
      'Madecassic Acid', 'Sodium Phytate',
    ],
    shopifyMatch: ['heartleaf 77 clear pad', 'heartleaf 77% clear pad'],
  },
  {
    id: 'anua-rice-70-glow-milky-toner',
    brand: 'Anua',
    name: 'Rice 70 Glow Milky Toner',
    categories: ['toner'],
    inci: [
      'Oryza Sativa (Rice) Bran Water', 'Butylene Glycol', 'Glycerin', 'Dipropylene Glycol',
      'Niacinamide', 'Propanediol', 'Water', '1,2-Hexanediol', 'Methyl Gluceth-20',
      'Panthenol', 'Betaine', 'Oryza Sativa (Rice) Extract', 'Hydroxyacetophenone',
      'Diphenyl Dimethicone', 'Triethylhexanoin', 'Hydrogenated Lecithin', 'Adenosine',
      'Ethylhexylglycerin', 'Carbomer', 'Allantoin', 'Xanthan Gum', 'Tromethamine',
      'Theobroma Cacao (Cocoa) Seed Extract', 'Sodium Hyaluronate', 'Hydrolyzed Hyaluronic Acid',
      'Hyaluronic Acid', 'Ceramide AP', 'Ceramide AS', 'Ceramide EOP', 'Ceramide NP',
      'Ceramide NS', 'Cholesterol', 'Phytosphingosine', 'Ascorbic Acid', 'Arbutin',
    ],
    shopifyMatch: ['rice 70 glow milky toner'],
  },

  // ── Torriden (DIVE-IN, SOLID-IN, BALANCEFUL, CELLMAZING) ──
  {
    id: 'torriden-dive-in-toner',
    brand: 'Torriden',
    name: 'DIVE-IN Low Molecular Hyaluronic Acid Toner',
    categories: ['toner'],
    inci: [
      'Water', 'Butylene Glycol', 'Dipropylene Glycol', '1,2-Hexanediol', 'Glycerin',
      'Betaine', 'Allantoin', 'Panthenol', 'Portulaca Oleracea Extract', 'Trehalose',
      'Sodium Hyaluronate', 'Hydrolyzed Hyaluronic Acid', 'Sodium Hyaluronate Crosspolymer',
      'Hydrolyzed Sodium Hyaluronate', 'Sodium Acetylated Hyaluronate',
      '2,3-Butanediol', 'Pentylene Glycol', 'Malachite Extract', 'Disodium EDTA',
      'Ethylhexylglycerin',
    ],
    shopifyMatch: ['dive in toner', 'dive-in toner'],
  },
  {
    id: 'torriden-dive-in-soothing-cream',
    brand: 'Torriden',
    name: 'DIVE-IN Low Molecular Hyaluronic Acid Soothing Cream',
    categories: ['cream'],
    inci: [
      'Water', 'Butylene Glycol', 'Glycerin', '1,2-Hexanediol', 'Hydrogenated Didecene',
      'Allantoin', 'Trehalose', 'Hamamelis Virginiana (Witch Hazel) Extract',
      'Panthenol', 'Hydrolyzed Hyaluronic Acid', 'Sodium Hyaluronate',
      'Sodium Hyaluronate Crosspolymer', 'Sodium Acetylated Hyaluronate',
      'Hydrolyzed Sodium Hyaluronate', 'Glyceryl Acrylate/Acrylic Acid Copolymer',
      'PVM/MA Copolymer', 'Hydroxyethyl Acrylate/Sodium Acryloyldimethyl Taurate Copolymer',
      '2,3-Butanediol', 'Cetearyl Alcohol', 'C14-22 Alcohols', 'C12-20 Alkyl Glucoside',
      'Pentylene Glycol', 'Sorbitan Isostearate', 'Caprylic/Capric Triglyceride',
      'Melia Azadirachta Leaf Extract', 'Melia Azadirachta Flower Extract',
      'Coccinia Indica Fruit Extract', 'Solanum Melongena (Eggplant) Fruit Extract',
      'Ocimum Sanctum Leaf Extract', 'Curcuma Longa (Turmeric) Root Extract',
      'Corallina Officinalis Extract', 'Salvia Sclarea (Clary) Extract',
      'Lavandula Angustifolia (Lavender) Flower Extract', 'Hyacinthus Orientalis (Hyacinth) Extract',
      'Chamomilla Recutita (Matricaria) Flower Extract', 'Centaurea Cyanus Flower Extract',
      'Borago Officinalis Extract', 'Disodium EDTA', 'Carbomer', 'Tromethamine',
      'Xanthan Gum', 'Glutathione', 'Malachite Extract', 'Ethylhexylglycerin',
    ],
    shopifyMatch: ['dive in soothing cream', 'dive-in soothing cream'],
  },
  {
    id: 'torriden-dive-in-cleansing-foam',
    brand: 'Torriden',
    name: 'DIVE-IN Low Molecular Hyaluronic Acid Cleansing Foam',
    categories: ['cleanser'],
    inci: [
      'Water', 'Glycerin', 'Sodium Cocoyl Glycinate', 'Sodium Lauroyl Glutamate',
      'Sodium Hyaluronate', 'Hyaluronic Acid', 'Hydrolyzed Hyaluronic Acid',
      'Sodium Acetylated Hyaluronate', 'Hydroxypropyltrimonium Hyaluronate',
      'Hydrolyzed Sodium Hyaluronate', 'Sodium Hyaluronate Crosspolymer',
      'Potassium Hyaluronate', 'Panthenol', 'Allantoin', 'Trehalose', 'Tocopherol',
      'Hamamelis Virginiana (Witch Hazel) Extract', 'Camellia Sinensis Leaf Extract',
      'Chamomilla Recutita (Matricaria) Flower Extract', 'Butylene Glycol',
      'Dipropylene Glycol', 'Hydroxypropyl Starch Phosphate', 'Glyceryl Stearate SE',
      'Potassium Benzoate', 'Sodium Chloride', 'Polyquaternium-51', 'Coco-Glucoside',
      'Decyl Glucoside', 'Betaine', '1,2-Hexanediol', 'Citric Acid', 'Ethylhexylglycerin',
    ],
    shopifyMatch: ['dive in cleansing foam', 'dive-in cleansing foam'],
  },
  {
    id: 'torriden-solid-in-ceramide-cream',
    brand: 'Torriden',
    name: 'SOLID-IN Ceramide Cream',
    categories: ['cream'],
    inci: [
      'Water', 'Glycerin', 'Simmondsia Chinensis (Jojoba) Seed Oil', 'Caprylic/Capric Triglyceride',
      'Butylene Glycol', 'Dipropylene Glycol', 'Cetearyl Alcohol', 'Ethylhexyl Palmitate',
      '1,2-Hexanediol', 'Glyceryl Stearate', 'Hydrogenated Poly(C6-14 Olefin)',
      'Hydrolyzed Hyaluronic Acid', 'Sodium Hyaluronate', 'Trehalose', 'Allantoin',
      'Panthenol', 'Betaine', 'Ceramide NP', 'Ceramide NS', 'Ceramide AS',
      'Ceramide EOP', 'Ceramide AP', 'Cholesterol', 'Stearic Acid', 'Phytosphingosine',
      'Squalane', 'Tocopherol', 'Butyrospermum Parkii (Shea) Butter', 'Hydrogenated Lecithin',
      'Ethylhexylglycerin',
    ],
    shopifyMatch: ['solid in ceramide cream', 'solid-in ceramide cream'],
  },
  {
    id: 'torriden-balanceful-cica-serum',
    brand: 'Torriden',
    name: 'BALANCEFUL Cica Control Serum',
    categories: ['serum'],
    inci: [
      'Water', 'Butylene Glycol', 'Glycerin', 'Dipropylene Glycol', '1,2-Hexanediol',
      'Glycereth-26', 'Panthenol', 'Centella Asiatica Extract', 'Madecassic Acid',
      'Asiaticoside', 'Asiatic Acid', 'Madecassoside', 'Allantoin', 'Swertia Japonica Extract',
      'Nymphaea Coerulea Flower Extract', 'Lactobacillus Ferment', 'Althaea Rosea Flower Extract',
      'Sodium Hyaluronate', 'Hydrolyzed Hyaluronic Acid', 'Hyaluronic Acid',
      'Betaine', 'Capryloyl Salicylic Acid', 'Dipotassium Glycyrrhizate',
      'Hydroxyacetophenone', 'Tromethamine', 'Acrylates/C10-30 Alkyl Acrylate Crosspolymer',
      'Melia Azadirachta Leaf Extract', 'Melia Azadirachta Flower Extract', 'Disodium EDTA',
      'Ethylhexylglycerin',
    ],
    shopifyMatch: ['balanceful cica serum', 'balanceful serum', 'balanceful azelaic'],
  },
  {
    id: 'torriden-balanceful-toner-pad',
    brand: 'Torriden',
    name: 'BALANCEFUL Cica Toner Pad',
    categories: ['pads', 'toner'],
    inci: [
      'Water', 'Butylene Glycol', 'Dipropylene Glycol', 'Gluconolactone',
      'Centella Asiatica Extract', 'Madecassic Acid', 'Asiaticoside', 'Asiatic Acid',
      'Madecassoside', 'Capryloyl Salicylic Acid', 'Panthenol', 'Allantoin',
      'Hamamelis Virginiana (Witch Hazel) Extract', 'Sodium Hyaluronate',
      '1,2-Hexanediol', 'Glycerin', 'Tromethamine', 'Ethylhexylglycerin',
    ],
    shopifyMatch: ['balanceful cica toner pad', 'balanceful toner pad'],
  },

  // ── Celimax (Noni, Dual Barrier, Vita-A Retinal, Ji Woo Gae) ──
  {
    id: 'celimax-noni-ampoule',
    brand: 'Celimax',
    name: 'The Real Noni Energy Ampoule',
    categories: ['serum'],
    inci: [
      'Morinda Citrifolia Fruit Extract', 'Butylene Glycol', 'Propanediol', 'Glycerin',
      '1,2-Hexanediol', 'Diethoxyethyl Succinate', 'Glyceryl Oleate', 'C12-13 Pareth-9',
      'Water', 'Morinda Citrifolia Seed Oil', 'Ceramide NP', 'Olea Europaea (Olive) Fruit Oil',
      'Butyrospermum Parkii (Shea) Butter', 'Squalane', 'Rosmarinus Officinalis (Rosemary) Leaf Oil',
      'Melia Azadirachta Leaf Extract', 'Melia Azadirachta Flower Extract',
      'Theobroma Cacao (Cocoa) Extract', 'Dextrin', 'Phytosphingosine', 'Cholesterol',
      'Sodium Hyaluronate', 'Adenosine', 'Allantoin', 'Tocopherol', 'Carbomer',
      'Arginine', 'Xanthan Gum', 'Caprylic/Capric Triglyceride', 'Hydrogenated Lecithin',
      'Disodium EDTA', 'Chlorphenesin', 'Ethylhexylglycerin',
    ],
    shopifyMatch: ['the real noni energy ampoule', 'noni energy ampoule'],
  },
  {
    id: 'celimax-dual-barrier-creamy-toner',
    brand: 'Celimax',
    name: 'Dual Barrier Creamy Toner',
    categories: ['toner'],
    inci: [
      'Water', 'Dipropylene Glycol', 'Glycerin', 'Glycereth-26', '1,2-Hexanediol',
      'Pentaerythrityl Tetraisostearate', 'Panthenol', 'Phenyl Trimethicone',
      'Caprylic/Capric Triglyceride', 'Macadamia Integrifolia Seed Oil', 'Allantoin',
      'Pantolactone', 'Ceramide EOP', 'Ceramide NS', 'Ceramide NP', 'Ceramide AS',
      'Ceramide AP', 'Sodium Hyaluronate', 'Heptasodium Hexacarboxymethyl Dipeptide-12',
      'Phytosphingosine', 'Cetearyl Alcohol', 'Stearic Acid', 'Cholesterol',
      'Acrylates/C10-30 Alkyl Acrylate Crosspolymer', 'Tromethamine', 'Xanthan Gum',
      'Hydrogenated Lecithin', 'Ethylhexylglycerin', 'Disodium EDTA',
    ],
    shopifyMatch: ['dual barrier creamy toner'],
  },
  {
    id: 'celimax-dual-barrier-cream',
    brand: 'Celimax',
    name: 'Dual Barrier Skin Wearable Cream',
    categories: ['cream'],
    inci: [
      'Water', 'Glycerin', 'Caprylic/Capric Triglyceride', 'Butylene Glycol',
      'Propanediol', 'Stearic Acid', 'Cetearyl Alcohol', 'Methyl Trimethicone',
      'Caprylyl Methicone', '1,2-Hexanediol', 'C12-16 Alcohols', 'Panthenol',
      'Olea Europaea (Olive) Fruit Oil', 'Ceramide EOP', 'Ceramide NS', 'Ceramide NP',
      'Ceramide AS', 'Ceramide AP', 'Sodium Hyaluronate', 'Heptasodium Hexacarboxymethyl Dipeptide-12',
      'Phytosphingosine', 'Arachidic Acid', 'Palmitic Acid', 'Glyceryl Stearate SE',
      'Hydrogenated Lecithin', 'Cholesterol', 'Allantoin', 'Tocopherol', 'Ethylhexylglycerin',
    ],
    shopifyMatch: ['dual barrier skin wearable cream'],
  },
  {
    id: 'celimax-dual-barrier-cleansing-balm',
    brand: 'Celimax',
    name: 'Dual Barrier Purifying Cleansing Balm',
    categories: ['cleanser'],
    inci: [
      'Cetyl Ethylhexanoate', 'PEG-20 Glyceryl Triisostearate', 'Synthetic Wax',
      'Caprylic/Capric Triglyceride', 'PEG-10 Isostearate', 'Simmondsia Chinensis (Jojoba) Seed Oil',
      'Squalane', 'Ceramide NP', 'Ceramide NS', 'Ceramide AP', 'Ceramide AS', 'Ceramide EOP',
      'Cholesterol', 'Phytosphingosine', 'Panthenol', 'Tocopherol', 'Water', '1,2-Hexanediol',
    ],
    shopifyMatch: ['dual barrier purifying cleansing balm'],
  },
  {
    id: 'celimax-vita-a-retinal-shot',
    brand: 'Celimax',
    name: 'The Vita-A Retinal Shot Tightening Booster',
    categories: ['serum'],
    inci: [
      'Water', 'Butylene Glycol', 'Glycerin', 'Caprylic/Capric Triglyceride',
      'Cetearyl Alcohol', 'Niacinamide', 'Diisostearyl Malate', '1,2-Hexanediol',
      'Polypropylsilsesquioxane', 'Panthenol', 'Cetearyl Olivate', 'Cetearyl Glucoside',
      'Sorbitan Olivate', 'Hydroxyethyl Acrylate/Sodium Acryloyldimethyl Taurate Copolymer',
      'Lecithin', 'Carbomer', 'Arginine', 'Dimethicone/Vinyl Dimethicone Crosspolymer',
      'Tocopherol', 'Retinal', 'Xanthan Gum', 'Ethylhexylglycerin', 'Adenosine',
      'Sorbitan Isostearate', 'Sodium Lactate', 'Hydrolyzed Sponge', 'Disodium EDTA',
      'Polysorbate 20', 'Ascorbic Acid', 'Glucose', 'Palmitoyl Tripeptide-1',
      'Palmitoyl Tetrapeptide-7',
    ],
    shopifyMatch: ['vita a retinal shot tightening booster', 'retinal shot'],
  },
  {
    id: 'celimax-madecica-foam',
    brand: 'Celimax',
    name: 'Derma Nature Relief Madecica pH Balancing Foam Cleansing',
    categories: ['cleanser'],
    inci: [
      'Water', 'Sodium Cocoyl Isethionate', 'Glycerin', 'Sodium Methyl Cocoyl Taurate',
      'Coco-Betaine', 'Potassium Cocoyl Glycinate', '1,2-Hexanediol', 'Centella Asiatica Extract',
      'Madecassoside', 'Asiaticoside', 'Madecassic Acid', 'Asiatic Acid',
      'Citric Acid', 'Sodium Chloride', 'Polyquaternium-51', 'Allantoin', 'Panthenol',
      'Ethylhexylglycerin', 'Disodium EDTA',
    ],
    shopifyMatch: ['madecica ph balancing foam'],
  },

  // ── Beauty of Joseon (Additional flagships to reach 10+ multi-category) ──
  {
    id: 'boj-relief-sun-aqua-fresh',
    brand: 'Beauty of Joseon',
    name: 'Relief Sun Aqua-Fresh: Rice + B5 SPF50+ PA++++',
    categories: ['spf'],
    spf: 50,
    inci: [
      'Water', 'Oryza Sativa (Rice) Seed Water', 'Dibutyl Adipate', 'Butyloctyl Salicylate',
      'Ethylhexyl Triazone', '1,2-Hexanediol', 'Drometrizole Trisiloxane',
      'Polyglyceryl-3 Distearate', 'Terephthalylidene Dicamphor Sulfonic Acid',
      'Diethylamino Hydroxybenzoyl Hexyl Benzoate', 'Polymethylsilsesquioxane',
      'Tromethamine', 'Panthenol', 'Pentylene Glycol', 'Glyceryl Stearate',
      'Silica', 'Caprylyl Methicone', 'Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine',
      'Potassium Cetyl Phosphate', 'Poly C10-30 Alkyl Acrylate', 'Methylpropanediol',
      'Carbomer', 'Acrylates/C10-30 Alkyl Acrylate Crosspolymer', 'Ethylhexylglycerin',
      'Xanthan Gum', 'Glycerin', 'Polyether-1', 'Avena Sativa (Oat) Kernel Extract',
      'Cynara Scolymus (Artichoke) Leaf Extract', 'Camellia Sinensis Leaf Water',
      'Hydrogenated Lecithin', 'Polyquaternium-51', 'Beta-Glucan', 'Biosaccharide Gum-1',
      'Inositol', 'Tocopherol', 'Ferulic Acid', 'Oryza Sativa (Rice) Bran Oil',
      'Citric Acid', 'Ceramide NP', 'Phytosphingosine', 'Sodium Hyaluronate',
      'Rice Amino Acids', 'Rice sh-Oligopeptide-1',
    ],
    shopifyMatch: ['relief sun aqua-fresh', 'aqua-fresh'],
  },
  {
    id: 'boj-matte-sun-stick',
    brand: 'Beauty of Joseon',
    name: 'Matte Sun Stick: Mugwort + Camelia SPF50+ PA++++',
    categories: ['spf'],
    spf: 50,
    inci: [
      'Methyl Methacrylate Crosspolymer', 'Synthetic Wax', 'Dibutyl Adipate',
      'Coco-Caprylate/Caprate', 'Isopropyl Palmitate', 'Caprylyl Methicone',
      'Caprylyl Trimethicone', 'Ethylhexyl Palmitate', 'Silica', 'Vinyl Dimethicone/Methicone Silsesquioxane Crosspolymer',
      'Diethylamino Hydroxybenzoyl Hexyl Benzoate', 'Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine',
      'Boron Nitride', 'Butyloctyl Salicylate', 'Ethylhexyl Triazone', 'Microcrystalline Wax',
      'Polysilicone-15', 'Vinyl Dimethicone', 'Camellia Japonica Seed Oil',
      'Curcuma Longa (Turmeric) Root Extract', 'Melia Azadirachta Flower Extract',
      'Melia Azadirachta Leaf Extract', 'Corallina Officinalis Extract',
      'Melia Azadirachta Bark Extract', 'Ocimum Sanctum Leaf Extract',
      'Moringa Oleifera Seed Oil', 'Coccinia Indica Fruit Extract',
      'Solanum Melongena (Eggplant) Fruit Extract', 'Amber Powder', 'Aloe Barbadensis Flower Extract',
      'Simmondsia Chinensis (Jojoba) Seed Oil', 'Artemisia Capillaris Extract',
      'Camellia Sinensis Leaf Extract', 'Camellia Sinensis Seed Oil', 'Hyaluronic Acid',
      'Bambusa Vulgaris Extract', 'Centella Asiatica Extract', 'Morinda Citrifolia Extract',
      'Vigna Radiata Seed Extract', 'Polyglyceryl-4 Diisostearate/Polyhydroxystearate/Sebacate',
      'Water', '1,2-Hexanediol', 'Panthenol', 'Butyl Avocadate', 'Caprylyl Glycol',
      'Ethylhexylglycerin', 'Tocopherol',
    ],
    shopifyMatch: ['matte sun stick'],
  },
  {
    id: 'boj-green-plum-cleanser',
    brand: 'Beauty of Joseon',
    name: 'Green Plum Refreshing Cleanser',
    categories: ['cleanser'],
    inci: [
      'Water', 'Prunus Mume Fruit Water', 'Cocamidopropyl Hydroxysultaine',
      'Phaseolus Radiatus Seed Extract', 'Sodium Cocoyl Isethionate', 'Glycerin',
      'Sodium Chloride', 'Camellia Sinensis Leaf Extract', 'Houttuynia Cordata Extract',
      'Nelumbo Nucifera Flower Extract', 'Oryza Sativa (Rice) Extract',
      'Prunus Mume Fruit Extract', 'Vaccinium Angustifolium (Blueberry) Fruit Extract',
      'Guar Hydroxypropyltrimonium Chloride', 'Coconut Acid', 'Ethylhexylglycerin',
      'Caprylyl Glycol', 'Sodium Isethionate', 'Citric Acid', 'Butylene Glycol',
      '1,2-Hexanediol', 'Punica Granatum Extract', 'Clitoria Ternatea Flower Extract',
      'Garcinia Mangostana Peel Extract', 'Propylene Glycol Laurate', 'Sodium Citrate',
      'Disodium EDTA',
    ],
    shopifyMatch: ['green plum refreshing cleanser'],
  },

  // ── COSRX (Additional flagships) ──
  {
    id: 'cosrx-6-peptide-booster',
    brand: 'COSRX',
    name: 'The 6 Peptide Skin Booster Serum',
    categories: ['serum', 'toner'],
    inci: [
      'Water', 'Dipropylene Glycol', 'Glycerin', 'Pentylene Glycol', '1,2-Hexanediol',
      'Niacinamide', 'Acetyl Hexapeptide-8', 'Copper Tripeptide-1', 'sh-Polypeptide-121',
      'Dipeptide Diaminobutyroyl Benzylamide Diacetate', 'Oligopeptide-68', 'Palmitoyl Tripeptide-8',
      'Allantoin', 'Sodium Hyaluronate', 'Acetyl Glucosamine', 'Serine', 'Alanine',
      'Glycine', 'Threonine', 'Arginine', 'Proline', 'Betaine', 'Sodium PCA',
      'Sodium Lactate', 'PCA', 'Glutamic Acid', 'Lysine HCl', 'Tocopherol',
      'Dextran', 'Glycine Soja (Soybean) Oil', 'Hydrogenated Lecithin',
      'Ammonium Acryloyldimethyltaurate/VP Copolymer', 'Polyacrylate Crosspolymer-6',
      'Butylene Glycol', 'Xanthan Gum', 'Ethylhexylglycerin', 'Adenosine',
      'Polyquaternium-51', 'Disodium EDTA', 'Citric Acid', 'Caprylyl Glycol',
      't-Butyl Alcohol', 'Potassium Sorbate', 'Sodium Oleate',
    ],
    shopifyMatch: ['the 6 peptide skin booster'],
  },
  {
    id: 'cosrx-balancium-ceramide-cream',
    brand: 'COSRX',
    name: 'Balancium Comfort Ceramide Cream',
    categories: ['cream'],
    inci: [
      'Centella Asiatica Leaf Water', 'Butylene Glycol', 'Glycerin',
      'Helianthus Annuus (Sunflower) Seed Oil', 'Caprylic/Capric Triglyceride',
      'Cetearyl Alcohol', 'Betaine', '1,2-Hexanediol', 'Cetearyl Olivate',
      'Sorbitan Olivate', 'Ceramide NP', 'Hydrogenated Lecithin', 'Sucrose Distearate',
      'Glyceryl Stearate', 'Dipropylene Glycol', 'Elaeis Guineensis (Palm) Oil',
      'Elaeis Guineensis (Palm) Kernel Oil', 'Beeswax', 'Hydroxyethyl Acrylate/Sodium Acryloyldimethyl Taurate Copolymer',
      'Ethylhexylglycerin', 'Cyclomethicone', 'Dimethicone/Vinyl Dimethicone Crosspolymer',
      'Panthenol', 'Niacinamide', 'Sodium Hyaluronate', 'Xanthan Gum', 'Asiaticoside',
      'Asiatic Acid', 'Madecassic Acid', 'Cassia Obtusifolia Seed Extract',
      'Citrus Aurantium Bergamia (Bergamot) Fruit Oil',
    ],
    shopifyMatch: ['balancium comfort ceramide cream'],
  },
  {
    id: 'cosrx-hyaluronic-acid-3-serum',
    brand: 'COSRX',
    name: 'The Hyaluronic Acid 3 Serum',
    categories: ['serum'],
    inci: [
      'Water', 'Butylene Glycol', 'Propanediol', 'Glycerin', 'Sodium Hyaluronate',
      'Pentylene Glycol', '1,2-Hexanediol', 'Diethoxyethyl Succinate',
      'Sodium Polyacryloyldimethyl Taurate', 'Betaine', 'Xanthan Gum',
      'Dimethicone', 'Hydroxyethyl Acrylate/Sodium Acryloyldimethyl Taurate Copolymer',
      'Sodium PCA', 'Sodium Lactate', 'PCA', 'Glyceryl Acrylate/Acrylic Acid Copolymer',
      'Hydrogenated Lecithin', 'Ethylhexylglycerin', 'Serine', 'Alanine', 'Glycine',
      'Sodium Phytate', 'Sorbitan Isostearate', 'PVM/MA Copolymer', 'Glutamic Acid',
      'Citric Acid', 'Lysine HCl', 'Threonine', 'Arginine', 'Sodium Methyl Stearoyl Taurate',
      'Proline', 'Ceramide NP', 'Cholesterol', 'Caprylic/Capric Triglyceride',
      'Phytosphingosine', 'Stearic Acid', 'Oleic Acid', 'Alcohol', 'Tocopherol',
      'Lactic Acid', 'Caprylyl Glycol', 'Caprylhydroxamic Acid',
    ],
    shopifyMatch: ['the hyaluronic acid 3 serum'],
  },
];

function shopifyResize(url: string, width = 600): string {
  if (!url) return '';
  const clean = url.split('?')[0];
  return `${clean}?width=${width}`;
}

function normTitle(s: string): string {
  return s
    .toLowerCase()
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const EXCLUDE_SHOPIFY_RE =
  /\b(set|bundle|duo|trio|kit|gift|brush|gua sha|pouch|bag|towel|headband|mirror|sample|refill|routine|collection|box|pack of|2pk|3pk|free gift|trial|travel kit|bogo|2ea|3ea|scrunchie|bojagi|\+\s*free)\b|🎁/i;

function pickBestShopifyProduct(
  storeItems: ShopifyDumpProduct[],
  hints: string[],
): ShopifyDumpProduct | null {
  const singles = storeItems.filter((p) => !EXCLUDE_SHOPIFY_RE.test(p.title) && p.imgs.length > 0);
  let best: ShopifyDumpProduct | null = null;
  let bestScore = 0;

  for (const hint of hints) {
    const hNorm = normTitle(hint);
    const hTokens = hNorm.split(' ').filter((w) => w.length > 1);
    for (const cand of singles) {
      const cNorm = normTitle(cand.title);
      let score = 0;
      if (cNorm === hNorm) score = 200;
      else if (cNorm.includes(hNorm)) score = 140;
      else {
        const cTokens = new Set(cNorm.split(' '));
        let overlap = 0;
        for (const t of hTokens) if (cTokens.has(t)) overlap++;
        if (hTokens.length > 0) {
          const ratio = overlap / hTokens.length;
          if (ratio >= 0.7) score = Math.round(ratio * 100);
        }
      }
      // Prefer products with multiple studio images
      if (score > 0) score += Math.min(10, cand.imgs.length * 2);
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }
  }
  return bestScore >= 70 ? best : null;
}

function extractRoundLabAutoProducts(
  storeItems: ShopifyDumpProduct[],
  index: ReturnType<typeof buildInciNameIndex>,
): CuratedExpansionItem[] {
  const out: CuratedExpansionItem[] = [];
  const seenTitle = new Set<string>();
  for (const p of storeItems) {
    if (EXCLUDE_SHOPIFY_RE.test(p.title) || p.imgs.length === 0) continue;
    if (/hand cream|lip|body|mini|10ml|20ml/i.test(p.title)) continue;
    const m = /Full INCI\s*[:\-]?\s*([^\n]+(?:\n[^\n]+)?)/i.exec(p.body);
    if (!m) continue;
    const rawInci = m[1]
      .replace(/\*.*$/g, '')
      .split(/,\s*/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2 && s.length <= 65 && !/how to use|directions|caution/i.test(s));
    if (rawInci.length < 8) continue;
    const tags = rawInci.map((name) => `en:${name.toLowerCase().replace(/\s+/g, '-')}`);
    const resolved = resolveInci(tags, index);
    if (resolved.matched.length < 7) continue;

    const cleanName = p.title
      .replace(/\s*\d+\s*ml\b/gi, '')
      .replace(/\s*\(\d+.*?\)/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const key = normTitle(cleanName);
    if (seenTitle.has(key)) continue;
    seenTitle.add(key);

    const low = cleanName.toLowerCase();
    let cats: MatchCategoryId[] = ['serum'];
    let spf: number | undefined;
    if (/sun|spf|sunscreen|sunblock/i.test(low)) {
      cats = ['spf'];
      spf = parseSpf(cleanName) ?? 50;
    } else if (/shampoo|scalp|hair/i.test(low)) {
      cats = ['hair'];
    } else if (/cleans|foam|balm|oil|wash/i.test(low)) {
      cats = ['cleanser'];
    } else if (/pad/i.test(low)) {
      cats = ['pads', 'toner'];
    } else if (/toner|mist/i.test(low)) {
      cats = ['toner'];
    } else if (/mask|pack/i.test(low)) {
      cats = ['mask'];
    } else if (/cream|lotion|moisturiz/i.test(low)) {
      cats = ['cream'];
    } else if (/ampoule|serum|essence/i.test(low)) {
      cats = ['serum'];
    }

    const slug = key.replace(/\s+/g, '-').slice(0, 40);
    out.push({
      id: `roundlab-${slug}`,
      brand: 'Round Lab',
      name: cleanName,
      categories: cats,
      inci: rawInci,
      spf,
      shopifyMatch: [p.title],
    });
    if (out.length >= 12) break;
  }
  return out;
}

function main() {
  const write = process.argv.includes('--write');
  const productsPath = join('src', 'data', 'products-compiled.json');
  const curatedPath = join('src', 'data', 'match-curated-compiled.json');
  const cosingPath = join('src', 'data', 'cosing-compiled.json');
  const knowledgePath = join('src', 'data', 'ingredient-knowledge.json');
  const tierPath = join('data', 'brand-tiers.json');
  const retailersPath = join('data', 'retailers.json');

  const products = JSON.parse(readFileSync(productsPath, 'utf8')) as CompactProduct[];
  const curated = JSON.parse(readFileSync(curatedPath, 'utf8')) as CompactProduct[];
  const cosing = JSON.parse(readFileSync(cosingPath, 'utf8')) as Array<{
    n: string;
    a?: string[];
    d?: number | null;
  }>;
  const knowledge = JSON.parse(readFileSync(knowledgePath, 'utf8')) as Record<
    string,
    { bestFor?: string[]; comedogenic?: number; pregnancySafe?: boolean }
  >;
  const tiersRaw = JSON.parse(readFileSync(tierPath, 'utf8')) as Record<string, BudgetTier | string>;
  const tiers: Record<string, BudgetTier> = {};
  for (const [k, v] of Object.entries(tiersRaw)) {
    if (typeof v === 'number') tiers[k] = v;
  }
  const retailersRaw = JSON.parse(readFileSync(retailersPath, 'utf8')) as Record<string, unknown>;
  const retailersMap: Record<string, string[]> = {};
  for (const [k, v] of Object.entries((retailersRaw.brands as Record<string, unknown>) ?? retailersRaw)) {
    if (Array.isArray(v)) retailersMap[k] = v as string[];
  }

  const shopifyDump = existsSync(SHOPIFY_PATH)
    ? (JSON.parse(readFileSync(SHOPIFY_PATH, 'utf8')) as Record<string, ShopifyDumpProduct[]>)
    : {};
  const obfAudit = existsSync(OBF_AUDIT_PATH)
    ? (JSON.parse(readFileSync(OBF_AUDIT_PATH, 'utf8')) as Record<string, { clean?: boolean }>)
    : {};

  // Build exact CosIng + trait context matching build-products-db.ts
  const inciIndex = buildInciNameIndex(cosing, Object.keys(knowledge), [
    ['fragrance', 'parfum'],
    ['water', 'aqua'],
  ]);
  const comedogenic = new Map<string, number>();
  for (const e of cosing) {
    if (typeof e.d === 'number') comedogenic.set(e.n.toLowerCase(), e.d);
  }
  for (const [k, v] of Object.entries(knowledge)) {
    if (typeof v.comedogenic === 'number') comedogenic.set(k.toLowerCase(), v.comedogenic);
  }
  const pregnancyUnsafe = new Set<string>();
  const bestForByInci = new Map<string, string[]>();
  for (const [k, v] of Object.entries(knowledge)) {
    if (v.pregnancySafe === false) pregnancyUnsafe.add(k.toLowerCase());
    if (v.bestFor?.length) bestForByInci.set(k.toLowerCase(), v.bestFor);
  }
  const traitCtx: TraitContext = {
    comedogenicOf: (name) => comedogenic.get(name) ?? null,
    uvTypeOf: (inci) => findUvFilter(inci)?.type ?? null,
  };

  // 1. Remove dirty OBF duplicates & normalize brand casing
  let removedCount = 0;
  const cleaned: CompactProduct[] = [];
  const existingKeys = new Set<string>();

  for (const p of products) {
    if (REMOVE_OBF_IDS.has(p.i)) {
      removedCount++;
      continue;
    }
    const normB = BRAND_NORMALIZE[p.b.toLowerCase().trim()];
    if (normB) p.b = normB;
    cleaned.push(p);
    existingKeys.add(`${p.b.toLowerCase()}|${normTitle(p.n)}`);
  }

  // 2. Build expanded brand products (curated + Round Lab auto-extracted Full INCI)
  const roundLabAuto = extractRoundLabAutoProducts(shopifyDump['Round Lab'] ?? [], inciIndex);
  const allNewSpecs = [...CURATED_EXPANSION, ...roundLabAuto];
  let addedCount = 0;
  let newWithGallery = 0;

  for (const spec of allNewSpecs) {
    const key = `${spec.brand.toLowerCase()}|${normTitle(spec.name)}`;
    const id = `seed:${spec.id}`;
    if (cleaned.some((p) => p.i === id) || existingKeys.has(key)) continue;

    const tags = spec.inci.map((name) => `en:${name.toLowerCase().replace(/\s+/g, '-')}`);
    const { matched: ci, total, resolvedRaw } = resolveInci(tags, inciIndex);
    if (ci.length === 0) continue;

    const traits = extractTraits(ci, traitCtx);
    const spf = spec.spf ?? (spec.categories.includes('spf') ? parseSpf(spec.name) : undefined);
    const tier = tierForBrand(spec.brand, tiers);
    const rt = retailersForBrand(spec.brand, retailersMap);

    // Match official Shopify studio packshots (up to 4 angles)
    const store = shopifyDump[spec.brand] ?? [];
    const matched = pickBestShopifyProduct(store, [...spec.shopifyMatch, spec.name]);
    const imgs = (matched?.imgs ?? []).slice(0, 4).map((u) => shopifyResize(u, 600));
    const img = imgs[0] ?? '';
    if (imgs.length > 1) newWithGallery++;

    const cfSet = new Set<string>();
    let hasPregUnsafe = false;
    for (const ing of ci) {
      if (pregnancyUnsafe.has(ing)) hasPregUnsafe = true;
      for (const tag of bestForByInci.get(ing) ?? []) cfSet.add(tag);
    }

    const base: CompactProduct = {
      i: id,
      b: spec.brand,
      n: spec.name,
      c: spec.categories,
      ci,
      tr: traits,
      t: tier,
      img,
      ...(imgs.length > 1 ? { imgs } : {}),
      ...(spf ? { spf } : {}),
      ...(hasPregUnsafe ? { p: 1 as const } : {}),
      ...(cfSet.size > 0 ? { cf: [...cfSet] } : {}),
      ...(rt.length > 0 ? { rt } : {}),
      ...(total > 0 ? { cmp: Math.round((resolvedRaw / total) * 100) / 100 } : {}),
      src: 'seed',
    };
    base.q = computeQuality(base.tr, base.ci);
    base.pop = computePopularity(base.rt, tier, true);
    const enriched = enrichProduct(base);

    cleaned.push(enriched);
    existingKeys.add(key);
    addedCount++;
  }

  // 3. Upgrade existing products of the 8 official Shopify brands to official studio multi-angle photos
  let upgradedShopifyExisting = 0;
  for (const list of [cleaned, curated]) {
    for (const p of list) {
      const store = shopifyDump[p.b];
      if (!store || store.length === 0) continue;
      const matched = pickBestShopifyProduct(store, [p.n]);
      if (!matched || matched.imgs.length === 0) continue;
      const imgs = matched.imgs.slice(0, 4).map((u) => shopifyResize(u, 600));
      p.img = imgs[0];
      if (imgs.length > 1) p.imgs = imgs;
      upgradedShopifyExisting++;
    }
  }

  // 4. Apply Pillow white-background gate to all remaining OBF images
  let obfUpgraded400 = 0;
  let obfClearedDirty = 0;
  for (const p of cleaned) {
    if (!p.img || !p.img.includes('openbeautyfacts.org')) continue;
    const verdict = obfAudit[p.i];
    if (verdict?.clean) {
      p.img = p.img.replace(/\.200\.jpg$/, '.400.jpg');
      obfUpgraded400++;
    } else {
      // Remove non-studio hand-held / bathroom-sink / back-label photo
      p.img = '';
      obfClearedDirty++;
    }
  }

  // Summary per expanded brand
  console.log('=== PHASE P3 CATALOG ENRICHMENT & PHOTO STANDARDIZATION ===');
  console.log({
    before: products.length,
    removedDirtyDups: removedCount,
    addedFlagshipProducts: addedCount,
    newWithMultiPhotoGallery: newWithGallery,
    after: cleaned.length,
    upgradedShopifyExisting,
    obfUpgradedTo400pxCleanWhite: obfUpgraded400,
    obfClearedNonWhiteHandHeld: obfClearedDirty,
  });

  const targetBrands = [
    'SKIN1004',
    'Dr.Althea',
    'Anua',
    'Round Lab',
    'Torriden',
    'Celimax',
    'Beauty of Joseon',
    'COSRX',
    'CeraVe',
  ];
  for (const b of targetBrands) {
    const items = cleaned.filter((p) => p.b.toLowerCase() === b.toLowerCase());
    const withPhoto = items.filter((p) => Boolean(p.img)).length;
    const withMulti = items.filter((p) => (p.imgs?.length ?? 0) > 1).length;
    console.log(
      `  ${b.padEnd(18)} total=${String(items.length).padStart(2)} | studioImg=${String(withPhoto).padStart(2)} | multiAngle=${String(withMulti).padStart(2)}`,
    );
  }

  if (write) {
    writeFileSync(productsPath, JSON.stringify(cleaned), 'utf8');
    writeFileSync(curatedPath, JSON.stringify(curated), 'utf8');
    console.log('\nWROTE src/data/products-compiled.json and src/data/match-curated-compiled.json');
  } else {
    console.log('\nDRY-RUN complete. Pass --write to apply.');
  }
}

main();
