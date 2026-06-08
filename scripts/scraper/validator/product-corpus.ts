/**
 * Curated corpus of real-world popular cosmetic products for analyzer validation.
 * Sources: official brand websites, INCI Beauty, Open Beauty Facts, verified retailer listings.
 * Only products with high-confidence INCI lists are included.
 */

export interface CorpusProduct {
  name: string;
  brand: string;
  category: 'cleanser' | 'serum' | 'moisturizer' | 'sunscreen' | 'toner' | 'mask' | 'hair_shampoo' | 'hair_conditioner' | 'hair_treatment' | 'eye_cream' | 'exfoliant' | 'essence';
  inci: string; // comma-separated INCI list
  source?: string;
}

// ═══════════════════════════════════════════════════════════════
//  CLEANSERS (15 products)
// ═══════════════════════════════════════════════════════════════

const cleansers: CorpusProduct[] = [
  {
    name: 'Foaming Facial Cleanser',
    brand: 'CeraVe',
    category: 'cleanser',
    inci: 'Aqua, Cocamidopropyl Betaine, Glycerin, Propylene Glycol, Sodium Lauroyl Sarcosinate, Propanediol, Sodium PCA, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Sodium Hyaluronate, Cholesterol, Phenoxyethanol, Disodium EDTA, Sodium Lauroyl Lactylate, Ethylhexylglycerin, Sodium Benzoate, Sodium Hydroxide, Phytosphingosine, Xanthan Gum',
  },
  {
    name: 'Hydrating Cleanser',
    brand: 'CeraVe',
    category: 'cleanser',
    inci: 'Aqua, Glycerin, Cetearyl Alcohol, Phenoxyethanol, Stearyl Alcohol, Cetyl Alcohol, Peg-40 Stearate, Behentrimonium Methosulfate, Sodium Lauroyl Lactylate, Ethylhexylglycerin, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Sodium Hyaluronate, Cholesterol, Disodium EDTA, Dipotassium Phosphate, Tocopherol, Phytosphingosine, Xanthan Gum',
  },
  {
    name: 'Toleriane Hydrating Gentle Cleanser',
    brand: 'La Roche-Posay',
    category: 'cleanser',
    inci: 'Aqua, Glycerin, Pentaerythrityl Tetraethylhexanoate, Propylene Glycol, Ammonium Polyacryloyldimethyl Taurate, Poloxamer 338, Disodium EDTA, Caprylyl Glycol, Panthenol, Tocopherol',
  },
  {
    name: 'Effaclar Purifying Foaming Gel',
    brand: 'La Roche-Posay',
    category: 'cleanser',
    inci: 'Aqua, Sodium Laureth Sulfate, Peg-8, Coco-Betaine, Hexylene Glycol, Sodium Chloride, Peg-120 Methyl Glucose Dioleate, Zinc PCA, Sodium Hydroxide, Citric Acid, Sodium Benzoate, Phenoxyethanol, Caprylyl Glycol, Parfum',
  },
  {
    name: 'Gentle Skin Cleanser',
    brand: 'Cetaphil',
    category: 'cleanser',
    inci: 'Aqua, Cetyl Alcohol, Propylene Glycol, Sodium Lauryl Sulfate, Stearyl Alcohol, Methylparaben, Propylparaben, Citric Acid',
  },
  {
    name: 'Squalane Cleanser',
    brand: 'The Ordinary',
    category: 'cleanser',
    inci: 'Squalane, Aqua, Coco-Caprylate/Caprate, Glycerin, Sucrose Stearate, Ethyl Macadamiate, Sucrose Laurate, Polyacrylate Crosspolymer-6, Isoceteth-20, Sodium Polyacrylate, Tocopherol, Hydroxymethoxyphenyl Decanone, Trisodium Ethylenediamine Disuccinate, Malic Acid, Ethylhexylglycerin, Chlorphenesin',
  },
  {
    name: 'Gentle Foaming Cleanser',
    brand: 'Vanicream',
    category: 'cleanser',
    inci: 'Purified Water, Glycerin, Coco-Glucoside, Sodium Cocoyl Glutamate, Caprylyl Glycol, 1,2-Hexanediol, Trisodium Ethylenediamine Disuccinate, Sodium Benzoate, Sodium Chloride, Polyacrylate Crosspolymer-6, Sodium Lauroyl Sarcosinate',
  },
  {
    name: 'Special Cleansing Gel',
    brand: 'Dermalogica',
    category: 'cleanser',
    inci: 'Aqua, Disodium Laureth Sulfosuccinate, Sodium Lauroyl Sarcosinate, Quillaja Saponaria Bark Extract, Lavandula Angustifolia Oil, Melaleuca Alternifolia Leaf Oil, Eugenia Caryophyllus Flower Oil, Saccharide Isomerate, Sodium Lauroyl Oat Amino Acids, Citrus Aurantium Amara Peel Oil, Citrus Paradisi Peel Oil, Hexylene Glycol, Spent Grain Wax, Caprylic/Capric Triglyceride, Citrus Aurantium Dulcis Peel Oil, Citrus Limon Peel Oil, Tetrasodium EDTA, PPG-5-Ceteth-20, Citric Acid, Phenoxyethanol, Limonene, Linalool, Eugenol, Geraniol, Citral',
  },
  {
    name: 'Low pH Good Morning Gel Cleanser',
    brand: "COSRX",
    category: 'cleanser',
    inci: 'Aqua, Cocamidopropyl Betaine, Sodium Lauroyl Methyl Isethionate, Butylene Glycol, 1,2-Hexanediol, Citrus Aurantium Dulcis Peel Oil, Citric Acid, Ethylhexylglycerin, Glycerin, Lauric Acid, Melaleuca Alternifolia Leaf Oil, Pelargonium Graveolens Flower Oil, Royal Jelly Extract, Saccharomyces Ferment, Sodium Chloride, Sodium Methyl Isethionate, Styrax Japonicus Branch/Fruit/Leaf Extract, Tetrasodium EDTA',
  },
  {
    name: 'Salicylic Acid Cleanser',
    brand: 'The Inkey List',
    category: 'cleanser',
    inci: 'Aqua, Propanediol, Glycerin, Sodium Methyl Cocoyl Taurate, Cocamidopropyl Betaine, Salicylic Acid, Coco-Glucoside, Glyceryl Oleate, Avena Sativa Kernel Oil, Allantoin, Glycol Distearate, Phenoxyethanol, Polyquaternium-10, Sodium Chloride, Sodium Hydroxide, Citric Acid',
  },
  {
    name: 'Bioderma Sensibio H2O',
    brand: 'Bioderma',
    category: 'cleanser',
    inci: 'Aqua, Peg-6 Caprylic/Capric Glycerides, Cucumis Sativus Fruit Extract, Mannitol, Xylitol, Rhamnose, Fructooligosaccharides, Propylene Glycol, Disodium Edta, Cetrimonium Bromide',
  },
  {
    name: 'Fresh Soy Face Cleanser',
    brand: 'Fresh',
    category: 'cleanser',
    inci: 'Aqua, Coco-Glucoside, Glycerin, Butylene Glycol, Stearic Acid, Glycine Soja Oil, Glycine Soja Seed Extract, Helianthus Annuus Seed Oil, Borago Officinalis Seed Oil, Aloe Barbadensis Leaf Juice, Cucumis Sativus Fruit Extract, Rosa Damascena Flower Water, Panax Ginseng Root Extract, Tocopherol, Ascorbyl Palmitate, Retinyl Palmitate, Peg-7 Glyceryl Cocoate, Xanthan Gum, Glyceryl Oleate, Coconut Alcohol, Polyglyceryl-4 Caprate, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Parfum, Caprylyl Glycol, Hexylene Glycol, Disodium EDTA, Phenoxyethanol, Limonene, Linalool, Citronellol, Geraniol',
  },
  {
    name: 'Oil to Foam Total Cleansing',
    brand: 'Shiseido',
    category: 'cleanser',
    inci: 'Aqua, Sodium Laureth Sulfate, Glycerin, Cocamidopropyl Betaine, Peg-8, Propylene Glycol, Sodium Cocoamphoacetate, Sodium Chloride, Phenoxyethanol, Citric Acid, Polyquaternium-10, Trisodium EDTA, Sodium Benzoate, Methylparaben, Ethylparaben, Butylparaben',
  },
  {
    name: 'Glycolic Renewal Cleanser',
    brand: 'SkinCeuticals',
    category: 'cleanser',
    inci: 'Aqua, Cocamidopropyl Betaine, Propylene Glycol, Peg-55 Propylene Glycol Oleate, Peg-7 Glyceryl Cocoate, Glycolic Acid, Phenoxyethanol, Disodium Cocoamphodiacetate, Sodium Hydroxide, Polyquaternium-10, Propylparaben, Methylparaben, Sodium Chloride',
  },
  {
    name: 'Micellar Cleansing Water',
    brand: 'Garnier',
    category: 'cleanser',
    inci: 'Aqua, Hexylene Glycol, Glycerin, Disodium Cocoamphodiacetate, Disodium EDTA, Poloxamer 184, Polyaminopropyl Biguanide',
  },
];

// ═══════════════════════════════════════════════════════════════
//  SERUMS (20 products)
// ═══════════════════════════════════════════════════════════════

const serums: CorpusProduct[] = [
  {
    name: 'Niacinamide 10% + Zinc 1%',
    brand: 'The Ordinary',
    category: 'serum',
    inci: 'Aqua, Niacinamide, Pentylene Glycol, Zinc PCA, Dimethyl Isosorbide, Tamarindus Indica Seed Gum, Xanthan Gum, Isoceteth-20, Ethoxydiglycol, Phenoxyethanol, Chlorphenesin',
  },
  {
    name: 'Buffet',
    brand: 'The Ordinary',
    category: 'serum',
    inci: 'Aqua, Glycerin, Lactococcus Ferment Lysate, Acetyl Hexapeptide-8, Pentapeptide-18, Palmitoyl Tripeptide-1, Palmitoyl Tetrapeptide-7, Palmitoyl Tripeptide-38, Dipeptide Diaminobutyroyl Benzylamide Diacetate, Acetylarginyltryptophyl Diphenylglycine, Sodium Hyaluronate Crosspolymer, Sodium Hyaluronate, Allantoin, Glycine, Alanine, Serine, Valine, Isoleucine, Proline, Threonine, Histidine, Phenylalanine, Arginine, Aspartic Acid, Trehalose, Propyl Gallate, Gallyl Glucoside, Heptyl Glucoside, Xanthan Gum, Hydroxyethylcellulose, Polysorbate 20, Ppg-26-Buteth-26, Peg-40 Hydrogenated Castor Oil, Phenoxyethanol, Ethylhexylglycerin, Citric Acid, Sodium Hydroxide, Caprylyl Glycol, Chlorphenesin',
  },
  {
    name: 'Hyaluronic Acid 2% + B5',
    brand: 'The Ordinary',
    category: 'serum',
    inci: 'Aqua, Sodium Hyaluronate, Pentylene Glycol, Propanediol, Sodium Hyaluronate Crosspolymer, Panthenol, Ahnfeltia Concinna Extract, Glycerin, Trisodium Ethylenediamine Disuccinate, Citric Acid, Isoceteth-20, Ethoxydiglycol, Ethylhexylglycerin, Hexylene Glycol, Phenoxyethanol, Caprylyl Glycol',
  },
  {
    name: 'Vitamin C Suspension 23% + HA Spheres',
    brand: 'The Ordinary',
    category: 'serum',
    inci: 'Ascorbic Acid, Squalane, Isodecyl Neopentanoate, Isononyl Isononanoate, Coconut Alkanes, Ethylene/Propylene/Styrene Copolymer, Ethylhexyl Palmitate, Silica Dimethyl Silylate, Sodium Hyaluronate, Glucomannan, Coco-Caprylate/Caprate, Isohexadecane, Polysilicone-11, Triethoxycaprylylsilane, Phenoxyethanol',
  },
  {
    name: 'Retinol 0.5% in Squalane',
    brand: 'The Ordinary',
    category: 'serum',
    inci: 'Squalane, Caprylic/Capric Triglyceride, Retinol, Simmondsia Chinensis Seed Oil, Solanum Lycopersicum Seed Oil, BHT, Hydroxymethoxyphenyl Decanone',
  },
  {
    name: 'AHA 30% + BHA 2% Peeling Solution',
    brand: 'The Ordinary',
    category: 'serum',
    inci: 'Glycolic Acid, Aqua, Aloe Barbadensis Leaf Water, Sodium Hydroxide, Daucus Carota Sativa Extract, Propanediol, Cocamidopropyl Dimethylamine, Salicylic Acid, Lactic Acid, Tartaric Acid, Citric Acid, Panthenol, Sodium Hyaluronate Crosspolymer, Tasmannia Lanceolata Fruit/Leaf Extract, Glycerin, Pentylene Glycol, Xanthan Gum, Sclerotium Gum, Trisodium Ethylenediamine Disuccinate, Potassium Sorbate, Sodium Benzoate, Ethylhexylglycerin, Phenoxyethanol, Caprylyl Glycol',
  },
  {
    name: 'Alpha Arbutin 2% + HA',
    brand: 'The Ordinary',
    category: 'serum',
    inci: 'Aqua, Alpha-Arbutin, Polyacrylate Crosspolymer-6, Hydrolyzed Sodium Hyaluronate, Propanediol, Ppg-26-Buteth-26, Peg-40 Hydrogenated Castor Oil, Lactic Acid, Trisodium Ethylenediamine Disuccinate, Ethoxydiglycol, Phenoxyethanol, Chlorphenesin',
  },
  {
    name: 'C E Ferulic',
    brand: 'SkinCeuticals',
    category: 'serum',
    inci: 'Aqua, Ethoxydiglycol, L-Ascorbic Acid, Glycerin, Propylene Glycol, Laureth-23, Phenoxyethanol, Tocopherol, Panthenol, Triethanolamine, Ferulic Acid, Sodium Hyaluronate',
  },
  {
    name: 'Hydrating B5 Gel',
    brand: 'SkinCeuticals',
    category: 'serum',
    inci: 'Aqua, Sodium Hyaluronate, Panthenol, Phenoxyethanol, Calcium Pantothenate, Disodium Edta, Ethylhexylglycerin, Hydrolyzed Hyaluronic Acid, Sodium Hyaluronate Crosspolymer',
  },
  {
    name: 'Advanced Night Repair',
    brand: 'Estée Lauder',
    category: 'serum',
    inci: 'Aqua, Bifida Ferment Lysate, Peg-8, Propanediol, Bis-Peg-18 Methyl Ether Dimethyl Silane, Methyl Gluceth-20, Glycerin, Trehalose, Lactobacillus Ferment, Betaine, Peg-75, Tripeptide-32, Sodium Rna, Cola Acuminata Seed Extract, Hydrolyzed Algin, Silybum Marianum Fruit Extract, Pantethine, Caffeine, Sodium Hyaluronate, Anthemis Nobilis Flower Extract, Lactobacillus Ferment Lysate, Camellia Sinensis Leaf Extract, Yeast Extract, Hydrolyzed Wheat Protein, Hydrolyzed Soy Protein, Plankton Extract, Chamomilla Recutita Flower Extract, Tocopheryl Acetate, Isopropyl Jojobate, Jojoba Alcohol, Jojoba Esters, Cetyl Alcohol, Glyceryl Polymethacrylate, Butylene Glycol, Caprylyl Glycol, Carbomer, Polysorbate 20, Citric Acid, Potassium Sorbate, Sodium Benzoate, Hexylene Glycol, Xanthan Gum, Disodium Edta, Phenoxyethanol, Yellow 6, Red 4, Ci 19140, Ci 14700',
  },
  {
    name: 'Genifique Youth Activating Serum',
    brand: 'Lancôme',
    category: 'serum',
    inci: 'Aqua, Bifida Ferment Lysate, Glycerin, Alcohol Denat., Dimethicone, Hydroxyethylpiperazine Ethane Sulfonic Acid, Ascorbyl Glucoside, Sodium Hyaluronate, Sodium Hydroxide, Sodium Benzoate, Phenoxyethanol, Adenosine, Faex Extract, Peg-20 Methyl Glucose Sesquistearate, Peg-60 Hydrogenated Castor Oil, Salicyloyl Phytosphingosine, Polyacrylamide, Ammonium Polyacryldimethyltauramide, Limonene, Mannose, Xanthan Gum, C13-14 Isoparaffin, Caprylyl Glycol, Disodium Edta, Octyldodecanol, Citric Acid, Laureth-7, Fragrance',
  },
  {
    name: 'Power 10 Formula VC Effector',
    brand: "It's Skin",
    category: 'serum',
    inci: 'Aqua, Butylene Glycol, Glycerin, Polyglutamic Acid, Ascorbyl Tetraisopalmitate, Carbomer, Ethylhexylglycerin, Peg-60 Hydrogenated Castor Oil, Triethanolamine, Disodium Edta, Dipotassium Glycyrrhizate, Parfum, Camellia Sinensis Leaf Extract, Centella Asiatica Extract, Hamamelis Virginiana Extract, Beta-Glucan, Portulaca Oleracea Extract, Hydroxyethylcellulose, Sodium Hyaluronate, Phenoxyethanol',
  },
  {
    name: 'Good Genes All-In-One Lactic Acid Treatment',
    brand: 'Sunday Riley',
    category: 'serum',
    inci: 'Aqua, Caprylic/Capric Triglyceride, Lactic Acid, Butylene Glycol, Squalane, Cyclopentasiloxane, Dimethicone, Glyceryl Stearate, Stearic Acid, Cetearyl Alcohol, Opuntia Tuna Fruit Extract, Cetyl Alcohol, Triethanolamine, Phenoxyethanol, Steareth-10, Steareth-2, Caprylyl Glycol, Chlorphenesin, Cyamopsis Tetragonoloba Gum, Xanthan Gum, Ethylhexylglycerin, Hexylene Glycol, Laureth-23, Laureth-4, Disodium Edta, Sodium Hyaluronate, Salicylic Acid, Glycyrrhiza Glabra Root Extract, Citrus Aurantium Bergamia Fruit Oil, Prunus Amygdalus Dulcis Oil, Algae Extract, Arnica Montana Flower Extract, Peg-75 Stearate, Ceteth-20, Steareth-20, Ceramide Ng, Leuconostoc/Radish Root Ferment Filtrate, Citral, Limonene, Linalool',
  },
  {
    name: 'Advanced Snail 96 Mucin Power Essence',
    brand: "COSRX",
    category: 'serum',
    inci: 'Snail Secretion Filtrate, Betaine, Butylene Glycol, 1,2-Hexanediol, Sodium Polyacrylate, Phenoxyethanol, Sodium Hyaluronate, Allantoin, Ethyl Hexanediol, Carbomer, Panthenol, Arginine',
  },
  {
    name: 'Blemish + Age Defense',
    brand: 'SkinCeuticals',
    category: 'serum',
    inci: 'Aqua, Methylpropanediol, Alcohol Denat., Salicylic Acid, Peg-8, Dioic Acid, Capryloyl Salicylic Acid, Citric Acid, Sodium Hydroxide, Sodium Polyacrylate, Xanthan Gum, Disodium Edta',
  },
  {
    name: 'Discoloration Defense',
    brand: 'SkinCeuticals',
    category: 'serum',
    inci: 'Aqua, Hydroxyphenoxy Propionic Acid, Niacinamide, Tranexamic Acid, Hydroxyethyl Piperazine Ethane Sulfonic Acid, Kojic Acid, Glycerin, Propylene Glycol, Phenoxyethanol, Chlorphenesin, Sodium Hydroxide, Citric Acid',
  },
  {
    name: 'Skin Perfecting 2% BHA Liquid Exfoliant',
    brand: "Paula's Choice",
    category: 'serum',
    inci: 'Aqua, Methylpropanediol, Butylene Glycol, Salicylic Acid, Polysorbate 20, Sodium Hydroxide, Camellia Oleifera Leaf Extract, Sodium Hyaluronate, Tetrasodium EDTA, Phenoxyethanol',
  },
  {
    name: 'Clinical 1% Retinol Treatment',
    brand: "Paula's Choice",
    category: 'serum',
    inci: 'Cyclopentasiloxane, Dimethicone Crosspolymer, Neopentyl Glycol Diheptanoate, Dicaprylyl Ether, Retinol, Phenoxyethanol, Caprylic/Capric Triglyceride, Arctium Lappa Root Extract, Bisabolol, Citrullus Lanatus Fruit Extract, Stearyl Glycyrrhetinate, Brassica Campestris Sterols, Tetrahexyldecyl Ascorbate, Olea Europaea Fruit Oil, Tocopherol, Ceramide NP, Ceramide NS, Ceramide AP, Ceramide EOP, Ceramide EOS',
  },
  {
    name: '10% Niacinamide Booster',
    brand: "Paula's Choice",
    category: 'serum',
    inci: 'Aqua, Niacinamide, Acetyl Glucosamine, Ascorbyl Glucoside, Butylene Glycol, Phospholipids, Sodium Hyaluronate, Allantoin, Boerhavia Diffusa Root Extract, Glycerin, Dipotassium Glycyrrhizate, Hydrogenated Lecithin, Caprylic/Capric Triglyceride, Xanthan Gum, Disodium Edta, Ethylhexylglycerin, Phenoxyethanol',
  },
  {
    name: 'RESIST Omega+ Complex',
    brand: "Paula's Choice",
    category: 'serum',
    inci: 'Water, Glycerin, Diheptyl Succinate, Caprylic/Capric Triglyceride, Ceramide NP, Squalane, Linoleic Acid, Linolenic Acid, Tocopherol, Orchis Mascula Flower Extract, Cucumis Melo Fruit Extract, Oenothera Biennis Oil, Olea Europaea Fruit Oil, Simmondsia Chinensis Seed Oil, Vaccinium Macrocarpon Seed Oil, Rubus Idaeus Seed Oil, Limnanthes Alba Seed Oil, Salvia Hispanica Seed Oil, Adansonia Digitata Oil, Borago Officinalis Seed Oil, Rosa Canina Seed Oil, Ceramide AP, Ceramide EOP, Cholesterol, Phytosphingosine, Ceramide NS, Caprooyl Phytosphingosine, Caprooyl Sphingosine, Bisabolol, Beta-Glucan, Allantoin, Dipotassium Glycyrrhizate, Tetrapeptide-14, Panthenol, Mannitol, Sodium Citrate, Caprylyl Glycol, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Xanthan Gum, Trisodium Ethylenediamine Disuccinate, Hexylene Glycol, Phenoxyethanol, Ethylhexylglycerin',
  },
];

// ═══════════════════════════════════════════════════════════════
//  MOISTURIZERS (15 products)
// ═══════════════════════════════════════════════════════════════

const moisturizers: CorpusProduct[] = [
  {
    name: 'Moisturizing Cream',
    brand: 'CeraVe',
    category: 'moisturizer',
    inci: 'Aqua, Glycerin, Cetearyl Alcohol, Caprylic/Capric Triglyceride, Cetyl Alcohol, Ceteareth-20, Petrolatum, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Sodium Hyaluronate, Sodium Lauroyl Lactylate, Cholesterol, Phenoxyethanol, Disodium EDTA, Dipotassium Phosphate, Tocopherol, Phytosphingosine, Xanthan Gum, Ethylhexylglycerin',
  },
  {
    name: 'PM Facial Moisturizing Lotion',
    brand: 'CeraVe',
    category: 'moisturizer',
    inci: 'Aqua, Glycerin, Caprylic/Capric Triglyceride, Niacinamide, Cetearyl Alcohol, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Dimethicone, Sodium Hyaluronate, Sodium Lauroyl Lactylate, Cholesterol, Phenoxyethanol, Disodium EDTA, Dipotassium Phosphate, Tocopherol, Phytosphingosine, Ethylhexylglycerin, Xanthan Gum',
  },
  {
    name: 'Double Repair Face Moisturizer',
    brand: 'La Roche-Posay',
    category: 'moisturizer',
    inci: 'Aqua, Glycerin, Dimethicone, Hydrogenated Polyisobutene, Niacinamide, Isopropyl Myristate, Cetyl Alcohol, Aluminum Starch Octenylsuccinate, Glyceryl Stearate, Pentylene Glycol, Styrene/Acrylates Copolymer, PEG-100 Stearate, Stearyl Alcohol, Myristyl Myristate, Sorbitan Tristearate, Dimethicone/Vinyl Dimethicone Crosspolymer, Steareth-10, Myristyl Alcohol, Sodium Benzoate, Phenoxyethanol, Poloxamer 338, Steareth-100, Disodium EDTA, Caprylyl Glycol, Xanthan Gum, Mannose, Tocopherol, Pentaerythrityl Tetra-Di-T-Butyl Hydroxyhydrocinnamate, Sodium Hyaluronate',
  },
  {
    name: 'Toleriane Double Repair Matte Moisturizer',
    brand: 'La Roche-Posay',
    category: 'moisturizer',
    inci: 'Aqua, Glycerin, Dimethicone, Hydrogenated Polyisobutene, Niacinamide, Isopropyl Lauroyl Sarcosinate, Aluminium Starch Octenylsuccinate, Sorbitan Stearate, Cetyl Alcohol, Dimethicone/Vinyl Dimethicone Crosspolymer, Pentylene Glycol, Isohexadecane, Myristyl Myristate, Glyceryl Stearate, PEG-100 Stearate, Stearic Acid, Stearyl Alcohol, Acrylamide/Sodium Acryloyldimethyltaurate Copolymer, Caprylyl Glycol, Citric Acid, Polysorbate 80, Isohexadecane, Sodium Hydroxide, Myristyl Alcohol, Disodium EDTA',
  },
  {
    name: 'Moisture Surge 100H Auto-Replenishing Hydrator',
    brand: 'Clinique',
    category: 'moisturizer',
    inci: 'Aqua, Glycerin, Cetyl Dimethicone, Dimethicone, Butylene Glycol, Cetearyl Alcohol, Sucrose, Squalane, Hypnea Musciformis Extract, Aloe Barbadensis Leaf Water, Trehalose, Palmitoyl Hexapeptide-12, Sorbitol, Sorbitan Stearate, Peg-40 Stearate, Cetyl Alcohol, Panthenol, Hydrolyzed Rice Extract, Glyceryl Stearate, Algae Extract, Caffeine, Acetyl Glucosamine, Saccharomyces Lysate Extract, Sodium Hyaluronate, Tocopheryl Acetate, Isohexadecane, Polysilicone-11, Peg-100 Stearate, Polysorbate 40, Ammonium Acryloyldimethyltaurate/VP Copolymer, Caprylyl Glycol, Tromethamine, Citric Acid, Disodium Edta, Phenoxyethanol, Potassium Sorbate, Yellow 5, Red 33, Ci 19140, Ci 17200',
  },
  {
    name: 'Ultra Facial Cream',
    brand: "Kiehl's",
    category: 'moisturizer',
    inci: 'Aqua, Glycerin, Cyclohexasiloxane, Squalane, Bis-Peg-18 Methyl Ether Dimethyl Silane, Cetyl Alcohol, Glyceryl Stearate, Alcohol Denat., Peg-100 Stearate, Dimethicone, Cetyl Palmitate, Stearic Acid, Palmitic Acid, Carbomer, Silica, Caprylyl Glycol, Ammonium Polyacryloyldimethyl Taurate, Disodium Edta, Tocopherol, Pseudoalteromonas Ferment Extract, Glycine Soja Oil, Phenoxyethanol, Sodium Hydroxide, Hydroxypalmitoyl Sphinganine, Myristyl Alcohol, Adansonia Digitata Seed Oil, Arginine, Citric Acid, Persea Gratissima Oil, Stearyl Alcohol, Myristic Acid, Avocado Oil, Ceramide NP',
  },
  {
    name: 'Protini Polypeptide Cream',
    brand: 'Drunk Elephant',
    category: 'moisturizer',
    inci: 'Aqua, Dicaprylyl Carbonate, Glycerin, Cetearyl Alcohol, Cetearyl Olivate, Sorbitan Olivate, Sclerocarya Birrea Seed Oil, Bacillus/Soybean/ Folic Acid Ferment Extract, Nymphaea Alba Root Extract, sh-Oligopeptide-1, sh-Oligopeptide-2, sh-Polypeptide-1, sh-Polypeptide-9, sh-Polypeptide-11, Copper Palmitoyl Heptapeptide-14, Heptapeptide-15 Palmitate, Palmitoyl Tetrapeptide-7, Palmitoyl Tripeptide-1, Alanine, Arginine, Aspartic Acid, Glycine, Histidine, Isoleucine, Leucine, Lysine, Methionine, Phenylalanine, Proline, Serine, Threonine, Valine, Acetyl Glutamine, Coconut Alkanes, Coco-Caprylate/Caprate, Sodium Hyaluronate, Asparagopsis Armata Extract, Madecassoside, Magnesium Chloride, Ascorbyl Palmitate, Tocopherol, Citric Acid, Phenoxyethanol, Sodium Hydroxide, Ethylhexylglycerin, Carbomer',
  },
  {
    name: 'Lala Retro Whipped Cream',
    brand: 'Drunk Elephant',
    category: 'moisturizer',
    inci: 'Aqua, Glycerin, Stearic Acid, Isomalt, Coconut Alkanes, Glyceryl Stearate, Cetearyl Alcohol, Caprylic/Capric Triglyceride, Pentylene Glycol, Ceteareth-20, Ceramide AP, Ceramide EOP, Ceramide NP, Phospholipids, Sodium Hyaluronate Crosspolymer, Sodium Hyaluronate, Asparagopsis Armata Extract, Citrullus Lanatus Fruit Extract, Haematococcus Pluvialis Extract, Xanthan Gum, Cholesterol, Phytosphingosine, Sucrose, Ceramide EOS, Sodium Lauroyl Lactylate, Phenoxyethanol, Hydroxyethyl Acrylate/Sodium Acryloyldimethyl Taurate Copolymer, Ethylhexylglycerin, Polysorbate 60, Cetyl Alcohol, Sorbitan Isostearate, Sodium Benzoate, Sodium Citrate, Citric Acid, Caprylyl Glycol',
  },
  {
    name: 'Oil-Free Moisturizer',
    brand: 'Neutrogena',
    category: 'moisturizer',
    inci: 'Aqua, Glycerin, Methyl Gluceth-20, Glyceryl Stearate, Dimethicone, Tocopheryl Acetate, Stearic Acid, Panthenol, Bisabolol, Ethylhexylglycerin, Caprylyl Glycol, Aminomethyl Propanol, Xanthan Gum, Carbomer, Sodium Polyacrylate, Phenoxyethanol, Propylparaben, Methylparaben, Ethylparaben, Butylparaben, Isobutylparaben',
  },
  {
    name: 'Hydro Boost Gel-Cream',
    brand: 'Neutrogena',
    category: 'moisturizer',
    inci: 'Aqua, Dimethicone, Glycerin, Cetearyl Olivate, Polyacrylamide, Sorbitan Olivate, Phenoxyethanol, Dimethicone/Vinyl Dimethicone Crosspolymer, Synthetic Beeswax, C13-14 Isoparaffin, Dimethiconol, Dimethicone Crosspolymer, Chlorphenesin, Laureth-7, Carbomer, Sodium Hyaluronate, Ethylhexylglycerin, Sodium Hydroxide, C12-14 Pareth-12, Tocopherol',
  },
  {
    name: 'Daily Moisturizing Lotion',
    brand: 'Aveeno',
    category: 'moisturizer',
    inci: 'Dimethicone, Aqua, Glycerin, Cetearyl Alcohol, Avena Sativa Kernel Flour, Avena Sativa Kernel Extract, Avena Sativa Kernel Oil, Caprylyl Glycol, Ceramide NP, Cetyl Alcohol, Phenoxyethanol, Sodium Cetearyl Sulfate, Sodium Chloride',
  },
  {
    name: 'Barrier Repair Moisturizer',
    brand: 'Vanicream',
    category: 'moisturizer',
    inci: 'Purified Water, White Petrolatum, Cetearyl Alcohol, Ceteareth-20, Sorbitol Solution, Propylene Glycol, Simethicone, Glyceryl Stearate, Polyethylene Glycol Monostearate, Sorbitan Stearate',
  },
  {
    name: 'Urea Repair Plus 5% Urea',
    brand: 'Eucerin',
    category: 'moisturizer',
    inci: 'Aqua, Urea, Glycerin, Cetyl Palmitate, Octyldodecanol, Caprylic/Capric Triglyceride, Pentylene Glycol, Sodium Lactate, Hydrogenated Coco-Glycerides, Arginine HCL, Dimethicone, Glyceryl Stearate, Sodium PCA, Lactic Acid, Cetearyl Alcohol, Ceramide NP, Cholesterol, Carnitine, Ceramide AP, Ascorbyl Palmitate, Citric Acid, Sodium Cetearyl Sulfate, Sodium Chloride, Tocopherol',
  },
  {
    name: 'Skin Recovery Replenishing Moisturizer',
    brand: "Paula's Choice",
    category: 'moisturizer',
    inci: 'Water, Cetyl Alcohol, Cyclopentasiloxane, Dimethicone, Glycerin, Ethylhexyl Stearate, Butylene Glycol, Glyceryl Stearate, PEG-100 Stearate, Sodium Hyaluronate, Ceramide NP, Ceramide AP, Ceramide EOP, Phytosphingosine, Cholesterol, Tocopherol, Tocopheryl Acetate, Squalane, Oenothera Biennis Oil, Vitis Vinifera Seed Oil, Borago Officinalis Seed Oil, Ceramide NS, Sodium PCA, Hexylene Glycol, Sodium Lauroyl Lactylate, Caprylyl Glycol, Phenoxyethanol, Disodium EDTA, Ethylhexylglycerin, Carbomer, Xanthan Gum, Sodium Hydroxide',
  },
  {
    name: 'Watermelon Glow Pink Juice Moisturizer',
    brand: 'Glow Recipe',
    category: 'moisturizer',
    inci: 'Aqua, Propanediol, Citrullus Lanatus Fruit Extract, Sodium Hyaluronate, Oryza Sativa Germ Extract, Avena Sativa Kernel Extract, Selaginella Lepidophylla Extract, Tamarindus Indica Seed Polysaccharide, Musa Sapientum Flower Extract, Sodium PCA, Sodium Lactate, Arginine, Aspartic Acid, PCA, Glycine, Alanine, Serine, Valine, Isoleucine, Proline, Threonine, Histidine, Phenylalanine, Oryza Sativa Germ Oil, Tocopheryl Acetate, Cetearyl Olivate, Sorbitan Olivate, Silica, Zea Mays Starch, Xanthan Gum, Caprylyl Glycol, Phenoxyethanol, Citric Acid, Trisodium Ethylenediamine Disuccinate, Parfum, Benzyl Benzoate, Benzyl Salicylate, Hexyl Cinnamal, Limonene, Linalool, Ci 14700, Ci 17200',
  },
];

// ═══════════════════════════════════════════════════════════════
//  SUNSCREENS (12 products)
// ═══════════════════════════════════════════════════════════════

const sunscreens: CorpusProduct[] = [
  {
    name: 'Anthelios XL Ultra-Light Fluid SPF 50+',
    brand: 'La Roche-Posay',
    category: 'sunscreen',
    inci: 'Aqua, Diisopropyl Sebacate, Ethylhexyl Methoxycinnamate, Homosalate, Ethylhexyl Triazone, Drometrizole Trisiloxane, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Butyl Methoxydibenzoylmethane, Glycerin, Pentylene Glycol, Styrene/Acrylates Copolymer, Silica, Propylene Glycol, Caprylic/Capric Triglyceride, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Tocopherol, Triethanolamine, Disodium EDTA',
  },
  {
    name: 'Anthelios Mineral SPF 50',
    brand: 'La Roche-Posay',
    category: 'sunscreen',
    inci: 'Titanium Dioxide, Aqua, Glycerin, C12-15 Alkyl Benzoate, Dimethicone, Isododecane, Styrene/Acrylates Copolymer, Pentylene Glycol, Butyloctyl Salicylate, Polymethylsilsesquioxane, Polyglyceryl-3 Polyricinoleate, Dimethicone/Peg-10/15 Crosspolymer, Aluminum Hydroxide, Sodium Chloride, Phenoxyethanol, Disodium Stearoyl Glutamate, Silica, PEG-9 Polydimethylsiloxyethyl Dimethicone, Caprylyl Glycol, Disodium EDTA, Disteardimonium Hectorite',
  },
  {
    name: 'UV Clear SPF 46',
    brand: 'EltaMD',
    category: 'sunscreen',
    inci: 'Zinc Oxide, Aqua, Cyclopentasiloxane, Niacinamide, Octyldodecyl Neopentanoate, Butylene Glycol, Hydroxyethyl Acrylate/Sodium Acryloyldimethyl Taurate Copolymer, Polyisobutene, Peg-7 Trimethylolpropane Coconut Ether, Sodium Hyaluronate, Tocopheryl Acetate, Lactic Acid, Oleth-3 Phosphate, Phenoxyethanol, Isopropyl Palmitate, Ethylhexylglycerin, Polyether-1, Triethoxycaprylylsilane, Stearic Acid, Iodopropynyl Butylcarbamate',
  },
  {
    name: 'UV Daily SPF 40',
    brand: 'EltaMD',
    category: 'sunscreen',
    inci: 'Zinc Oxide, Octinoxate, Aqua, Cyclopentasiloxane, Niacinamide, Lauryl Peg-9 Polymethylsiloxyethyl Dimethicone, Butylene Glycol, Dimethicone, Sodium Chloride, Triethoxycaprylylsilane, Peg/PPG-18/18 Dimethicone, Phenoxyethanol, Caprylyl Glycol, Isopropyl Palmitate, Ethylhexylglycerin, Hexylene Glycol, Tocopheryl Acetate, Disodium Edta, Sodium Hyaluronate, Ascorbyl Palmitate',
  },
  {
    name: 'Unseen Sunscreen SPF 40',
    brand: 'Supergoop!',
    category: 'sunscreen',
    inci: 'Avobenzone, Homosalate, Octisalate, Octocrylene, Red Algae, Frankincense, Meadowfoam Seed, Isododecane, Dimethicone Crosspolymer, Dimethicone/Bis-Isobutyl PPG-20 Crosspolymer, Polymethylsilsesquioxane, Isohexadecane, Dicaprylyl Carbonate, Meadowfoam Estolide, Caprylic/Capric Triglyceride, Butyloctyl Salicylate, Polyester-8, Diethylhexyl Syringylidenemalonate, Tocopherol, Silica',
  },
  {
    name: 'Daily UV Defense Sunscreen SPF 36',
    brand: 'Innisfree',
    category: 'sunscreen',
    inci: 'Aqua, Homosalate, Butylene Glycol, Alcohol, Ethylhexyl Salicylate, Butyloctyl Salicylate, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Dibutyl Adipate, Niacinamide, Polymethylsilsesquioxane, Polysilicone-15, Silica, Caprylyl Methicone, Sodium Acrylates Crosspolymer-2, Panthenol, Sodium Hyaluronate, Camellia Sinensis Leaf Extract, Centella Asiatica Extract, Opuntia Coccinellifera Fruit Extract, Citrus Unshiu Peel Extract, Orchid Extract, Camellia Japonica Leaf Extract, Tocopherol, Polymethyl Methacrylate, Cetearyl Olivate, Sorbitan Olivate, Glyceryl Stearate, PEG-100 Stearate, Potassium Cetyl Phosphate, Polyacrylate Crosspolymer-6, Cetearyl Alcohol, Glycerin, Xanthan Gum, Ammonium Polyacryloyldimethyltauramide, Disodium EDTA, Phenoxyethanol, Fragrance',
  },
  {
    name: 'Anessa Perfect UV Sunscreen Skincare Milk SPF 50+',
    brand: 'Shiseido',
    category: 'sunscreen',
    inci: 'Zinc Oxide, Ethylhexyl Methoxycinnamate, Cyclopentasiloxane, Water, Methyl Methacrylate Crosspolymer, Alcohol, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Lauryl Methacrylate/Sodium Methacrylate Crosspolymer, C12-15 Alkyl Benzoate, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Diisopropyl Sebacate, Octocrylene, Xylitol, Dextrin Palmitate, Hydrogenated Polydecene, Silica, Glycerin, Nylon-12, Agar, Isodecyl Neopentanoate, Vinyl Dimethicone/Methicone Silsesquioxane Crosspolymer, Polysilicone-9, Sodium Chloride, Trimethylsiloxysilicate, Butylene Glycol, Dipotassium Glycyrrhizate, Glyceryl Stearate, Peg-9 Polydimethylsiloxyethyl Dimethicone, Disteardimonium Hectorite, Aluminum Hydroxide, Stearic Acid, Ethylhexyl Triazone, Hydrogen Dimethicone, Tocopherol, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Trisodium EDTA, BHT, Sodium Hydroxide',
  },
  {
    name: 'Mineral Sunscreen Fluid SPF 30',
    brand: 'The Ordinary',
    category: 'sunscreen',
    inci: 'Aqua, Isoamyl Laurate, Coco-Caprylate/Caprate, Zinc Oxide, Titanium Dioxide, Caprylic/Capric Triglyceride, Isododecane, Polyglyceryl-3 Polyricinoleate, Silica, Propanediol, Arginine, Aluminum Hydroxide, Glyceryl Caprylate, Polyglyceryl-3 Diisostearate, Polyhydroxystearic Acid, Polyglyceryl-3 Polyhydroxystearate, Jojoba Esters, Squalane, Tocopherol, Stearic Acid, Phenethyl Alcohol, Triethoxycaprylylsilane, Caprylyl Glycol, Ethylhexylglycerin, Alumina',
  },
  {
    name: 'Mineral Sunscreen SPF 50',
    brand: 'CeraVe',
    category: 'sunscreen',
    inci: 'Titanium Dioxide, Zinc Oxide, Water, C12-15 Alkyl Benzoate, Isohexadecane, Isononyl Isononanoate, Dicaprylyl Ether, Peg-30 Dipolyhydroxystearate, Aluminum Starch Octenylsuccinate, Polyglyceryl-4 Isostearate, Cetyl Peg/Ppg-10/1 Dimethicone, Hexyl Laurate, Triethoxycaprylylsilane, Glycerin, Cetyl Dimethicone, Caprylic/Capric Triglyceride, Phenoxyethanol, Niacinamide, Sodium Chloride, Iron Oxides, Stearic Acid, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Triethanolamine, Sorbitan Isostearate, Disteardimonium Hectorite, Propylene Carbonate, Polyhydroxystearic Acid, Cetyl Alcohol, Cholesterol, Dipotassium Phosphate, Potassium Phosphate, Tocopherol, Phytosphingosine, Ethylhexylglycerin, Xanthan Gum',
  },
  {
    name: 'Oil-Free Facial Sunscreen SPF 30',
    brand: 'Paula\'s Choice',
    category: 'sunscreen',
    inci: 'Aqua, Homosalate, Butylene Glycol, Ethylhexyl Salicylate, Octocrylene, Silica, Glycerin, Niacinamide, Dimethicone, Avena Sativa Kernel Extract, Tocopherol, Chamomilla Recutita Flower Extract, Vitis Vinifera Seed Extract, Camellia Sinensis Leaf Extract, Peucedanum Ostruthium Leaf Extract, Sodium Hyaluronate, Bisabolol, Allantoin, Squalane, Panthenol, Polysorbate 80, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Sodium Hydroxide, Disodium Edta, Phenoxyethanol, Ethylhexylglycerin',
  },
  {
    name: 'Invisible Shield SPF 30',
    brand: 'Glossier',
    category: 'sunscreen',
    inci: 'Avobenzone, Homosalate, Octisalate, Aqua, Dimethicone, Isododecane, Polymethylsilsesquioxane, Butylene Glycol, Polyester-7, Neopentyl Glycol Diheptanoate, Glycerin, Glyceryl Stearate, PEG-100 Stearate, Cetearyl Alcohol, Pentylene Glycol, Dimethicone/Vinyl Dimethicone Crosspolymer, Coco-Caprylate/Caprate, Phenoxyethanol, Caprylyl Glycol, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Tocopheryl Acetate, Hydrogenated Lecithin, Carbomer, Xanthan Gum, Sodium Hydroxide, Disodium EDTA, Ethylhexylglycerin, Aloe Barbadensis Leaf Juice, Broccoli Extract, Hibiscus Sabdariffa Flower Extract, Beet Root Extract, Babassu Oil, Grape Seed Oil',
  },
  {
    name: 'Blue Lizard Sensitive Mineral Sunscreen SPF 50+',
    brand: 'Blue Lizard',
    category: 'sunscreen',
    inci: 'Zinc Oxide, Titanium Dioxide, Water, C12-15 Alkyl Benzoate, Coco-Caprylate/Caprate, Cyclopentasiloxane, Caprylic/Capric Triglyceride, Polyglyceryl-3 Polyricinoleate, Dimethicone, Glycerin, Magnesium Sulfate, Sorbitan Olivate, Cera Alba, Hydrogenated Castor Oil, Cetyl Dimethicone, Triethoxycaprylylsilane, Aluminum Hydroxide, Stearic Acid, Phenoxyethanol, Ethylhexylglycerin, Tocopherol',
  },
];

// ═══════════════════════════════════════════════════════════════
//  TONERS / ESSENCES (8 products)
// ═══════════════════════════════════════════════════════════════

const toners: CorpusProduct[] = [
  {
    name: 'Facial Treatment Essence (Pitera)',
    brand: 'SK-II',
    category: 'toner',
    inci: 'Galactomyces Ferment Filtrate, Butylene Glycol, Pentylene Glycol, Water, Sodium Benzoate, Methylparaben, Sorbic Acid',
  },
  {
    name: 'Advanced Snail 96 Mucin Power Essence',
    brand: "COSRX",
    category: 'essence',
    inci: 'Snail Secretion Filtrate, Betaine, Butylene Glycol, 1,2-Hexanediol, Sodium Polyacrylate, Phenoxyethanol, Sodium Hyaluronate, Allantoin, Ethyl Hexanediol, Carbomer, Panthenol, Arginine',
  },
  {
    name: 'Supple Preparation Unscented Toner',
    brand: 'Dear, Klairs',
    category: 'toner',
    inci: 'Aqua, Butylene Glycol, Pentylene Glycol, Glycerin, Dimethyl Sulfone, Betaine, Natto Gum, Sodium Hyaluronate, Disodium EDTA, Centella Asiatica Extract, Polygonum Cuspidatum Root Extract, Scutellaria Baicalensis Root Extract, Camellia Sinensis Leaf Extract, Glycyrrhiza Glabra Root Extract, Chamomilla Recutita Flower Extract, Rosmarinus Officinalis Leaf Extract, Caprylyl Glycol, Ethylhexylglycerin, Carbomer, Arginine, Hydroxyethylcellulose, Tocopheryl Acetate',
  },
  {
    name: 'Centella Water Alcohol-Free Toner',
    brand: "COSRX",
    category: 'toner',
    inci: 'Aqua, Centella Asiatica Leaf Water, Butylene Glycol, 1,2-Hexanediol, Betaine, Panthenol, Allantoin, Ethyl Hexanediol, Sodium Hyaluronate',
  },
  {
    name: 'Green Tea Seed Serum',
    brand: 'Innisfree',
    category: 'essence',
    inci: 'Aqua, Propanediol, Alcohol, Glycerin, Betaine, Camellia Sinensis Seed Oil, Camellia Sinensis Seed Extract, Camellia Sinensis Leaf Extract, Citrus Unshiu Peel Extract, Opuntia Coccinellifera Fruit Extract, Orchid Extract, Camellia Japonica Leaf Extract, Sodium Hyaluronate, Panthenol, Jeju Green Tea Extract, Citrus Aurantium Bergamia Fruit Oil, Cetearyl Olivate, Sorbitan Olivate, Carbomer, Tromethamine, Ethylhexylglycerin, Phenoxyethanol',
  },
  {
    name: 'The Rice Toner',
    brand: 'I\'m From',
    category: 'toner',
    inci: 'Oryza Sativa Extract, Aqua, Methylpropanediol, Glycerin, Portulaca Oleracea Extract, Butylene Glycol, Trehalose, Pentylene Glycol, Madecassoside, Panthenol, Sodium Hyaluronate, Xanthan Gum, Ethylhexylglycerin, Phenoxyethanol, Tromethamine',
  },
  {
    name: 'Rose Deep Hydration Facial Toner',
    brand: 'Fresh',
    category: 'toner',
    inci: 'Aqua, Rosa Damascena Flower Water, Angelica Keiskei Extract, Rosa Damascena Flower Oil, Hyaluronic Acid, Sodium Hyaluronate, Cucumis Sativus Fruit Extract, Rosa Damascena Extract, Glycerin, Butylene Glycol, Propanediol, Peg-40 Hydrogenated Castor Oil, Caprylic/Capric Triglyceride, Tocopherol, Ascorbyl Palmitate, Citric Acid, Sodium Citrate, Xanthan Gum, Caprylyl Glycol, Phenoxyethanol, Citronellol, Geraniol',
  },
  {
    name: 'Essence',
    brand: 'Tatcha',
    category: 'essence',
    inci: 'Aqua, Glycerin, Saccharomyces/Camellia Sinensis Leaf/Cladosiphon Okamuranus/Rice Ferment Filtrate, Propanediol, Sodium Lactate, Methyl Gluceth-20, Hydroxyethylcellulose, Panthenol, Betaine, Sodium Hyaluronate, Origanum Majorana Leaf Extract, Disodium Edta, Ethylhexylglycerin, Phenoxyethanol',
  },
];

// ═══════════════════════════════════════════════════════════════
//  EXFOLIANTS / MASKS (10 products)
// ═══════════════════════════════════════════════════════════════

const exfoliantsAndMasks: CorpusProduct[] = [
  {
    name: 'Salicylic Acid 2% Masque',
    brand: 'The Ordinary',
    category: 'mask',
    inci: 'Solum Fullonum, Aqua, Glycerin, Salicylic Acid, Xanthan Gum, Chondrus Crispus Extract, Sclerotium Gum, Lecithin, Pullulan, Silica, Soy Isoflavones, Disodium Edta, Phenoxyethanol, Chlorphenesin',
  },
  {
    name: 'Azelaic Acid Suspension 10%',
    brand: 'The Ordinary',
    category: 'exfoliant',
    inci: 'Aqua, Isodecyl Neopentanoate, Dimethicone, Azelaic Acid, Dimethicone/Bis-Isobutyl PPG-20 Crosspolymer, Dimethyl Isosorbide, Hydrolyzed Wheat Protein, Pentylene Glycol, Propanediol, Acacia Senegal Gum, Xanthan Gum, Trisodium Ethylenediamine Disuccinate, Tapioca Starch, Isoceteth-20, 1,2-Hexanediol, Caprylyl Glycol, Disodium Edta, Sodium Hydroxide, Ethylhexylglycerin, Phenoxyethanol, Chlorphenesin',
  },
  {
    name: 'Mandelic Acid 10% + HA',
    brand: 'The Ordinary',
    category: 'exfoliant',
    inci: 'Aqua, Mandelic Acid, Sodium Hydroxide, Propanediol, Sodium Hyaluronate Crosspolymer, Tasmannia Lanceolata Fruit/Leaf Extract, Pentylene Glycol, Caprylyl Glycol, Ethylhexylglycerin, Xanthan Gum, Isoceteth-20, Trisodium Ethylenediamine Disuccinate, Sodium Nitrate, Glyoxal, Potassium Sorbate',
  },
  {
    name: 'BHA Blackhead Power Liquid',
    brand: "COSRX",
    category: 'exfoliant',
    inci: 'Salix Alba Bark Water, Butylene Glycol, Betaine, Niacinamide, 1,2-Hexanediol, Arginine, Panthenol, Sodium Hyaluronate, Xanthan Gum, Ethyl Hexanediol',
  },
  {
    name: 'Ultimune Power Concentrate',
    brand: 'Shiseido',
    category: 'essence',
    inci: 'Aqua, Glycerin, Dipropylene Glycol, Squalane, Alcohol Denat., Butylene Glycol, Dimethicone, Peg/Ppg-14/7 Dimethyl Ether, Peg/Ppg-17/4 Dimethyl Ether, Tranexamic Acid, Polysorbate 20, Phenoxyethanol, Sodium Citrate, Triisostearin, Tocopherol, Peg-10 Dimethicone, Xanthan Gum, Linalool, Geraniol, Sodium Metabisulfite, Citronellol, Fragrance, Sodium Hyaluronate, Rehmannia Chinensis Root Extract, Hydrolyzed Yeast, Angelica Keiskei Leaf/Stem Extract, Perilla Ocymoides Leaf Extract, Zingiber Aromaticus Extract, Glycine Soja Seed Extract',
  },
  {
    name: 'Jet Lag Mask',
    brand: 'Summer Fridays',
    category: 'mask',
    inci: 'Aqua, Caprylic/Capric Triglyceride, Glycerin, Niacinamide, Sodium Hyaluronate, Ceramide NP, Ceramide AP, Ceramide EOP, Phytosphingosine, Cholesterol, Panthenol, Allantoin, Betaine, Cucumis Sativus Fruit Extract, Citrullus Lanatus Fruit Extract, Vaccinium Myrtillus Fruit Extract, Saccharum Officinarum Extract, Citrus Aurantium Dulcis Fruit Extract, Citrus Limon Fruit Extract, Acer Saccharum Extract, Bisabolol, Ceramide NS, Sodium Lauroyl Lactylate, Carbomer, Xanthan Gum, Phenoxyethanol, Ethylhexylglycerin, Disodium EDTA',
  },
  {
    name: 'U.F.O. Ultra-Clarifying Face Oil',
    brand: 'Sunday Riley',
    category: 'serum',
    inci: 'Squalane, Caprylic/Capric Triglyceride, Punica Granatum Seed Oil, Hippophae Rhamnoides Oil, Rubus Fruticosus Seed Oil, Vaccinium Macrocarpon Seed Oil, Adansonia Digitata Seed Oil, Salicylic Acid, Tocopherol, Melaleuca Alternifolia Leaf Oil, Chamomilla Recutita Flower Oil, Rubus Idaeus Seed Oil, Citrus Paradisi Peel Oil, Salvia Sclarea Oil, Tanacetum Annuum Flower Oil, Nigella Sativa Seed Oil, Ferula Galbaniflua Resin Oil, Phenoxyethanol, Ethylhexylglycerin, Limonene',
  },
  {
    name: 'Lactic Acid 10% + HA',
    brand: 'The Ordinary',
    category: 'exfoliant',
    inci: 'Aqua, Lactic Acid, Glycerin, Pentylene Glycol, Propanediol, Sodium Hyaluronate Crosspolymer, Tasmannia Lanceolata Fruit/Leaf Extract, Arginine, Potassium Citrate, Triethanolamine, Sodium Citrate, Xanthan Gum, Isoceteth-20, Ethylhexylglycerin, 1,2-Hexanediol, Caprylyl Glycol',
  },
  {
    name: 'PHA Soft Touch Cream',
    brand: 'COSRX',
    category: 'exfoliant',
    inci: 'Aqua, Butylene Glycol, Gluconolactone, Propanediol, Tromethamine, Polyacrylate Crosspolymer-6, 1,2-Hexanediol, Sodium Hyaluronate, Betaine, Panthenol, Allantoin, Ethylhexylglycerin, Niacinamide, Calcium Gluconate, Xanthan Gum, Caprylyl Glycol, Dipotassium Glycyrrhizate',
  },
  {
    name: 'Babyfacial',
    brand: 'Drunk Elephant',
    category: 'exfoliant',
    inci: 'Aqua, Glycolic Acid, Butyrospermum Parkii Butter, Salicylic Acid, Tartaric Acid, Citric Acid, Lactic Acid, Sodium Hydroxide, Sodium Hyaluronate Crosspolymer, Squalane, Ceramide AP, Ceramide EOP, Ceramide NP, Cholesterol, Phytosphingosine, Sodium Lauroyl Lactylate, Carthamus Tinctorius Seed Oil, Passiflora Edulis Seed Oil, Simmondsia Chinensis Seed Oil, Camellia Sinensis Seed Oil, Sclerocarya Birrea Seed Oil, Sodium PCA, Propanediol, Palmitoyl Tripeptide-1, Palmitoyl Tetrapeptide-7, Nymphaea Alba Root Extract, Copper Palmitoyl Heptapeptide-14, Heptapeptide-15 Palmitate, sh-Oligopeptide-1, sh-Oligopeptide-2, sh-Polypeptide-1, sh-Polypeptide-11, Sclerotium Gum, Xanthan Gum, Glucomannan, Caprylyl Glycol, Phenoxyethanol, Chlorphenesin, Sodium Nitrate, Glyoxal',
  },
];

// ═══════════════════════════════════════════════════════════════
//  EYE CREAMS (5 products)
// ═══════════════════════════════════════════════════════════════

const eyeCreams: CorpusProduct[] = [
  {
    name: 'Caffeine Solution 5% + EGCG',
    brand: 'The Ordinary',
    category: 'eye_cream',
    inci: 'Aqua, Epigallocatechin Gallatyl Glucoside, Glycerin, Methylglucoside Phosphate, Propanediol, Caffeine, Copper Lysinate/Prolinate, Hyaluronic Acid, Oxidized Glutathione, Melanin, Glycine Soja Seed Extract, Pentylene Glycol, Aminobutyric Acid, Heparan Sulfate, Centella Asiatica Leaf Extract, Polypodium Vulgare Rhizome Extract, Cistus Incanus Flower/Leaf/Stem Extract, Gynostemma Pentaphyllum Leaf/Stem Extract, Squalane, Xanthan Gum, Isoceteth-20, Disodium EDTA, Phenoxyethanol, Benzoic Acid, Ethylhexylglycerin',
  },
  {
    name: 'Eye Repair Cream',
    brand: 'CeraVe',
    category: 'eye_cream',
    inci: 'Aqua, Niacinamide, Cetyl Alcohol, Caprylic/Capric Triglyceride, Glycerin, Propanediol, Isononyl Isononanoate, Jojoba Esters, Dimethicone, Cetearyl Alcohol, Stearyl Alcohol, Peg-100 Stearate, Glyceryl Stearate, Ethylhexyl Palmitate, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Sodium Hyaluronate, Sodium Lauroyl Lactylate, Cholesterol, Phenoxyethanol, Disodium EDTA, Tocopherol, Ceteareth-20, Dipotassium Phosphate, Phytosphingosine, Xanthan Gum, Ethylhexylglycerin',
  },
  {
    name: 'A.G.E. Eye Complex',
    brand: 'SkinCeuticals',
    category: 'eye_cream',
    inci: 'Aqua, Glycerin, Dimethicone, Isohexadecane, Propylene Glycol, Cetyl Alcohol, Glyceryl Stearate, Nylon-12, Peg-100 Stearate, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Sodium Lauroyl Lactylate, Sodium Benzoate, Cholesterol, Phenoxyethanol, Peg-75 Stearate, Ceteth-20, Steareth-20, Caffeine, Hesperidin Methyl Chalcone, Methylsilanol Mannuronate, Tocopherol, Tribehenin, Palmitoyl Oligopeptide, Palmitoyl Tetrapeptide-7, Stearyl Alcohol, Disodium EDTA',
  },
  {
    name: 'Eye Concentrate Matrix',
    brand: 'Lancôme',
    category: 'eye_cream',
    inci: 'Aqua, Glycerin, Squalane, Propanediol, Alcohol Denat., Butylene Glycol, Silica, Cetyl Alcohol, Ci 77163, Ci 77891, Stearic Acid, Myristyl Myristate, Pentaerythrityl Tetraethylhexanoate, Synthetic Fluorphlogopite, Synthetic Wax, Peg-8, Ci 77492, Glyceryl Stearate, Peg-100 Stearate, Ci 77491, Stearyl Alcohol, Ci 77499, Dimethicone, Caffeine, Escin, Sodium Benzoate, Phenoxyethanol, Adenosine, Polyacrylamide, Ammonium Polyacryldimethyltauramide, C13-14 Isoparaffin, Yeast Extract, Secale Cereale Seed Extract, Chlorella Vulgaris Extract, Laureth-7, Moringa Pterygosperma Seed Extract, Pentylene Glycol, Tocopheryl Acetate, Tocopherol, Methylsilanol Mannuronate, Xanthan Gum, Pentaerythrityl Tetra-Di-T-Butyl Hydroxyhydrocinnamate, Caprylyl Glycol, Fragrance',
  },
  {
    name: 'C-Tango Multivitamin Eye Cream',
    brand: 'Drunk Elephant',
    category: 'eye_cream',
    inci: 'Aqua, Coco-Caprylate/Caprate, Glycerin, Cetearyl Alcohol, Cetearyl Olivate, Sorbitan Olivate, Sclerocarya Birrea Seed Oil, Acetyl Glucosamine, Bacillus/Soybean/Folic Acid Ferment Extract, Niacinamide, sh-Oligopeptide-1, sh-Oligopeptide-2, sh-Polypeptide-1, sh-Polypeptide-9, sh-Polypeptide-11, Copper Palmitoyl Heptapeptide-14, Heptapeptide-15 Palmitate, Palmitoyl Tetrapeptide-7, Palmitoyl Tripeptide-1, Cucumis Sativus Fruit Extract, Panthenol, Palmitoyl Tripeptide-38, Sodium Hyaluronate Crosspolymer, Sodium Hyaluronate, Tocopheryl Acetate, Tocopherol, Ascorbyl Palmitate, Ubiquinone, Superoxide Dismutase, Ceramide AP, Ceramide EOP, Ceramide NP, Phospholipids, Sphingolipids, Leuconostoc/Radish Root Ferment Filtrate, Coconut Alkanes, Aloe Barbadensis Leaf Juice, Isoamyl Laurate, Isoamyl Cocoate, Xanthan Gum, Phenoxyethanol, Sodium Hydroxide, Ethylhexylglycerin, Carbomer, Disodium EDTA, Caprylyl Glycol, Hexylene Glycol',
  },
];

// ═══════════════════════════════════════════════════════════════
//  HAIR CARE (20 products)
// ═══════════════════════════════════════════════════════════════

const hairCare: CorpusProduct[] = [
  {
    name: 'No. 4 Bond Maintenance Shampoo',
    brand: 'Olaplex',
    category: 'hair_shampoo',
    inci: 'Aqua, Sodium Lauroyl Methyl Isethionate, Cocamidopropyl Hydroxysultaine, Potassium Cocoyl Glycinate, Disodium Cocoyl Glutamate, Sodium Lauroyl Sarcosinate, Cocamidopropylamine Oxide, Decyl Glucoside, Glycerin, Polyquaternium-10, Fragrance, Phenoxyethanol, Coco-Glucoside, Glyceryl Oleate, Divinyldimethicone/Dimethicone Copolymer, Guar Hydroxypropyltrimonium Chloride, Panthenol, Lactic Acid, Sodium Pca, Peg-120 Methyl Glucose Dioleate, Polysorbate 20, Propylene Glycol, Citric Acid, Etidronic Acid, Tetrasodium Edta, Helianthus Annuus Seed Oil, Tocopherol, Prunus Armeniaca Kernel Oil, Pseudozyma Epicola/Camellia Sinensis Seed Oil Ferment Extract, Pseudozyma Epicola/Argania Spinosa Kernel Oil Ferment Filtrate, Bis-Aminopropyl Diglycol Dimaleate',
  },
  {
    name: 'No. 5 Bond Maintenance Conditioner',
    brand: 'Olaplex',
    category: 'hair_conditioner',
    inci: 'Aqua, Cetearyl Alcohol, Ppg-3 Benzyl Ether Myristate, Caprylic/Capric Triglyceride, Cetyl Alcohol, Octyldodecyl Ricinoleate, Quaternium-91, Cetrimonium Chloride, Polyquaternium-37, Propylene Glycol Dicaprylate/Dicaprate, Stearyl Alcohol, Ppg-1 Trideceth-6, Behentrimonium Chloride, Fragrance, Phenoxyethanol, Glyceryl Stearate, Hydroxyethylcellulose, Glycerin, Panthenol, Sodium Pca, Divinyldimethicone/Dimethicone Copolymer, Quaternium-95, Bis-Aminopropyl Diglycol Dimaleate, Disodium Edta, Etidronic Acid, C12-13 Pareth-3, C12-13 Pareth-23, Argania Spinosa Kernel Oil, Citric Acid, Tocopheryl Acetate, Helianthus Annuus Seed Oil, Prunus Armeniaca Kernel Oil, Pseudozyma Epicola/Camellia Sinensis Seed Oil Ferment Extract, Pseudozyma Epicola/Argania Spinosa Kernel Oil Ferment Filtrate',
  },
  {
    name: 'No. 3 Hair Perfector',
    brand: 'Olaplex',
    category: 'hair_treatment',
    inci: 'Aqua, Bis-Aminopropyl Diglycol Dimaleate, Propylene Glycol, Cetearyl Alcohol, Distearyldimonium Chloride, Hydrolyzed Soy Protein, Hydrolyzed Wheat Protein, Tocopherol, Panthenol, Argania Spinosa Kernel Oil, Persea Gratissima Oil, Helianthus Annuus Seed Oil, Camellia Sinensis Leaf Extract, Crambe Abyssinica Seed Oil, Aloe Barbadensis Leaf Juice, Ascorbic Acid, Sodium Pca, Sodium Lactate, Arginine, Aspartic Acid, Pca, Glycine, Alanine, Serine, Valine, Isoleucine, Proline, Threonine, Histidine, Phenylalanine, Bis-Aminopropyl Diglycol Dimaleate, Fragrance, Citric Acid, Sodium Benzoate, Phenoxyethanol',
  },
  {
    name: 'All Soft Shampoo',
    brand: 'Redken',
    category: 'hair_shampoo',
    inci: 'Aqua, Sodium Laureth Sulfate, Coco-Betaine, Glycol Distearate, Sodium Chloride, Cocamide Mipa, Dimethicone, Parfum, Sodium Benzoate, Hexylene Glycol, Polyquaternium-10, Salicylic Acid, Citric Acid, Guar Hydroxypropyltrimonium Chloride, Carbomer, Cocos Nucifera Oil, Argania Spinosa Kernel Oil, Butylene Glycol, Hydrolyzed Soy Protein, Hydrolyzed Vegetable Protein, Pg-Propyl Silanetriol, Sodium Hydroxide, Tocopherol, Limonene, Benzyl Salicylate, Benzyl Alcohol, Linalool, Hexyl Cinnamal, Geraniol',
  },
  {
    name: 'All Soft Mega Shampoo',
    brand: 'Redken',
    category: 'hair_shampoo',
    inci: 'Aqua, Sodium Laureth Sulfate, Coco-Betaine, Sodium Chloride, Glycol Distearate, Dimethicone, Parfum, Cocamide Mipa, Ppg-5-Ceteth-20, Sodium Benzoate, Sodium Hydroxide, Citric Acid, Polyquaternium-10, Salicylic Acid, Carbomer, Aloe Barbadensis Leaf Juice, Cocos Nucifera Oil, Argania Spinosa Kernel Oil, Tocopherol, Phenoxyethanol, Sclerocarya Birrea Seed Oil, Butylene Glycol, Benzyl Salicylate, Hexyl Cinnamal, Linalool, Limonene',
  },
  {
    name: 'Densifique Bain Densite',
    brand: 'Kerastase',
    category: 'hair_shampoo',
    inci: 'Aqua, Sodium Laureth Sulfate, Coco-Glucoside, Glycerin, Glycol Distearate, Cocamide Mipa, Laureth-5 Carboxylic Acid, Isostearyl Neopentanoate, Sodium Benzoate, Caprylyl Glycol, Guar Hydroxypropyltrimonium Chloride, Sodium Chloride, Polyquaternium-10, Salicylic Acid, Hexyl Cinnamal, Linalool, Hydroxycitronellal, Sodium Hydroxide, 2-Oleamido-1,3-Octadecanediol, Citronellol, Benzyl Alcohol, Safflower Glucoside, Geraniol, Limonene, Sodium Acetate, Isopropyl Alcohol, Tocopherol',
  },
  {
    name: 'Resistance Bain Force Architecte',
    brand: 'Kerastase',
    category: 'hair_shampoo',
    inci: 'Aqua, Sodium Laureth Sulfate, Coco-Betaine, Glycol Distearate, Dimethicone, Sodium Chloride, Glycerin, Cocamide Mipa, Ppg-5-Ceteth-20, Sodium Benzoate, Sodium Hydroxide, Citric Acid, Polyquaternium-10, Salicylic Acid, Carbomer, Guar Hydroxypropyltrimonium Chloride, Linalool, Hexyl Cinnamal, Citronellol, Limonene, Benzyl Alcohol, 2-Oleamido-1,3-Octadecanediol, Safflower Glucoside, Tocopherol',
  },
  {
    name: 'Dove Intensive Repair Shampoo',
    brand: 'Dove',
    category: 'hair_shampoo',
    inci: 'Aqua, Sodium Laureth Sulfate, Glycol Distearate, Cocamidopropyl Betaine, Sodium Chloride, Dimethiconol, Carbomer, Parfum, Guar Hydroxypropyltrimonium Chloride, Tea-Dodecylbenzenesulfonate, Citric Acid, Sodium Benzoate, Glycerin, Sodium Hydroxide, Trideceth-10, Ppg-9, Disodium Edta, Peg-45M, Phenoxyethanol, Propylene Glycol, Lysine HCl, Helianthus Annuus Seed Oil, Methylchloroisothiazolinone, Methylisothiazolinone, Benzyl Alcohol, Butylphenyl Methylpropional, Citronellol, Geraniol, Hexyl Cinnamal, Limonene, Linalool, Ci 19140, Ci 15985',
  },
  {
    name: 'Shea Moisture Raw Shea Butter Moisture Retention Shampoo',
    brand: 'Shea Moisture',
    category: 'hair_shampoo',
    inci: 'Deionized Water, Decyl Glucoside, Saponified Butyrospermum Parkii Butter, Aloe Barbadensis Leaf Juice, Argania Spinosa Oil, Coconut Oil, Behentrimonium Chloride, Panthenol, Rosemary Extract, Sea Kelp Extract, Vegetable Glycerin, Vitamin E, Hyaluronic Acid',
  },
  {
    name: 'Moroccanoil Moisture Repair Shampoo',
    brand: 'Moroccanoil',
    category: 'hair_shampoo',
    inci: 'Aqua, Sodium Lauroyl Sarcosinate, Disodium Laureth Sulfosuccinate, Cocamidopropyl Hydroxysultaine, Sodium Lauryl Sulfoacetate, Dimethiconol, Cocamide Mea, Glycol Distearate, Parfum, Argania Spinosa Kernel Oil, Persea Gratissima Oil, Keratin Amino Acids, Hydrolyzed Keratin, Cocamidopropylamine Oxide, Silicone Quaternium-3, Trideceth-12, C12-13 Pareth-23, C12-13 Pareth-3, Glycerin, Panthenol, Sodium Cocoyl Isethionate, Caprylyl Glycol, Propylene Glycol, Sodium Pca, Hydrolyzed Vegetable Protein, Pg-Propyl Silanetriol, Guar Hydroxypropyltrimonium Chloride, Cetrimonium Chloride, Behentrimonium Chloride, Polyquaternium-10, Citric Acid, Polyquaternium-7, Sodium Chloride, Tetrasodium Edta, Phenoxyethanol, Potassium Sorbate, Chlorphenesin, Alpha-Isomethyl Ionone, Butylphenyl Methylpropional, Linalool, Hydroxyisohexyl 3-Cyclohexene Carboxaldehyde',
  },
  {
    name: 'Botanical Repair Strengthening Shampoo',
    brand: 'Aveda',
    category: 'hair_shampoo',
    inci: 'Aqua, Sodium Cocoyl Isethionate, Sodium Lauroyl Methyl Isethionate, Cocamidopropyl Hydroxysultaine, Babassuamidopropyl Betaine, Sodium Methyl Cocoyl Taurate, Sodium Lauroyl Sarcosinate, Propanediol, Glycerin, Acacia Senegal Gum Extract, Hydrolyzed Soy Protein, Hydrolyzed Vegetable Protein, Pg-Propyl Silanetriol, Lauric Acid, Brassica Campestris/Aleurites Fordi Oil Copolymer, Helianthus Annuus Seed Oil, Tocopherol, Guar Hydroxypropyltrimonium Chloride, Polyquaternium-10, Trisodium Ethylenediamine Disuccinate, Fragrance, Linalool, Eugenol, Geraniol, Citronellol, Limonene, Citral, Benzyl Benzoate, Farnesol, Sodium Chloride, Citric Acid, Sodium Benzoate, Salicylic Acid',
  },
  {
    name: 'Invigo Volume Boost Bodifying Shampoo',
    brand: 'Wella',
    category: 'hair_shampoo',
    inci: 'Aqua, Sodium Laureth Sulfate, Sodium Lauryl Sulfate, Cocamidopropyl Betaine, Sodium Citrate, Parfum, Cocamide Mipa, Sodium Chloride, Sodium Benzoate, Citric Acid, Hydroxypropyl Guar Hydroxypropyltrimonium Chloride, Propylene Glycol, Sodium Formate, Panthenol, Sodium Hydroxide, Glycerin, Formic Acid, Hexyl Cinnamal, Limonene, Linalool, Benzyl Salicylate',
  },
  {
    name: 'Curlsmith Curl Quenching Conditioning Wash',
    brand: 'Curlsmith',
    category: 'hair_shampoo',
    inci: 'Water, Cetearyl Alcohol, Glycerin, Behentrimonium Chloride, Cetyl Esters, Ppg-3 Benzyl Ether Myristate, Fragrance, Butyrospermum Parkii Butter, Hydrolyzed Rice Protein, Avena Sativa Kernel Extract, Ocimum Basilicum Leaf Extract, Salvia Officinalis Leaf Extract, Lactobacillus/Tomato Fruit Ferment Extract, Oryza Sativa Extract, Keratin Amino Acids, Hydrolyzed Quinoa, Hydrolyzed Keratin, Urtica Dioica Extract, Prunus Amygdalus Dulcis Oil, Cocos Nucifera Oil, Helianthus Annuus Seed Oil, Acyl Coenzyme A Desaturase, Polyquaternium-47, Polyquaternium-37, Guar Hydroxypropyltrimonium Chloride, Tocopherol, Disodium Edta, Phenoxyethanol, Sodium Benzoate, Potassium Sorbate, Citric Acid, Caprylyl Glycol, Limonene, Linalool',
  },
  {
    name: 'Repair Leave-In Cream',
    brand: 'Olaplex',
    category: 'hair_treatment',
    inci: 'Aqua, Bis-Aminopropyl Diglycol Dimaleate, Cetearyl Alcohol, Ppg-3 Benzyl Ether Myristate, Caprylic/Capric Triglyceride, Cetyl Alcohol, Octyldodecyl Ricinoleate, Cetrimonium Chloride, Glycerin, Ceteareth-20, Neopentyl Glycol Diheptanoate, Isostearyl Alcohol, Phenoxyethanol, Panthenol, Phospholipids, Hydrolyzed Soy Protein, Hydrolyzed Wheat Protein, Tocopherol, Helianthus Annuus Seed Oil, Prunus Armeniaca Kernel Oil, Argania Spinosa Kernel Oil, Camellia Sinensis Seed Oil, Citric Acid, Guar Hydroxypropyltrimonium Chloride, Sodium Pca, Ethylhexylglycerin, Sodium Benzoate, Bis-Aminopropyl Diglycol Dimaleate, Fragrance',
  },
  {
    name: 'All Soft Conditioner',
    brand: 'Redken',
    category: 'hair_conditioner',
    inci: 'Aqua, Cetearyl Alcohol, Behentrimonium Chloride, Parfum, Isopropyl Myristate, Glycerin, Cetyl Alcohol, Phenoxyethanol, Isopropyl Alcohol, Sodium Benzoate, Linalool, Hexyl Cinnamal, Chlorhexidine Digluconate, Benzyl Salicylate, Butylphenyl Methylpropional, Hydrolyzed Soy Protein, Hydrolyzed Vegetable Protein, Pg-Propyl Silanetriol, Argania Spinosa Kernel Oil, Cocos Nucifera Oil, Tocopherol, Citric Acid',
  },
  {
    name: 'Nutritive Lotion Thermique Sublimatrice',
    brand: 'Kerastase',
    category: 'hair_treatment',
    inci: 'Aqua, Cetearyl Alcohol, Propylene Glycol, Amodimethicone, Phenoxyethanol, Behentrimonium Methosulfate, Cetyl Alcohol, Quaternium-33, Trideceth-6, Polyquaternium-37, Tocopherol, Caprylyl Glycol, Butylene Glycol, Limonene, Benzyl Salicylate, Linalool, Citronellol, Geraniol, Glycine Soja Oil, Hexyl Cinnamal, 2-Oleamido-1,3-Octadecanediol',
  },
  {
    name: 'Perfect Hair Day Heat Styling Spray',
    brand: 'Living Proof',
    category: 'hair_treatment',
    inci: 'Water, Alcohol Denat., PEG-8, Cetearyl Alcohol, PolyfluoroEster, PPG-3 Benzyl Ether Myristate, Cetrimonium Chloride, Isoamyl Laurate, Hydrolyzed Wheat Protein, Hydrolyzed Wheat Starch, Behentrimonium Methosulfate, Panthenol, Glycerin, Fragrance, Quaternium-87, Hydroxyethylcellulose, Citric Acid, Methylchloroisothiazolinone, Methylisothiazolinone',
  },
  {
    name: 'Moroccanoil Treatment',
    brand: 'Moroccanoil',
    category: 'hair_treatment',
    inci: 'Cyclomethicone, Dimethicone, Argania Spinosa Kernel Oil, Parfum, Linum Usitatissimum Extract, Bht, Ci 15985, Ci 26100',
  },
  {
    name: 'No. 6 Bond Smoother',
    brand: 'Olaplex',
    category: 'hair_treatment',
    inci: 'Aqua, Cetearyl Alcohol, Dimethicone, Isohexadecane, Coco-Caprylate, Neopentyl Glycol Diheptanoate, Bis-Aminopropyl Diglycol Dimaleate, Butylene Glycol, Cetrimonium Chloride, Fragrance, Phenoxyethanol, Glyceryl Stearate, Hydroxyethylcellulose, Isoamyl Laurate, Behentrimonium Chloride, Limonene, Ethylhexylglycerin, Hydrolyzed Soy Protein, Hydrolyzed Wheat Protein, Hydrolyzed Corn Protein, Helianthus Annuus Seed Oil, Camellia Sinensis Seed Oil, Tocopherol, Citric Acid',
  },
];

// ═══════════════════════════════════════════════════════════════
//  EXPORT ALL PRODUCTS
// ═══════════════════════════════════════════════════════════════

export const PRODUCT_CORPUS: CorpusProduct[] = [
  ...cleansers,
  ...serums,
  ...moisturizers,
  ...sunscreens,
  ...toners,
  ...exfoliantsAndMasks,
  ...eyeCreams,
  ...hairCare,
];

export const PRODUCT_CATEGORIES = [
  'cleanser', 'serum', 'moisturizer', 'sunscreen', 'toner', 'mask',
  'hair_shampoo', 'hair_conditioner', 'hair_treatment', 'eye_cream', 'exfoliant', 'essence',
] as const;
