/**
 * QA Real Products — shared data for both the standalone QA script
 * (scripts/qa-real-products.ts) and the vitest integration test.
 *
 * Each product is a real cosmetic product with a known INCI declaration
 * and expected analysis outcomes.
 */

export interface QATestProduct {
  name: string;
  brand: string;
  type: string;
  typeId: string;
  inci: string;
  expectedScore: [number, number];
  expectedTopActions: string[];
  expectedArchetype: string;
  notes: string;
}

export const QA_PRODUCTS: QATestProduct[] = [
  // ─── СЫВОРОТКИ ───
  {
    name: 'The Ordinary Niacinamide 10% + Zinc 1%',
    brand: 'The Ordinary',
    type: 'Сыворотка',
    typeId: 'serum',
    inci: 'Aqua, Niacinamide, Pentylene Glycol, Zinc PCA, Dimethyl Isosorbide, Tamarindus Indica Seed Gum, Xanthan Gum, Isoceteth-20, Ethoxydiglycol, Phenoxyethanol, Chlorphenesin',
    expectedScore: [7, 9],
    expectedTopActions: ['sebum_control', 'brightening', 'anti_acne'],
    expectedArchetype: 'сыворотка',
    notes: 'Рабочие концентрации: Niacinamide 10%, Zinc PCA 1%.',
  },
  {
    name: 'Art&Fact Niacinamide 5% + Zinc PCA',
    brand: 'Art&Fact',
    type: 'Сыворотка',
    typeId: 'serum',
    inci: 'Aqua, Niacinamide, Glycerin, Zinc PCA, Panthenol, Sodium Hyaluronate, Allantoin, Phenoxyethanol, Ethylhexylglycerin',
    expectedScore: [7, 9],
    expectedTopActions: ['sebum_control', 'brightening', 'hydration'],
    expectedArchetype: 'сыворотка',
    notes: 'Рабочий ниацинамид 5% + цинк.',
  },
  {
    name: 'Skin1004 Madagascar Centella Ampoule',
    brand: 'Skin1004',
    type: 'Сыворотка',
    typeId: 'serum',
    inci: 'Centella Asiatica Extract, Aqua, Butylene Glycol, Glycerin, 1,2-Hexanediol, Sodium Hyaluronate, Carbomer, Tromethamine, Ethylhexylglycerin',
    expectedScore: [7, 9],
    expectedTopActions: ['soothing', 'anti_inflammation', 'wound_healing'],
    expectedArchetype: 'сыворотка',
    notes: 'Моно-центелла. Высокая концентрация экстракта.',
  },
  {
    name: 'Celimax The Vita-A Retinol Shot (serum)',
    brand: 'Celimax',
    type: 'Сыворотка',
    typeId: 'serum',
    inci: 'Aqua, Glycerin, Retinol, Niacinamide, Adenosine, Sodium Hyaluronate, Panthenol, Tocopherol, Ceramide NP, Caprylic/Capric Triglyceride, Hydrogenated Lecithin, Butylene Glycol, 1,2-Hexanediol, Phenoxyethanol',
    expectedScore: [7, 9],
    expectedTopActions: ['anti_aging', 'brightening', 'barrier_repair'],
    expectedArchetype: 'сыворотка',
    notes: 'Ретинол + ниацинамид + церамиды.',
  },
  {
    name: 'Mixit Hyaluronic Acid Serum',
    brand: 'Mixit',
    type: 'Сыворотка',
    typeId: 'serum',
    inci: 'Aqua, Sodium Hyaluronate, Glycerin, Panthenol, Allantoin, Sodium PCA, Betaine, Hydrolyzed Hyaluronic Acid, Phenoxyethanol, Ethylhexylglycerin',
    expectedScore: [7, 9],
    expectedTopActions: ['hydration', 'soothing'],
    expectedArchetype: 'сыворотка',
    notes: 'Чистая увлажняющая сыворотка. ГК + пантенол.',
  },

  // ─── ТОНЕРЫ ───
  {
    name: 'Skin1004 Madagascar Centella Toning Toner',
    brand: 'Skin1004',
    type: 'Тонер',
    typeId: 'toner',
    inci: 'Aqua, Centella Asiatica Extract, Butylene Glycol, Gluconolactone, Niacinamide, Glycerin, Sodium Hyaluronate, Panthenol, Allantoin, Tromethamine, 1,2-Hexanediol, Ethylhexylglycerin',
    expectedScore: [7, 9],
    expectedTopActions: ['soothing', 'exfoliation', 'brightening'],
    expectedArchetype: 'тонер',
    notes: 'PHA + центелла + ниацинамид.',
  },
  {
    name: 'Some By Mi AHA-BHA-PHA 30 Days Miracle Toner',
    brand: 'Some By Mi',
    type: 'Тонер',
    typeId: 'toner',
    inci: 'Aqua, Glycolic Acid, Salicylic Acid, Gluconolactone, Niacinamide, Centella Asiatica Extract, Tea Tree Leaf Water, Butylene Glycol, Glycerin, Sodium Hyaluronate, Panthenol, Allantoin, Melaleuca Alternifolia Leaf Oil, 1,2-Hexanediol',
    expectedScore: [7, 9],
    expectedTopActions: ['exfoliation', 'anti_acne', 'soothing'],
    expectedArchetype: 'тонер',
    notes: '3 типа кислот (AHA+BHA+PHA) + ниацинамид + центелла.',
  },

  // ─── КРЕМЫ ───
  {
    name: 'CeraVe Moisturising Cream',
    brand: 'CeraVe',
    type: 'Крем',
    typeId: 'cream',
    inci: 'Aqua, Glycerin, Cetearyl Alcohol, Caprylic/Capric Triglyceride, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Dimethicone, Cetyl Alcohol, Behentrimonium Methosulfate, Sodium Hyaluronate, Cholesterol, Phenoxyethanol, Polysorbate 20, Phytosphingosine, Xanthan Gum, Ethylhexylglycerin',
    expectedScore: [8, 10],
    expectedTopActions: ['barrier', 'hydration', 'conditioning'],
    expectedArchetype: 'крем',
    notes: '3 церамида + холестерин + фитосфингозин.',
  },
  {
    name: 'Mixit Cera Barrier Cream',
    brand: 'Mixit',
    type: 'Крем',
    typeId: 'cream',
    inci: 'Aqua, Glycerin, Caprylic/Capric Triglyceride, Cetearyl Alcohol, Ceramide NP, Niacinamide, Panthenol, Squalane, Sodium Hyaluronate, Allantoin, Phenoxyethanol, Ethylhexylglycerin',
    expectedScore: [7, 9],
    expectedTopActions: ['barrier', 'hydration', 'soothing'],
    expectedArchetype: 'крем',
    notes: 'Церамиды + ниацинамид + пантенол + сквалан.',
  },
  {
    name: 'Art&Fact Peptide Cream',
    brand: 'Art&Fact',
    type: 'Крем',
    typeId: 'cream',
    inci: 'Aqua, Glycerin, Cetearyl Alcohol, Caprylic/Capric Triglyceride, Palmitoyl Tripeptide-1, Palmitoyl Tetrapeptide-7, Niacinamide, Sodium Hyaluronate, Ceramide NP, Panthenol, Tocopherol, Phenoxyethanol, Ethylhexylglycerin',
    expectedScore: [6, 9],
    expectedTopActions: ['anti_aging', 'barrier', 'hydration'],
    expectedArchetype: 'крем',
    notes: 'Матриксил (пептиды) + ниацинамид + церамиды.',
  },

  // ─── ОЧИЩАЮЩИЕ ───
  {
    name: 'CeraVe Hydrating Cleanser',
    brand: 'CeraVe',
    type: 'Очищающее',
    typeId: 'cleanser',
    inci: 'Aqua, Glycerin, Cetearyl Alcohol, Cocamidopropyl Hydroxysultaine, Sodium Lauroyl Lactylate, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Sodium Hyaluronate, Cholesterol, Phenoxyethanol, Phytosphingosine, Xanthan Gum, Ethylhexylglycerin',
    expectedScore: [6, 8],
    expectedTopActions: ['hydration', 'barrier'],
    expectedArchetype: 'ПАВ',
    notes: 'Мягкое очищающее с церамидами.',
  },
  {
    name: 'Cosrx Low pH Good Morning Gel Cleanser',
    brand: 'Cosrx',
    type: 'Очищающее',
    typeId: 'cleanser',
    inci: 'Aqua, Cocamidopropyl Betaine, Sodium Lauroyl Methyl Isethionate, Polysorbate 20, Glycerin, Saccharomyces Ferment, Tea Tree Leaf Oil, Betaine Salicylate, Allantoin, Panthenol, Saccharomyces Ferment Filtrate, Cryptococcus Ferment, Phenoxyethanol, Ethylhexylglycerin, Disodium EDTA, Citric Acid',
    expectedScore: [6, 8],
    expectedTopActions: ['anti_acne', 'soothing'],
    expectedArchetype: 'ПАВ',
    notes: 'Low pH + BHA + чайное дерево.',
  },

  // ─── SPF ───
  {
    name: 'Beauty of Joseon Relief Sun SPF50+',
    brand: 'Beauty of Joseon',
    type: 'SPF',
    typeId: 'spf',
    inci: 'Aqua, Ethylhexyl Methoxycinnamate, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Butylene Glycol, Ethylhexyl Salicylate, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Niacinamide, Glycerin, Cetearyl Alcohol, Sodium Hyaluronate, Tocopherol, Oryza Sativa Extract, 1,2-Hexanediol, Phenoxyethanol',
    expectedScore: [7, 9],
    expectedTopActions: ['sun_protection', 'brightening', 'antioxidant'],
    expectedArchetype: 'spf',
    notes: 'Химические UV-фильтры широкого спектра + ниацинамид.',
  },

  // ─── МАСКИ ───
  {
    name: 'Mixit Hydrating Sheet Mask',
    brand: 'Mixit',
    type: 'Маска',
    typeId: 'mask',
    inci: 'Aqua, Glycerin, Sodium Hyaluronate, Butylene Glycol, Panthenol, Allantoin, Niacinamide, Aloe Barbadensis Leaf Extract, Betaine, Hydroxyethylcellulose, Phenoxyethanol, Ethylhexylglycerin',
    expectedScore: [6, 8],
    expectedTopActions: ['hydration', 'soothing'],
    expectedArchetype: 'маска',
    notes: 'Увлажняющая тканевая маска.',
  },

  // ─── МАСЛА ───
  {
    name: 'The Ordinary 100% Plant-Derived Squalane',
    brand: 'The Ordinary',
    type: 'Масло для лица',
    typeId: 'face_oil',
    inci: 'Squalane',
    expectedScore: [6, 8],
    expectedTopActions: ['hydration', 'barrier'],
    expectedArchetype: 'oil',
    notes: 'Моно-ингредиент: 100% сквалан.',
  },

  // ─── ЭССЕНЦИИ ───
  {
    name: 'COSRX Advanced Snail 96 Mucin Power Essence',
    brand: 'COSRX',
    type: 'Эссенция',
    typeId: 'essence',
    inci: 'Snail Secretion Filtrate, Betaine, Butylene Glycol, Glycerin, Sodium Hyaluronate, Panthenol, Arginine, Allantoin, Ethyl Hexanediol, 1,2-Hexanediol, Carbomer, PEG-60 Hydrogenated Castor Oil, Copper Tripeptide-1',
    expectedScore: [7, 9],
    expectedTopActions: ['hydration', 'wound_healing', 'anti_aging'],
    expectedArchetype: 'эссенция',
    notes:
      '96% улиточного муцина + пантенол + медные пептиды. Минималистичная мягкая формула без раздражителей — получает бонус «чистой формулы».',
  },

  // ─── ШАМПУНИ ───
  {
    name: 'Mixit Professional Repair Shampoo',
    brand: 'Mixit',
    type: 'Шампунь',
    typeId: 'shampoo',
    inci: 'Aqua, Sodium Laureth Sulfate, Cocamidopropyl Betaine, Glycerin, Hydrolyzed Keratin, Panthenol, Argania Spinosa Kernel Oil, Polyquaternium-10, Citric Acid, Sodium Chloride, Phenoxyethanol, Parfum',
    expectedScore: [4, 6],
    expectedTopActions: ['cleansing'],
    expectedArchetype: 'шампунь',
    notes: 'SLS + мягкий со-ПАВ + кератин + пантенол.',
  },

  // ─── ЭКСФОЛИАНТЫ ───
  {
    name: 'The Ordinary AHA 30% + BHA 2% Peeling Solution',
    brand: 'The Ordinary',
    type: 'Эксфолиант',
    typeId: 'exfoliant',
    inci: 'Glycolic Acid, Aqua, Aloe Barbadensis Leaf Water, Sodium Hydroxide, Daucus Carota Sativa Extract, Propanediol, Cocamidopropyl Dimethylamine, Salicylic Acid, Lactic Acid, Tartaric Acid, Citric Acid, Panthenol, Sodium Hyaluronate Crosspolymer, Tasmannia Lanceolata Fruit/Leaf Extract, Glycerin, Pentylene Glycol, Xanthan Gum, Phenoxyethanol, Potassium Sorbate, Sodium Benzoate',
    expectedScore: [7, 9],
    expectedTopActions: ['exfoliation', 'brightening', 'anti_acne'],
    expectedArchetype: 'эксфолиант',
    notes: '30% AHA + 2% BHA. Мощный пилинг.',
  },

  // ═══ EXPANSION — ранее непокрытые анализаторы ═══

  {
    name: 'Celimax The Vita-A Retinol Shot',
    brand: 'Celimax',
    type: 'Ретинол-средство',
    typeId: 'retinol',
    inci: 'Aqua, Glycerin, Retinol, Niacinamide, Adenosine, Sodium Hyaluronate, Panthenol, Tocopherol, Ceramide NP, Caprylic/Capric Triglyceride, Hydrogenated Lecithin, Butylene Glycol, 1,2-Hexanediol, Phenoxyethanol',
    expectedScore: [7, 9],
    expectedTopActions: ['anti_aging', 'brightening', 'barrier'],
    expectedArchetype: '',
    notes: 'RetinolAnalyzer: ретинол + ниацинамид + церамиды.',
  },
  {
    name: 'Mixit Eye Care Peptide Cream',
    brand: 'Mixit',
    type: 'Крем для глаз',
    typeId: 'eye_cream',
    inci: 'Aqua, Glycerin, Caprylic/Capric Triglyceride, Cetearyl Alcohol, Caffeine, Palmitoyl Tripeptide-1, Palmitoyl Tetrapeptide-7, Niacinamide, Sodium Hyaluronate, Panthenol, Tocopherol, Phenoxyethanol, Ethylhexylglycerin',
    expectedScore: [5, 8],
    expectedTopActions: ['anti_aging', 'brightening', 'hydration'],
    expectedArchetype: '',
    notes: 'EyeCreamAnalyzer: кофеин + пептиды.',
  },
  {
    name: 'COSRX AC Collection Blemish Spot Cream',
    brand: 'COSRX',
    type: 'Точечное средство',
    typeId: 'spot_treatment',
    inci: 'Aqua, Salicylic Acid, Niacinamide, Zinc Oxide, Calamine, Centella Asiatica Extract, Tea Tree Leaf Oil, Panthenol, Allantoin, Phenoxyethanol',
    expectedScore: [6, 9],
    expectedTopActions: ['anti_acne', 'soothing', 'brightening'],
    expectedArchetype: '',
    notes: 'SpotTreatmentAnalyzer: BHA + niacinamide + zinc.',
  },
  {
    name: 'OGX Renewing Argan Oil of Morocco Conditioner',
    brand: 'OGX',
    type: 'Кондиционер',
    typeId: 'conditioner',
    inci: 'Aqua, Cetearyl Alcohol, Behentrimonium Chloride, Dimethicone, Cetyl Alcohol, Amodimethicone, Argania Spinosa Kernel Oil, Glycerin, Hydrolyzed Soy Protein, Panthenol, Phenoxyethanol, Parfum',
    expectedScore: [5, 8],
    expectedTopActions: ['conditioning', 'hydration', 'smoothing'],
    expectedArchetype: '',
    notes: 'ConditionerAnalyzer: катионный ПАВ + силиконы + аргановое масло.',
  },
  {
    name: 'Shea Moisture Manuka Honey & Mafura Oil Hair Masque',
    brand: 'Shea Moisture',
    type: 'Маска для волос',
    typeId: 'hair_mask',
    inci: 'Aqua, Cetearyl Alcohol, Cetyl Alcohol, Behentrimonium Chloride, Butyrospermum Parkii Butter, Glycerin, Cocos Nucifera Oil, Honey, Trichilia Emetica Seed Butter, Hydrolyzed Rice Protein, Panthenol, Phenoxyethanol, Parfum',
    expectedScore: [7, 9],
    expectedTopActions: ['conditioning', 'hydration', 'strengthening'],
    expectedArchetype: '',
    notes: 'HairMaskAnalyzer: масла + баттеры + протеин.',
  },
  {
    name: 'The Ordinary 100% Organic Argan Oil',
    brand: 'The Ordinary',
    type: 'Масло для волос',
    typeId: 'hair_oil',
    inci: 'Argania Spinosa Kernel Oil',
    expectedScore: [5, 8],
    expectedTopActions: [],
    expectedArchetype: '',
    notes: 'HairOilAnalyzer: моно-ингредиент.',
  },
  {
    name: 'The Ordinary Multi-Peptide Serum for Hair Density',
    brand: 'The Ordinary',
    type: 'Сыворотка для волос',
    typeId: 'hair_serum',
    inci: 'Aqua, Propanediol, Butylene Glycol, Glycerin, Caffeine, Biotinoyl Tripeptide-1, Acetyl Tetrapeptide-3, Larix Europaea Wood Extract, Pisum Sativum Extract, Scutellaria Baicalensis Root Extract, Triticum Vulgare Germ Extract, Glycine Soja Germ Extract, Trifolium Pratense Flower Extract, Camellia Sinensis Leaf Extract, Arginine, Phenoxyethanol, Caprylyl Glycol',
    expectedScore: [6, 9],
    expectedTopActions: ['anti_aging', 'antioxidant', 'hydration'],
    expectedArchetype: '',
    notes: 'HairSerumAnalyzer: кофеин + 3 пептида + botanicals.',
  },
  {
    name: 'Olaplex No.6 Bond Smoother',
    brand: 'Olaplex',
    type: 'Несмываемый уход',
    typeId: 'leave_in',
    inci: 'Water, Dimethicone, Cetearyl Alcohol, Bis-Aminopropyl Diglycol Dimaleate, Behentrimonium Chloride, Panthenol, Tocopheryl Acetate, Glycerin, Cetrimonium Chloride, Phenoxyethanol, Fragrance',
    expectedScore: [5, 8],
    expectedTopActions: ['smoothing', 'conditioning', 'hydration'],
    expectedArchetype: '',
    notes: 'LeaveInAnalyzer: bond-builder + силиконы.',
  },
  {
    name: 'The Inkey List Salicylic Acid Scalp Treatment',
    brand: 'The Inkey List',
    type: 'Уход за кожей головы',
    typeId: 'scalp_care',
    inci: 'Aqua, Squalane, Salicylic Acid, Niacinamide, Panthenol, Phenoxyethanol, Ethylhexylglycerin',
    expectedScore: [5, 8],
    expectedTopActions: ['hydration', 'barrier'],
    expectedArchetype: '',
    notes: 'ScalpCareAnalyzer: BHA + ниацинамид + сквалан.',
  },
  {
    name: 'Aveda Sun Care Protective Hair Veil',
    brand: 'Aveda',
    type: 'SPF для волос',
    typeId: 'hair_spf',
    inci: 'Water, Ethylhexyl Methoxycinnamate, Butylene Glycol, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Glycerin, Tocopherol, Helianthus Annuus Seed Extract, Phenoxyethanol',
    expectedScore: [7, 9],
    expectedTopActions: ['sun_protection', 'antioxidant', 'hydration'],
    expectedArchetype: '',
    notes: 'HairSPFAnalyzer: UV-фильтры + токоферол.',
  },
  {
    name: 'Living Proof Full Thickening Mousse',
    brand: 'Living Proof',
    type: 'Стайлинг',
    typeId: 'styling',
    inci: 'Water, PVP, Polyquaternium-10, Cetearyl Alcohol, Panthenol, Glycerin, Citric Acid, Phenoxyethanol, Parfum',
    expectedScore: [6, 8],
    expectedTopActions: ['film_forming', 'conditioning'],
    expectedArchetype: '',
    notes: 'StylingAnalyzer: PVP + Polyquaternium = film-forming.',
  },
  {
    name: 'Briogeo Scalp Revival Charcoal Scrub',
    brand: 'Briogeo',
    type: 'Скраб для кожи головы',
    typeId: 'scalp_scrub',
    inci: 'Water, Charcoal Powder, Cocos Nucifera Oil, Sodium Cocoyl Isethionate, Cocamidopropyl Betaine, Panthenol, Biotin, Melaleuca Alternifolia Leaf Oil, Mentha Piperita Oil, Phenoxyethanol',
    expectedScore: [7, 9],
    expectedTopActions: ['cleansing', 'soothing', 'conditioning'],
    expectedArchetype: '',
    notes: 'ScalpScrubAnalyzer: уголь + мягкие ПАВ + масла.',
  },
  {
    name: 'Vaseline Original Petroleum Jelly',
    brand: 'Vaseline',
    type: 'Универсальный',
    typeId: 'universal',
    inci: 'Petrolatum',
    expectedScore: [5, 8],
    expectedTopActions: [],
    expectedArchetype: '',
    notes: 'Universal: моно-ингредиент — 100% вазелин.',
  },

  // ─── КАЛИБРОВКА ФАЗЫ 14 (docs/calibration-2026-08.md) ───
  // Реальные составы с incidecoder.com; фиксируют калибровку мягких формул,
  // резолв слэш-имён (Caprylic/Capric Triglyceride) и pregnancySafe-записи.
  {
    name: 'Sensibio H2O',
    brand: 'Bioderma',
    type: 'Очищающее',
    typeId: 'cleanser',
    inci: 'Aqua/Water/Eau, PEG-6 Caprylic/Capric Glycerides, Fructooligosaccharides, Mannitol, Xylitol, Rhamnose, Cucumis Sativus (Cucumber) Fruit Extract, Propylene Glycol, Cetrimonium Bromide, Disodium EDTA',
    expectedScore: [7, 9],
    expectedTopActions: ['cleansing', 'soothing', 'hydration'],
    expectedArchetype: '',
    notes:
      'Калибровка 14-4: мягкая мицеллярка без раздражителей — бонус «чистой формулы». Источник: incidecoder.com/products/bioderma-sensibio-h2o.',
  },
  {
    name: 'Hydrabio Serum',
    brand: 'Bioderma',
    type: 'Сыворотка',
    typeId: 'serum',
    inci: 'Aqua/Water/Eau, Glycerin, Xylitol, Sodium Polyacrylate, Dimethicone, Cyclopentasiloxane, Trideceth-6, Disodium EDTA, Niacinamide, PEG/PPG-18/18 Dimethicone, Fructooligosaccharides, Mannitol, Sodium Hyaluronate, Hexyldecanol, Caprylic/Capric Triglyceride, Rhamnose, Laminaria Ochroleuca Extract, Pyrus Malus (Apple) Seed Extract, Brassica Campestris (Rapeseed) Sterols, Tocopherol, Chlorphenesin, Phenoxyethanol, Fragrance (Parfum)',
    expectedScore: [7, 9],
    expectedTopActions: ['hydration', 'soothing', 'brightening'],
    expectedArchetype: 'сыворотка',
    notes:
      'Калибровка 14-4: ниацинамид + ГК; отдушка честно снижает балл. Источник: incidecoder.com/products/bioderma-hydrabio-serum.',
  },
  {
    name: 'Cicative Boosting Toner',
    brand: "A'pieu",
    type: 'Тонер',
    typeId: 'toner',
    inci: 'Water, Butylene Glycol, Dipropylene Glycol, Propanediol, Glycereth-26, Betaine, Niacinamide, Mineral Water, Hexanediol, Hexylglycerin, PPG-20 Methyl Glucose Ether, Ocimum Basilicum (Basil) Leaf Extract, Calcium Chloride, Magnesium Aspartate, Copper Gluconate, Zinc Gluconate, Adenosine, Diethylene Glycol, Disodium EDTA, Tromethamine, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Xanthan Gum, Phenoxyethanol',
    expectedScore: [7, 9],
    expectedTopActions: ['hydration', 'soothing', 'brightening'],
    expectedArchetype: 'тонер',
    notes:
      'Калибровка 14-4: ниацинамид + аденозин + цинк; порядок части ингредиентов приблизительный (источник даёт алфавитный список).',
  },
  {
    name: 'Sébium Sensitive',
    brand: 'Bioderma',
    type: 'Крем',
    typeId: 'cream',
    inci: 'Aqua/Water/Eau, Glycerin, Methyl Methacrylate Crosspolymer, Dipropylene Glycol, Zinc Gluconate, Coco-Caprylate/Caprate, Vinyl Dimethicone/Methicone Silsesquioxane Crosspolymer, Caprylic/Capric Triglyceride, Arachidyl Alcohol, Behenyl Alcohol, Polyacrylate Crosspolymer-6, Sodium Polyacrylate, Glycyrrhetinic Acid, Propylene Glycol, Arachidyl Glucoside, Bakuchiol, Laminaria Ochroleuca Extract, Mannitol, Xylitol, Sodium Metabisulfite, Rhamnose, Ginkgo Biloba Leaf Extract, Tocopherol, Fructooligosaccharides, Fragrance (Parfum)',
    expectedScore: [7, 9],
    expectedTopActions: ['soothing', 'hydration', 'barrier'],
    expectedArchetype: 'крем',
    notes:
      'Калибровка 14-4: bakuchiol + zinc gluconate + glycyrrhetinic acid как активы. Источник: incidecoder.com/products/bioderma-sebium-sensitive.',
  },
];
