/**
 * Real-product accuracy audit — 2 real products per each of 23 analyzer categories.
 * Run: npx tsx scripts/audit-real-analyzers.ts
 */
import 'dotenv/config';
import { analyzeProductWithRouter } from '../src/services/ProductAnalyzerRouter';
import { buildNarrative } from '../src/services/narrative';
import { ATTENTION_CLEAN } from '../src/services/narrative/pools/attention';
import { ATTENTION_CLEAN_EN } from '../src/services/narrative/pools/attentionEn';
import type { Subcategory, UserProfile } from '../src/types';

// A fully-populated profile so buildNarrative takes the SAME code path the user
// sees (surface detection, language). Hair-type fields are intentionally NOT
// relied on by the analysis any more — the audit checks the formula-only output.
const profile: UserProfile = {
  skinType: 'combination',
  concerns: [],
  pregnancy: false,
  strictMode: false,
  sensitivity: 'medium',
  language: 'ru',
  hairType: 'wavy',
  curlType: '2b',
  scalpType: 'normal',
  hairThickness: 'medium',
  colorTreated: false,
  hairConcerns: [],
} as unknown as UserProfile;

// ─── FACE (13 categories × 2) ────────────────────────────────────────────────

const FACE: { cat: Subcategory; products: { name: string; inci: string; expects: string[] }[] }[] = [
  // 1 ─ TONER
  {
    cat: { id: 'toner', title: 'Тонер', type: 'face', icon: 'Droplets', description: '' },
    products: [
      {
        name: 'Paula\'s Choice Skin Perfecting 2% BHA Liquid',
        inci: 'Aqua, Methylpropanediol, Butylene Glycol, Salicylic Acid, Polysorbate 20, Camellia Oleifera Leaf Extract, Sodium Hydroxide, Tetrasodium EDTA',
        expects: ['salicylic acid detected', 'exfoliating active', 'score > 50'],
      },
      {
        name: 'Klairs Sup Preparation Moisturizing Toner',
        inci: 'Aqua, Butylene Glycol, 1,2-Hexanediol, Sodium Hyaluronate, Centella Asiatica Extract, Glycyrrhiza Glabra Root Extract, Camellia Sinensis Leaf Extract, Polygonum Cuspidatum Root Extract, Rosmarinus Officinalis Leaf Extract, Chamomilla Recutita Flower Extract, Scutellaria Baicalensis Root Extract, Pueraria Lobata Root Extract, Olea Europaea Leaf Extract, Allantoin, Panthenol, Betaine, Trehalose, Mannitol, Sucrose, Hydroxyethylcellulose',
        expects: ['centella detected', 'hydrating', 'no harsh actives'],
      },
    ],
  },
  // 2 ─ PADS
  {
    cat: { id: 'pads', title: 'Пэды', type: 'face', icon: 'CircleDot', description: '' },
    products: [
      {
        name: 'Some By Mi AHA-BHA-PHA 30 Days Miracle Toner Pad',
        inci: 'Aqua, Butylene Glycol, Glycerin, Melaleuca Alternifolia Leaf Water, Niacinamide, Salicylic Acid, Lactic Acid, Gluconolactone, Centella Asiatica Extract, Melaleuca Alternifolia Leaf Extract, Hamamelis Virginiana Extract, Artemisia Vulgaris Extract, Hyaluronic Acid, Sodium Hyaluronate, Allantoin, Panthenol, Betaine Salicylate',
        expects: ['AHA+BHA+PHA detected', 'exfoliating acids', 'tea tree detected'],
      },
      {
        name: 'COSRX One Step Green Hero Calming Pad',
        inci: 'Aqua, Butylene Glycol, Glycerin, Centella Asiatica Leaf Water, Centella Asiatica Extract, Centella Asiatica Leaf Extract, Madecassoside, Asiaticoside, Madecassic Acid, Asiatic Acid, Panthenol, Sodium Hyaluronate, Allantoin, Arginine, Betaine, 1,2-Hexanediol',
        expects: ['centella complex detected', 'soothing', 'no acids'],
      },
    ],
  },
  // 3 ─ SERUM
  {
    cat: { id: 'serum', title: 'Сыворотка', type: 'face', icon: 'Pipette', description: '' },
    products: [
      {
        name: 'The Ordinary Niacinamide 10% + Zinc 1%',
        inci: 'Aqua, Niacinamide, Pentylene Glycol, Zinc PCA, Dimethyl Isosorbide, Tamarindus Indica Seed Gum, Xanthan Gum, Isoceteth-20, Ethoxydiglycol, Phenoxyethanol, Chlorphenesin',
        expects: ['niacinamide 10%', 'zinc PCA', 'score > 60'],
      },
      {
        name: 'La Roche-Posay Hyalu B5 Serum',
        inci: 'Aqua, Glycerin, Aqua, Dimethicone, Alcohol Denat., Propanediol, PEG-60 Hydrogenated Castor Oil, Carbomer, Caffeine, Phenoxyethanol, Sodium Hydroxide, Madecassoside, Vitamin B5, Sodium Hyaluronate, Hydrolyzed Hyaluronic Acid, Polyacrylate Crosspolymer-6, Caprylyl Glycol, Citric Acid',
        expects: ['hyaluronic acid', 'panthenol/B5', 'madecassoside'],
      },
    ],
  },
  // 4 ─ CREAM
  {
    cat: { id: 'cream', title: 'Крем', type: 'face', icon: 'Shield', description: '' },
    products: [
      {
        name: 'CeraVe Moisturizing Cream',
        inci: 'Aqua, Glycerin, Cetearyl Alcohol, Caprylic/Capric Triglyceride, Cetyl Alcohol, Potassium Phosphate, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Dimethicone, Ceteareth-20, Behentrimonium Methosulfate, Sodium Lauroyl Lactylate, Sodium Hyaluronate, Cholesterol, Phenoxyethanol, Ethylhexylglycerin, Disodium EDTA, Xanthan Gum, Phytosphingosine',
        expects: ['3 ceramides', 'cholesterol', 'hyaluronic acid', 'score > 65'],
      },
      {
        name: 'Neutrogena Hydro Boost Water Gel',
        inci: 'Aqua, Glycerin, Dimethicone, Carbomer, Sodium Hyaluronate, C12-15 Alkyl Benzoate, Ethylhexylglycerin, Phenoxyethanol, Sodium Hydroxide, Blue 1',
        expects: ['hyaluronic acid', 'lightweight gel', 'simple formula'],
      },
    ],
  },
  // 5 ─ SPF
  {
    cat: { id: 'spf', title: 'SPF', type: 'face', icon: 'Sun', description: '' },
    products: [
      {
        name: 'La Roche-Posay Anthelios UVMune 400 SPF50+',
        inci: 'Aqua, Alcohol Denat., Diisopropyl Sebacate, Silica, Isopropyl Palmitate, Ethylhexyl Salicylate, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Dibutyl Adipate, Butyl Methoxydibenzoylmethane, Diethylhexyl Butamido Triazone, Cera Microcristallina, Potassium Cetyl Phosphate, Dimethicone, Glyceryl Stearate, Drometrizole Trisiloxane, Ammonium Polyacryloyldimethyl Taurate, Caprylyl Glycol, Tocopherol',
        expects: ['multiple UV filters', 'UVMune 400 filter', 'SPF confirmed', 'score > 60'],
      },
      {
        name: 'Beauty of Joseon Relief Sun SPF50+',
        inci: 'Aqua, Dibutyl Adipate, Propanediol, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Ethylhexyl Triazone, Niacinamide, Diethylhexyl Butamido Triazone, Polyglyceryl-3 Methylglucose Distearate, Tocopherol, Oryza Sativa Extract, Curcuma Longa Root Extract, Bambusa Vulgaris Extract, Glycerin, 1,2-Hexanediol',
        expects: ['hybrid filters', 'niacinamide', 'botanical extracts', 'SPF confirmed'],
      },
    ],
  },
  // 6 ─ CLEANSER
  {
    cat: { id: 'cleanser', title: 'Очищение', type: 'face', icon: 'Sparkles', description: '' },
    products: [
      {
        name: 'CeraVe Hydrating Cleanser',
        inci: 'Aqua, Glycerin, Cetearyl Alcohol, Caprylic/Capric Triglyceride, Myristyl Myristate, Cetyl Alcohol, Potassium Phosphate, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Behentrimonium Methosulfate, Sodium Lauroyl Lactylate, Sodium Hyaluronate, Cholesterol, Phenoxyethanol, Ethylhexylglycerin, Disodium EDTA, Xanthan Gum, Phytosphingosine',
        expects: ['gentle cleanser', 'ceramides preserved', 'wash-off'],
      },
      {
        name: 'COSRX Low pH Good Morning Gel Cleanser',
        inci: 'Aqua, Betaine Salicylate, Cocamidopropyl Betaine, Sodium Lauroyl Methyl Isethionate, Styrax Japonicus Branch Extract, Saccharomyces Ferment, Cryptomeria Japonica Leaf Extract, Nelumbium Speciosum Flower Extract, Colocasia Esculenta Root Extract, Melaleuca Alternifolia Leaf Extract, Ulmus Campestris Extract, Amaranthus Caudatus Seed Extract, Glycerin, 1,2-Hexanediol, Caprylyl Glycol, Ethylhexylglycerin',
        expects: ['BHA (betaine salicylate)', 'tea tree', 'low pH', 'botanical extracts'],
      },
    ],
  },
  // 7 ─ EYE_CREAM
  {
    cat: { id: 'eye_cream', title: 'Крем для глаз', type: 'face', icon: 'Eye', description: '' },
    products: [
      {
        name: 'Kiehl\'s Creamy Eye Treatment with Avocado',
        inci: 'Aqua, Persea Gratissima Oil, Glycerin, Dimethicone, Butyrospermum Parkii Butter, Cetearyl Alcohol, Helianthus Annuus Seed Oil, Phenoxyethanol, Behentrimonium Methosulfate, Sodium PCA, Sodium Hyaluronate, Tocopherol, Carbomer, Sodium Hydroxide, Disodium EDTA, Chlorphenesin',
        expects: ['avocado oil', 'shea butter', 'sunflower oil', 'rich emollient'],
      },
      {
        name: 'The Ordinary Caffeine Solution 5% + EGCG',
        inci: 'Aqua, Caffeine, Maltodextrin, Glycerin, Propanediol, Epigallocatechin Gallatyl Glucoside, Gallyl Glucoside, Hyaluronic Acid, Oxidized Glutathione, Salicylic Acid, Ethoxydiglycol, Sodium Metabisulfite, Propyl Gallate, Dimethyl Isosorbide, Polysorbate 20, Citric Acid, Hydroxyethylcellulose, Acetyl Tyrosine, Sodium Hydroxide, Pentylene Glycol, Phenoxyethanol, Chlorphenesin',
        expects: ['caffeine 5%', 'EGCG', 'hyaluronic acid', 'depuffing'],
      },
    ],
  },
  // 8 ─ MASK
  {
    cat: { id: 'mask', title: 'Маска', type: 'face', icon: 'FlaskConical', description: '' },
    products: [
      {
        name: 'Laneige Water Sleeping Mask',
        inci: 'Aqua, Glycerin, Butylene Glycol, Dimethicone, Squalane, Dimethicone/Vinyl Dimethicone Crosspolymer, Cetearyl Alcohol, Polyglyceryl-3 Methylglucose Distearate, Hydroxyethyl Acrylate/Sodium Acryloyldimethyl Taurate Copolymer, Sodium Hyaluronate, Mel Extract, Tocopherol, Phenoxyethanol, Carbomer, Tromethamine, Fragrance',
        expects: ['hyaluronic acid', 'squalane', 'honey extract', 'sleeping mask'],
      },
      {
        name: 'Aztec Secret Indian Healing Clay',
        inci: '100% Natural Calcium Bentonite (Volcanic Ash)',
        expects: ['single ingredient', 'bentonite clay', 'simple formula'],
      },
    ],
  },
  // 9 ─ EXFOLIANT
  {
    cat: { id: 'exfoliant', title: 'Эксфолиант', type: 'face', icon: 'RefreshCw', description: '' },
    products: [
      {
        name: 'The Ordinary Glycolic Acid 7% Toning Solution',
        inci: 'Aqua, Glycolic Acid, Rosa Canina Fruit Extract, Panax Ginseng Root Extract, Aloe Barbadensis Leaf Water, Propanediol, Glycerin, Triethanolamine, Aminomethyl Propanol, Tasmannia Lanceolata Fruit/Leaf Extract, Aspartic Acid, Alanine, Glycine, Serine, Valine, Isoleucine, Proline, Threonine, Histidine, Phenylalanine, Arginine, PCA, Sodium PCA, Sodium Lactate',
        expects: ['glycolic acid 7%', 'AHA', 'soothing TAS', 'amino acid complex'],
      },
      {
        name: 'Paula\'s Choice 25% AHA + 2% BHA Exfoliant Peel',
        inci: 'Aqua, Glycolic Acid, Lactic Acid, Gluconolactone, Mandelic Acid, Salicylic Acid, Sodium Hydroxide, Glycerin, Methylpropanediol, Hydroxyethylcellulose, Polysorbate 20, Panthenol, Allantoin, Disodium EDTA, Phenoxyethanol',
        expects: ['AHA 25% complex', 'BHA 2%', 'multi-acid peel', 'high potency'],
      },
    ],
  },
  // 10 ─ FACE_OIL
  {
    cat: { id: 'face_oil', title: 'Масло для лица', type: 'face', icon: 'Leaf', description: '' },
    products: [
      {
        name: 'The Ordinary 100% Organic Cold-Pressed Rose Hip Seed Oil',
        inci: 'Rosa Canina Seed Oil',
        expects: ['single oil', 'rosehip oil', 'non-comedogenic oil'],
      },
      {
        name: 'Sunday Riley Luna Sleeping Night Oil',
        inci: 'Vitis Vinifera Seed Oil, Propanediol, Caprylic/Capric Triglyceride, Hydroxypinacolone Retinoate, Simmondsia Chinensis Seed Oil, Vaccinium Macrocarpon Seed Oil, Rubus Fruticosus Seed Oil, Chiococca Alba Bark Extract, Lavandula Angustifolia Oil, Lavandula Hybrida Oil, Jasminum Officinale Oil, Citrus Aurantium Dulcis Peel Oil, Citrus Nobilis Peel Oil, Tocopherol',
        expects: ['retinoid (HPR)', 'jojoba oil', 'essential oils', 'night oil'],
      },
    ],
  },
  // 11 ─ ESSENCE
  {
    cat: { id: 'essence', title: 'Эссенция', type: 'face', icon: 'Flower2', description: '' },
    products: [
      {
        name: 'COSRX Advanced Snail 96 Mucin Power Essence',
        inci: 'Snail Secretion Filtrate, Betaine, Butylene Glycol, 1,2-Hexanediol, Sodium Hyaluronate, Panthenol, Arginine, Allantoin, Ethyl Hexanediol, Carbomer, PEG-60 Hydrogenated Castor Oil',
        expects: ['snail mucin 96%', 'panthenol', 'hyaluronic acid', 'soothing'],
      },
      {
        name: 'Missha Time Revolution The First Treatment Essence',
        inci: 'Saccharomyces Ferment Filtrate, Bifida Ferment Lysate, Niacinamide, Adenosine, Sodium Hyaluronate, Ceramide NP, Betaine, Panthenol, Allantoin, Glycerin, Butylene Glycol, 1,2-Hexanediol',
        expects: ['ferment filtrate', 'niacinamide', 'ceramide', 'anti-aging'],
      },
    ],
  },
  // 12 ─ RETINOL
  {
    cat: { id: 'retinol', title: 'Ретинол', type: 'face', icon: 'TrendingUp', description: '' },
    products: [
      {
        name: 'The Ordinary Retinol 0.5% in Squalane',
        inci: 'Squalane, Caprylic/Capric Triglyceride, Retinol, Retinyl Linoleate, Simmondsia Chinensis Seed Oil, Solanum Lycopersicum Fruit Extract, BHT, Dimethylmethoxy Chromanol, Tocopherol',
        expects: ['retinol 0.5%', 'squalane base', 'antioxidant complex', 'pregnancy caution'],
      },
      {
        name: 'CeraVe Skin Renewing Retinol Cream',
        inci: 'Aqua, Glycerin, Cetearyl Alcohol, Caprylic/Capric Triglyceride, Retinol, Ceramide NP, Ceramide AP, Ceramide EOP, Cholesterol, Dimethicone, Phenoxyethanol, Ethylhexylglycerin, Sodium Hyaluronate, Niacinamide, Panthenol, Madecassoside, Sodium Lauroyl Lactylate, Xanthan Gum, Phytosphingosine',
        expects: ['retinol', '3 ceramides', 'niacinamide', 'encapsulated retinol'],
      },
    ],
  },
  // 13 ─ SPOT_TREATMENT
  {
    cat: { id: 'spot_treatment', title: 'Точечное средство', type: 'face', icon: 'Target', description: '' },
    products: [
      {
        name: 'Mario Badescu Drying Lotion',
        inci: 'Aqua, Calcium Carbonate, Camphor, Zinc Oxide, Glycerin, Sulfur, Kaolin, Salicylic Acid, Titanium Dioxide, Iron Oxides, Phenoxyethanol',
        expects: ['salicylic acid', 'zinc oxide', 'sulfur', 'drying agents'],
      },
      {
        name: 'COSRX Acne Pimple Master Patch',
        inci: 'Cellulose Gum, Styrene Isoprene Styrene Block Copolymer, Polysobutylene, Petroleum Resin, Liquid Paraffin, Tetrakis Methane',
        expects: ['hydrocolloid patch', 'no active ingredients', 'physical barrier'],
      },
    ],
  },
];

// ─── HAIR (10 categories × 2) ────────────────────────────────────────────────

const HAIR: { cat: Subcategory; products: { name: string; inci: string; expects: string[] }[] }[] = [
  // 1 ─ SHAMPOO
  {
    cat: { id: 'shampoo', title: 'Шампунь', type: 'hair', icon: 'Droplets', description: '' },
    products: [
      {
        name: 'Olaplex No.4 Bond Maintenance Shampoo',
        inci: 'Aqua, Bis-Aminopropyl Diglycol Dimaleate, Sodium C14-16 Olefin Sulfonate, Cocamidopropyl Hydroxysultaine, Sodium Cocoyl Isethionate, Dimethicone, Glycerin, Cetyl Alcohol, Behentrimonium Methosulfate, Phenoxyethanol, Sodium Benzoate, Citric Acid, EDTA, Sodium Hydroxide, Fragrance',
        expects: ['bond builder (Bis-Aminopropyl Diglycol Dimaleate)', 'sulfate-free surfactants', 'score > 55'],
      },
      {
        name: 'Head & Shoulders Classic Clean',
        inci: 'Aqua, Sodium Laureth Sulfate, Sodium Lauryl Sulfate, Sodium Chloride, Zinc Pyrithione, Glycol Distearate, Sodium Xylene Sulfonate, Dimethiconol, Carbomer, Guar Hydroxypropyltrimonium Chloride, Magnesium Nitrate, Methylchloroisothiazolinone, Magnesium Chloride, Citric Acid, Sodium Hydroxide, Methylisothiazolinone, Parfum, CI 60730',
        expects: ['zinc pyrithione', 'SLS/SLES', 'anti-dandruff', 'restricted ingredient'],
      },
    ],
  },
  // 2 ─ CONDITIONER
  {
    cat: { id: 'conditioner', title: 'Кондиционер', type: 'hair', icon: 'Layers', description: '' },
    products: [
      {
        name: 'Olaplex No.5 Bond Maintenance Conditioner',
        inci: 'Aqua, Bis-Aminopropyl Diglycol Dimaleate, Cetearyl Alcohol, Behentrimonium Chloride, Glycerin, Amodimethicone, Cetyl Alcohol, Phenoxyethanol, Isopropyl Alcohol, Parfum, Cetrimonium Bromide, Disodium EDTA, Sodium Hydroxide, Citric Acid',
        expects: ['bond builder', 'conditioning agents', 'amodimethicone'],
      },
      {
        name: 'SheaMoisture Jamaican Black Castor Oil Strengthen & Restore Conditioner',
        inci: 'Aqua, Cetyl Alcohol, Stearyl Alcohol, Butyrospermum Parkii Butter, Ricinus Communis Seed Oil, Simmondsia Chinensis Seed Oil, Mentha Piperita Oil, Hydrolyzed Rice Protein, Hydrolyzed Vegetable Protein, Behentrimonium Chloride, Glycerin, Apple Cider Vinegar, Nigella Sativa Seed Oil, Tocopherol, Panthenol, Fragrance',
        expects: ['castor oil', 'shea butter', 'protein', 'peppermint oil', 'ACV'],
      },
    ],
  },
  // 3 ─ HAIR_MASK
  {
    cat: { id: 'hair_mask', title: 'Маска для волос', type: 'hair', icon: 'FlaskConical', description: '' },
    products: [
      {
        name: 'Olaplex No.3 Hair Perfector',
        inci: 'Aqua, Bis-Aminopropyl Diglycol Dimaleate, Cetearyl Alcohol, Behentrimonium Chloride, Glycerin, Cetyl Alcohol, Amodimethicone, Phenoxyethanol, Isopropyl Alcohol, Cetrimonium Bromide, Disodium EDTA, Sodium Hydroxide, Citric Acid',
        expects: ['bond builder', 'pre-shampoo treatment', 'conditioning'],
      },
      {
        name: 'Macadamia Natural Oil Deep Repair Masque',
        inci: 'Aqua, Cetearyl Alcohol, Behentrimonium Chloride, Macadamia Ternifolia Seed Oil, Argania Spinosa Kernel Oil, Dimethicone, Glycerin, Aloe Barbadensis Leaf Extract, Chamomilla Recutita Flower Extract, Urtica Dioica Extract, Rosmarinus Officinalis Leaf Extract, Citrus Medica Limonum Fruit Extract, Cetyl Alcohol, Phenoxyethanol, Fragrance',
        expects: ['macadamia oil', 'argan oil', 'botanical extracts', 'deep repair'],
      },
    ],
  },
  // 4 ─ HAIR_SERUM
  {
    cat: { id: 'hair_serum', title: 'Сыворотка для волос', type: 'hair', icon: 'Pipette', description: '' },
    products: [
      {
        name: 'The Ordinary Multi-Peptide Serum for Hair Density',
        inci: 'Aqua, Propanediol, Ethoxydiglycol, Acetyl Tetrapeptide-3, Trifolium Pratense Flower Extract, Glycerin, Caffeine, Biotin, Panthenol, Sodium Hyaluronate, Niacinamide, Zinc PCA, Pyridoxine HCl, Arginine, Ornithine, Polyquaternium-16, PPG-26-Buteth-26, PEG-40 Hydrogenated Castor Oil, Phenoxyethanol, Chlorphenesin, Ethylhexylglycerin',
        expects: ['Redensyl (Acetyl Tetrapeptide-3)', 'caffeine', 'biotin', 'peptide complex'],
      },
      {
        name: 'Moroccanoil Treatment (Original)',
        inci: 'Cyclomethicone, Dimethicone, Argania Spinosa Kernel Oil, Linum Usitatissimum Seed Oil, Boswellia Serrata Resin Extract, Butylphenyl Methylpropional, Linalool, Parfum, CI 26100, CI 47000',
        expects: ['argan oil', 'silicones base', 'linseed oil', 'fragrance'],
      },
    ],
  },
  // 5 ─ HAIR_OIL
  {
    cat: { id: 'hair_oil', title: 'Масло для волос', type: 'hair', icon: 'Leaf', description: '' },
    products: [
      {
        name: 'Moroccanoil Light Hair Oil',
        inci: 'Cyclomethicone, Dimethicone, Argania Spinosa Kernel Oil, Vitis Vinifera Seed Oil, Helianthus Annuus Seed Oil, Olea Europaea Fruit Oil, BHT, Parfum, CI 26100, CI 47000',
        expects: ['argan oil', 'grapeseed oil', 'sunflower oil', 'olive oil', 'silicone base'],
      },
      {
        name: 'Aussie Miracle Oil',
        inci: 'Cyclopentasiloxane, Dimethiconol, Cocos Nucifera Oil, Simmondsia Chinensis Seed Oil, Macadamia Ternifolia Seed Oil, Argania Spinosa Kernel Oil, Persea Gratissima Oil, Parfum, CI 47000, CI 61565',
        expects: ['coconut oil', 'jojoba oil', 'macadamia oil', 'argan oil', 'avocado oil'],
      },
    ],
  },
  // 6 ─ LEAVE_IN
  {
    cat: { id: 'leave_in', title: 'Несмываемый уход', type: 'hair', icon: 'Shield', description: '' },
    products: [
      {
        name: 'It\'s A 10 Miracle Leave-In Conditioner',
        inci: 'Aqua, Cetearyl Alcohol, Behentrimonium Chloride, Amodimethicone, Panthenol, Hydrolyzed Wheat Protein, Hydrolyzed Soy Protein, Helianthus Annuus Seed Oil, Simmondsia Chinensis Seed Oil, Urtica Dioica Extract, Rosmarinus Officinalis Leaf Extract, Chamomilla Recutita Flower Extract, Phenoxyethanol, Ethylhexylglycerin, Fragrance',
        expects: ['panthenol', 'wheat protein', 'botanical extracts', 'leave-in conditioning'],
      },
      {
        name: 'SheaMoisture Jamaican Black Castor Oil Leave-In Conditioner',
        inci: 'Aqua, Cetyl Alcohol, Stearyl Alcohol, Butyrospermum Parkii Butter, Ricinus Communis Seed Oil, Cocos Nucifera Oil, Simmondsia Chinensis Seed Oil, Hydrolyzed Rice Protein, Hydrolyzed Vegetable Protein, Behentrimonium Methosulfate, Glycerin, Apple Cider Vinegar, Nigella Sativa Seed Oil, Tocopherol, Panthenol, Fragrance',
        expects: ['castor oil', 'shea butter', 'coconut oil', 'protein', 'leave-in'],
      },
    ],
  },
  // 7 ─ SCALP_CARE
  {
    cat: { id: 'scalp_care', title: 'Уход за кожей головы', type: 'hair', icon: 'Stethoscope', description: '' },
    products: [
      {
        name: 'The Ordinary Multi-Peptide Serum for Hair Density (Scalp)',
        inci: 'Aqua, Propanediol, Ethoxydiglycol, Acetyl Tetrapeptide-3, Trifolium Pratense Flower Extract, Caffeine, Biotin, Panthenol, Sodium Hyaluronate, Niacinamide, Zinc PCA, Pyridoxine HCl, Arginine, Ornithine, Polyquaternium-16, PPG-26-Buteth-26, PEG-40 Hydrogenated Castor Oil, Phenoxyethanol, Chlorphenesin',
        expects: ['peptides', 'caffeine', 'zinc', 'scalp treatment'],
      },
      {
        name: 'Nizoral Anti-Dandruff Shampoo (Scalp Treatment)',
        inci: 'Aqua, Ketoconazole, Sodium Laureth Sulfate, PEG-120 Methyl Glucose Dioleate, PEG-80 Sorbitan Laurate, Cocamidopropyl Betaine, Glycerin, Sodium Chloride, Glycol Distearate, Tetrasodium EDTA, DMDM Hydantoin, Sodium Hydroxide, CI 14700, Fragrance',
        expects: ['ketoconazole', 'anti-fungal', 'medicated scalp', 'restricted'],
      },
    ],
  },
  // 8 ─ HAIR_SPF
  {
    cat: { id: 'hair_spf', title: 'SPF для волос', type: 'hair', icon: 'Sun', description: '' },
    products: [
      {
        name: 'Aveda Sun Care Hair Veil',
        inci: 'Cyclopentasiloxane, Dimethicone, C12-15 Alkyl Benzoate, Ethylhexyl Methoxycinnamate, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Tocopherol, Helianthus Annuus Seed Oil, Cocos Nucifera Oil, Argania Spinosa Kernel Oil, Fragrance, Linalool, Limonene, Citronellol, Geraniol',
        expects: ['UV filters', 'antioxidant oils', 'hair UV protection'],
      },
      {
        name: 'Shu Uemura Color Lustre Brilliance Balm (UV Protection)',
        inci: 'Aqua, Cetyl Alcohol, Behentrimonium Chloride, Argania Spinosa Kernel Oil, Ethylhexyl Methoxycinnamate, Dimethicone, Glycerin, Phenoxyethanol, Hydroxypropyl Starch Phosphate, Citric Acid, CI 15985, CI 19140, Parfum',
        expects: ['UV filter (Ethylhexyl Methoxycinnamate)', 'argan oil', 'color protection'],
      },
    ],
  },
  // 9 ─ STYLING
  {
    cat: { id: 'styling', title: 'Стайлинг', type: 'hair', icon: 'Brush', description: '' },
    products: [
      {
        name: 'Living Proof Perfect hair Day (PhD) Dry Shampoo',
        inci: 'Isobutane, Propane, Alcohol Denat., Aluminum Starch Octenylsuccinate, Silica, Cellulose, Hydrofluorocarbon 152a, Fragrance, Aminomethyl Propanol, Citric Acid, Octfluoropentyl Methacrylate/PVP Crosspolymer, PEG-12 Dimethicone, PEG/PPG-17/112 Dimethicone, Phenoxyethanol, Water, Ethylhexylglycerin',
        expects: ['starch absorbent', 'silica', 'aerosol propellant', 'dry shampoo'],
      },
      {
        name: 'Moroccanoil Luminous Hairspray',
        inci: 'Alcohol Denat., Hydrofluorocarbon 152a, VA/Crotonates/Vinyl Neodecanoate Copolymer, Aminomethyl Propanol, Argania Spinosa Kernel Oil, Retinyl Palmitate, Tocopherol, Ascorbyl Palmitate, Parfum, Limonene, Linalool, Benzyl Salicylate, Hexyl Cinnamal, CI 60730',
        expects: ['hairspray polymer', 'argan oil', 'vitamin complex', 'alcohol base'],
      },
    ],
  },
  // 10 ─ SCALP_SCRUB
  {
    cat: { id: 'scalp_scrub', title: 'Скраб для кожи головы', type: 'hair', icon: 'RefreshCw', description: '' },
    products: [
      {
        name: 'Briogeo Scalp Revival Charcoal + Coconut Oil Micro-exfoliating Shampoo',
        inci: 'Aqua, Sodium C14-16 Olefin Sulfonate, Cocamidopropyl Betaine, Charcoal Powder, Cocos Nucifera Oil, Mentha Piperita Oil, Melaleuca Alternifolia Leaf Oil, Rosmarinus Officinalis Leaf Oil, Sodium Chloride, Glycerin, Polyquaternium-10, Phenoxyethanol, Ethylhexylglycerin, Citric Acid, Tetrasodium EDTA',
        expects: ['charcoal', 'coconut oil', 'essential oils', 'physical exfoliant'],
      },
      {
        name: 'Drunk Elephant Healthy Scalp Scrub',
        inci: 'Aqua, Sodium Cocoyl Isethionate, Cocamidopropyl Betaine, Bambusa Arundinacea Stem Powder, Glycerin, Cetearyl Alcohol, Salicylic Acid, Glycolic Acid, Lactic Acid, Charcoal Powder, Melaleuca Alternifolia Leaf Extract, Camellia Sinensis Leaf Extract, Phenoxyethanol, Sodium Hydroxide',
        expects: ['charcoal', 'BHA+AHA', 'bamboo powder', 'chemical + physical exfoliation'],
      },
    ],
  },
];

// ─── VERIFICATION LOGIC ──────────────────────────────────────────────────────

interface CheckResult {
  category: string;
  categoryId: string;
  family: 'face' | 'hair';
  product: string;
  score: number;
  overallVerdict: string;
  keyFindings: string[];
  safetyFlags: string[];
  narrativeSummary: string;
  ingredientCount: number;
  resolvedCount: number;
  expects: string[];
  checksPassed: number;
  checksTotal: number;
  passRate: number;
  issues: string[];
}

function checkProductResult(
  result: any,
  narrative: any,
  productName: string,
  expects: string[],
): { checksPassed: number; checksTotal: number; issues: string[] } {
  let passed = 0;
  let total = expects.length;
  const issues: string[] = [];

  // ENG-13: haystack строится ТОЛЬКО из выхода анализатора.
  // result.rawComposition — это ВВОД: греп по нему самоподтверждается
  // (любое имя из состава «находилось», даже если анализатор его не узнал).
  const resolvedIngredients = (result.ingredients || []).filter(
    (i: any) => i.rating !== 'unknown',
  );
  const resolvedNames = resolvedIngredients.map((i: any) => String(i.name).toLowerCase());
  const signals = result.concentrationAnalysis?.activeSignals || [];
  const keyActives = result.concentrationAnalysis?.keyActives || [];
  const detected = result.concentrationAnalysis?.detected || [];

  // What the user reads as "findings" = analyzer warnings + narrative promises
  // + actives summary. What reads as "safety" = narrative attention cards +
  // dose warnings + pregnancy status (result.conflicts is always empty now).
  const findings = [
    ...(result.warnings || []),
    ...((narrative?.promises || []).map((p: any) => p?.label ?? p?.title ?? '')),
    narrative?.activesSummary || '',
  ]
    .filter(Boolean)
    .map((f: any) => String(f).toLowerCase());
  const safetyFlags = [
    ...(result.warnings || []),
    ...((narrative?.attention || []).map((a: any) => a?.title ?? a?.text ?? '')),
    ...((narrative?.doseWarnings || []).map((d: any) => JSON.stringify(d))),
    result.pregnancySafety || '',
  ]
    .filter(Boolean)
    .map((f: any) => String(f).toLowerCase());
  const narrativeText = ([narrative?.title, narrative?.headline, narrative?.paragraph, narrative?.effectSummary]
    .filter(Boolean)
    .join(' ') as string).toLowerCase();
  const haystack = [
    ...resolvedNames,
    ...resolvedIngredients.flatMap((i: any) => i.functions || []),
    ...signals.map((s: any) => `${s.name} ${s.concentrationLabel} ${s.verdict}`),
    ...findings,
    ...safetyFlags,
    narrativeText,
  ]
    .join('\n')
    .toLowerCase();
  const score = result.overallScore ?? 0;
  const ingredients = result.ingredients || [];

  for (const expect of expects) {
    const e = expect.toLowerCase();
    let found = false;

    if (e.includes('score >')) {
      // overallScore is 0..10 (router divides the 0..100 universal score by 10),
      // but expectations were authored on the 0..100 scale — normalize so the
      // check is honest instead of always-false.
      const raw = parseInt(e.match(/\d+/)?.[0] || '0');
      const threshold = raw > 10 ? raw / 10 : raw;
      if (score > threshold) found = true;
    } else if (/\d+(?:[.,]\d+)?\s*%/.test(e)) {
      // ENG-13: «niacinamide 10%» / «caffeine 5%» — заявленная доза должна
      // быть РАСПОЗНАНА концентрационным слоем (declared_by_brand), а не
      // просто присутствовать во входной строке.
      const pct = parseFloat((e.match(/(\d+(?:[.,]\d+)?)\s*%/) || [])[1]?.replace(',', '.') || '0');
      const namePart = e.replace(/\d+(?:[.,]\d+)?\s*%/, '').replace(/[^a-z0-9 ]/g, '').trim();
      const words = namePart.split(/\s+/).filter((w) => w.length > 2);
      const declaredFor = [...signals, ...keyActives, ...detected].filter((s: any) => {
        const sName = String(s.name || s.ingredient || '').toLowerCase();
        const val = s.estimatedPctValue ?? s.estimatedPct ?? null;
        return (
          s.source === 'declared_by_brand' &&
          val != null &&
          words.some((w) => sName.includes(w)) &&
          Math.abs(val - pct) <= Math.max(0.5, pct * 0.25)
        );
      });
      if (declaredFor.length > 0) found = true;
    } else if (e.includes('detected') || e.includes('confirmed') || e.includes('present')) {
      // ENG-13: имя должно быть среди РАСПОЗНАННЫХ (rating != unknown) или в
      // выходе анализатора — не во входном составе.
      const keywords = e
        .split(/\s+/)
        .filter((w) => w.length > 3 && !['detected', 'confirmed', 'present'].includes(w));
      const matchCount = keywords.filter(
        (kw) => resolvedNames.some((n: string) => n.includes(kw)) || haystack.includes(kw),
      ).length;
      if (matchCount >= Math.ceil(keywords.length * 0.5)) found = true;
    } else if (e.includes('no ') || e.includes('absent')) {
      // Negative check — ingredient should NOT be prominent in findings
      const kw = e.replace(/no |absent|not /g, '').trim();
      const isPresent = findings.some((f: string) => f.includes(kw));
      if (!isPresent) found = true;
    } else {
      // General check — output fields only (findings/narrative/safety/haystack).
      const keywords = e.split(/\s+/).filter((w) => w.length > 2);
      const matchCount = keywords.filter(
        (kw) =>
          findings.some((f: string) => f.includes(kw)) ||
          narrativeText.includes(kw) ||
          safetyFlags.some((f: string) => f.includes(kw)) ||
          haystack.includes(kw),
      ).length;
      if (matchCount >= Math.ceil(keywords.length * 0.4)) found = true;
    }

    if (found) {
      passed++;
    } else {
      issues.push(`MISS: "${expect}"`);
    }
  }

  // Additional structural checks (always run)
  total += 3;
  if (score > 0) passed++; else issues.push('Score is 0');
  if (ingredients.length > 0) passed++; else issues.push('No ingredients resolved');
  if (narrative && (narrative.title || narrative.headline)) passed++;
  else issues.push('No narrative generated');

  // ENG-13: инварианты честности (всегда, независимо от expects).
  const prohibited: string[] = result.prohibited || [];
  if (prohibited.length > 0) {
    total += 2;
    if (score <= 2) passed++;
    else issues.push(`HONESTY: запрещённое вещество (${prohibited.join(', ')}), но балл ${score} > 2`);
    if (!/хорошая формула|good formula/i.test(narrativeText)) passed++;
    else issues.push('HONESTY: похвала «хорошая формула» при запрещённом веществе');
  }
  const cleanAttentionCopy = [...ATTENTION_CLEAN, ...ATTENTION_CLEAN_EN];
  const attentionTitles = (narrative?.attention || []).map((a: any) =>
    String(a?.title ?? a?.text ?? ''),
  );
  if (score < 4 || prohibited.length > 0) {
    total += 1;
    if (!attentionTitles.some((title: string) => cleanAttentionCopy.includes(title))) passed++;
    else issues.push('HONESTY: ATTENTION_CLEAN при запрещённом веществе или poor band');
  }
  if (result.scoreWithheld === true) {
    total += 1;
    if (/распознано|recognized/i.test(narrativeText)) passed++;
    else issues.push('HONESTY: балл скрыт, но нарратив не объясняет причину');
  }

  return { checksPassed: passed, checksTotal: total, issues };
}

// ─── MAIN ────────────────────────────────────────────────────────────────────

async function main() {
  const results: CheckResult[] = [];

  console.log('═══════════════════════════════════════════════════════════');
  console.log('  INCI ANALYZER — REAL PRODUCT ACCURACY AUDIT');
  console.log('  23 categories × 2 products = 46 analyses');
  console.log('═══════════════════════════════════════════════════════════\n');

  // FACE categories
  for (const group of FACE) {
    for (const product of group.products) {
      process.stdout.write(`  [FACE] ${group.cat.title.padEnd(18)} │ ${product.name.substring(0, 50).padEnd(52)}... `);
      try {
        const result = await analyzeProductWithRouter({
          rawComposition: product.inci,
          productType: group.cat,
          productName: product.name,
          profile,
          profileContext: { pregnancy: false, strictMode: false },
        });

        let narrative: any = null;
        try {
          narrative = buildNarrative(result as any, profile);
        } catch {
          narrative = null;
        }

        const checks = checkProductResult(result, narrative, product.name, product.expects);
        const entry: CheckResult = {
          category: group.cat.title,
          categoryId: group.cat.id,
          family: 'face',
          product: product.name,
          score: result.overallScore ?? 0,
          overallVerdict: result.algorithmVerdict || 'N/A',
          keyFindings: (result.warnings || []).slice(0, 5),
          safetyFlags: (narrative?.attention || [])
            .map((a: any) => a?.title ?? a?.text ?? '')
            .filter(Boolean)
            .slice(0, 5),
          narrativeSummary: [narrative?.title, narrative?.headline]
            .filter(Boolean)
            .join(' — ')
            .substring(0, 160),
          ingredientCount: (result.ingredients || []).length,
          resolvedCount: (result.ingredients || []).filter((i: any) => i.rating !== 'unknown').length,
          expects: product.expects,
          checksPassed: checks.checksPassed,
          checksTotal: checks.checksTotal,
          passRate: Math.round((checks.checksPassed / checks.checksTotal) * 100),
          issues: checks.issues,
        };
        results.push(entry);
        console.log(`SCORE=${entry.score} │ ${entry.passRate}%`);
      } catch (err: any) {
        console.log(`ERROR: ${err.message}`);
        results.push({
          category: group.cat.title,
          categoryId: group.cat.id,
          family: 'face',
          product: product.name,
          score: 0,
          overallVerdict: 'ERROR',
          keyFindings: [],
          safetyFlags: [],
          narrativeSummary: err.message,
          ingredientCount: 0,
          resolvedCount: 0,
          expects: product.expects,
          checksPassed: 0,
          checksTotal: product.expects.length + 3,
          passRate: 0,
          issues: [`CRASH: ${err.message}`],
        });
      }
    }
  }

  // HAIR categories
  for (const group of HAIR) {
    for (const product of group.products) {
      process.stdout.write(`  [HAIR] ${group.cat.title.padEnd(18)} │ ${product.name.substring(0, 50).padEnd(52)}... `);
      try {
        const result = await analyzeProductWithRouter({
          rawComposition: product.inci,
          productType: group.cat,
          productName: product.name,
          profile,
          profileContext: { pregnancy: false, strictMode: false },
        });

        let narrative: any = null;
        try {
          narrative = buildNarrative(result as any, profile);
        } catch {
          narrative = null;
        }

        const checks = checkProductResult(result, narrative, product.name, product.expects);
        const entry: CheckResult = {
          category: group.cat.title,
          categoryId: group.cat.id,
          family: 'hair',
          product: product.name,
          score: result.overallScore ?? 0,
          overallVerdict: result.algorithmVerdict || 'N/A',
          keyFindings: (result.warnings || []).slice(0, 5),
          safetyFlags: (narrative?.attention || [])
            .map((a: any) => a?.title ?? a?.text ?? '')
            .filter(Boolean)
            .slice(0, 5),
          narrativeSummary: [narrative?.title, narrative?.headline]
            .filter(Boolean)
            .join(' — ')
            .substring(0, 160),
          ingredientCount: (result.ingredients || []).length,
          resolvedCount: (result.ingredients || []).filter((i: any) => i.rating !== 'unknown').length,
          expects: product.expects,
          checksPassed: checks.checksPassed,
          checksTotal: checks.checksTotal,
          passRate: Math.round((checks.checksPassed / checks.checksTotal) * 100),
          issues: checks.issues,
        };
        results.push(entry);
        console.log(`SCORE=${entry.score} │ ${entry.passRate}%`);
      } catch (err: any) {
        console.log(`ERROR: ${err.message}`);
        results.push({
          category: group.cat.title,
          categoryId: group.cat.id,
          family: 'hair',
          product: product.name,
          score: 0,
          overallVerdict: 'ERROR',
          keyFindings: [],
          safetyFlags: [],
          narrativeSummary: err.message,
          ingredientCount: 0,
          resolvedCount: 0,
          expects: product.expects,
          checksPassed: 0,
          checksTotal: product.expects.length + 3,
          passRate: 0,
          issues: [`CRASH: ${err.message}`],
        });
      }
    }
  }

  // ─── REPORT ──────────────────────────────────────────────────────────────────

  console.log('\n\n');
  console.log('╔══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════╗');
  console.log('║                              FINAL ACCURACY REPORT — REAL PRODUCT AUDIT                                               ║');
  console.log('╠══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════╣');

  // Summary by family
  const faceResults = results.filter(r => r.family === 'face');
  const hairResults = results.filter(r => r.family === 'hair');

  const faceAvgPass = Math.round(faceResults.reduce((s, r) => s + r.passRate, 0) / faceResults.length);
  const hairAvgPass = Math.round(hairResults.reduce((s, r) => s + r.passRate, 0) / hairResults.length);
  const totalAvgPass = Math.round(results.reduce((s, r) => s + r.passRate, 0) / results.length);

  const faceAvgScore = Math.round(faceResults.reduce((s, r) => s + r.score, 0) / faceResults.length);
  const hairAvgScore = Math.round(hairResults.reduce((s, r) => s + r.score, 0) / hairResults.length);
  const totalAvgScore = Math.round(results.reduce((s, r) => s + r.score, 0) / results.length);

  console.log(`║                                                                                                                      ║`);
  console.log(`║  SUMMARY                                                                                                             ║`);
  console.log(`║  ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── ║`);
  console.log(`║  FACE:  ${faceResults.length} products │ Avg Score: ${String(faceAvgScore).padStart(3)} │ Avg Accuracy: ${String(faceAvgPass).padStart(3)}%                                      ║`);
  console.log(`║  HAIR:  ${hairResults.length} products │ Avg Score: ${String(hairAvgScore).padStart(3)} │ Avg Accuracy: ${String(hairAvgPass).padStart(3)}%                                      ║`);
  console.log(`║  TOTAL: ${results.length} products │ Avg Score: ${String(totalAvgScore).padStart(3)} │ Avg Accuracy: ${String(totalAvgPass).padStart(3)}%                                      ║`);
  console.log(`║                                                                                                                      ║`);

  // Detailed table
  console.log('╠══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════╣');
  console.log('║  DETAILED RESULTS BY CATEGORY                                                                                          ║');
  console.log('╠══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════╣');
  console.log('║');

  let currentFamily = '';
  for (const r of results) {
    if (r.family !== currentFamily) {
      currentFamily = r.family;
      console.log(`║  ┌─── ${currentFamily.toUpperCase()} ${'─'.repeat(90)}`);
    }
    const status = r.passRate >= 80 ? '✅' : r.passRate >= 50 ? '⚠️' : '❌';
    console.log(`║  │ ${status} ${r.category.padEnd(18)} │ ${r.product.substring(0, 48).padEnd(48)} │ Score: ${String(r.score).padStart(3)} │ Pass: ${String(r.passRate).padStart(3)}% │`);
    if (r.issues.length > 0) {
      for (const issue of r.issues) {
        console.log(`║  │    └─ ${issue.substring(0, 85)}`);
      }
    }
  }

  // Category-level summary
  console.log(`║`);
  console.log('╠══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════╣');
  console.log('║  CATEGORY-LEVEL ACCURACY                                                                                               ║');
  console.log('╠══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════╣');

  const catMap = new Map<string, CheckResult[]>();
  for (const r of results) {
    const key = `${r.family}:${r.categoryId}`;
    if (!catMap.has(key)) catMap.set(key, []);
    catMap.get(key)!.push(r);
  }

  console.log('║');
  console.log('║  Family    │ Category             │ Products │ Avg Score │ Avg Pass% │ Status');
  console.log('║  ──────────┼──────────────────────┼──────────┼───────────┼───────────┼────────');
  for (const [key, rs] of catMap) {
    const [fam, catId] = key.split(':');
    const avgScore = Math.round(rs.reduce((s, r) => s + r.score, 0) / rs.length);
    const avgPass = Math.round(rs.reduce((s, r) => s + r.passRate, 0) / rs.length);
    const status = avgPass >= 80 ? '✅ GOOD' : avgPass >= 50 ? '⚠️  WARN' : '❌ FAIL';
    const title = rs[0].category;
    console.log(`║  ${fam.padEnd(9)} │ ${title.padEnd(20)} │ ${String(rs.length).padStart(8)} │ ${String(avgScore).padStart(9)} │ ${String(avgPass).padStart(8)}% │ ${status}`);
  }

  // Issues summary
  console.log('║');
  console.log('╠══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════╣');
  console.log('║  ISSUES & GAPS DETECTED                                                                                                ║');
  console.log('╠══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════╣');

  const allIssues = results.flatMap(r => r.issues.map(i => ({ category: r.category, product: r.product, issue: i })));
  if (allIssues.length === 0) {
    console.log('║  ✅ No issues detected — all expectations met!');
  } else {
    console.log(`║  Total issues: ${allIssues.length}`);
    console.log('║');
    for (const iss of allIssues) {
      console.log(`║  ⚠ [${iss.category}] ${iss.product.substring(0, 40)}`);
      console.log(`║     └─ ${iss.issue.substring(0, 100)}`);
    }
  }

  // Resolution rate
  console.log('║');
  console.log('╠══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════╣');
  console.log('║  INGREDIENT RESOLUTION RATE                                                                                            ║');
  console.log('╠══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════╣');

  const totalIngredients = results.reduce((s, r) => s + r.ingredientCount, 0);
  const totalResolved = results.reduce((s, r) => s + r.resolvedCount, 0);
  const resolutionRate = totalIngredients > 0 ? Math.round((totalResolved / totalIngredients) * 100) : 0;

  console.log(`║  Total ingredients parsed: ${totalIngredients}`);
  console.log(`║  Total resolved in DB:     ${totalResolved}`);
  console.log(`║  Resolution rate:           ${resolutionRate}%`);

  console.log('║');
  console.log('╚══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════╝');

  // Also dump JSON for further analysis
  const fs = await import('fs');
  fs.writeFileSync(
    'scripts/audit-real-analyzers-results.json',
    JSON.stringify(results, null, 2),
  );
  console.log('\n📄 Detailed results saved to scripts/audit-real-analyzers-results.json');
}

main().catch(console.error);
