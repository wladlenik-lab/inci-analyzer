/**
 * Test script: Analyze 20 popular real-world products using the Analyzer Suite.
 * Outputs a JSON report with coverage stats and scores.
 */

import { generateStructuredReport, buildAnalyzedIngredients } from './analyzer/report.js';
import { KNOWN_DATABASE } from './known-database.js';

interface ProductTest {
  name: string;
  brand: string;
  category: 'face' | 'hair';
  productType: string;
  inci: string[];
}

const PRODUCTS: ProductTest[] = [
  // ═════ FACE (10) ═════
  {
    name: 'Niacinamide 10% + Zinc 1%',
    brand: 'The Ordinary',
    category: 'face',
    productType: 'serum',
    inci: [
      'Aqua (Water)', 'Niacinamide', 'Pentylene Glycol', 'Zinc PCA',
      'Dimethyl Isosorbide', 'Tamarindus Indica Seed Gum', 'Xanthan Gum',
      'Isoceteth-20', 'Ethoxydiglycol', 'Phenoxyethanol', 'Chlorphenesin',
    ],
  },
  {
    name: 'Hydrating Cleanser',
    brand: 'CeraVe',
    category: 'face',
    productType: 'cleanser',
    inci: [
      'Aqua/Water/Eau', 'Glycerin', 'Cetearyl Alcohol', 'Caprylic/Capric Triglyceride',
      'Cetyl Alcohol', 'Ceteareth-20', 'Sodium Hyaluronate', 'Ceramide NP',
      'Ceramide AP', 'Ceramide EOP', 'Carbomer', 'Niacinamide', 'Behentrimonium Methosulfate',
      'Sodium Lauroyl Lactylate', 'Cholesterol', 'Phenoxyethanol', 'Disodium EDTA',
      'Dipotassium Phosphate', 'Caprylyl Glycol', 'Xanthan Gum', 'Phytosphingosine',
      'Ethylhexylglycerin',
    ],
  },
  {
    name: 'Cicaplast Baume B5',
    brand: 'La Roche-Posay',
    category: 'face',
    productType: 'cream',
    inci: [
      'Aqua/Water', 'Hydrogenated Polyisobutene', 'Dimethicone', 'Glycerin',
      'Butyrospermum Parkii Butter / Shea Butter', 'Panthenol', 'Propanediol',
      'Butylene Glycol', 'Aluminum Starch Octenylsuccinate', 'Cetyl Alcohol',
      'Glyceryl Stearate', 'Pentylene Glycol', 'PEG-100 Stearate', 'CI 77891 / Titanium Dioxide',
      'Dimethicone/Vinyl Dimethicone Crosspolymer', 'Polyglyceryl-4 Isostearate',
      'Sorbitan Isostearate', 'Magnesium Sulfate', 'Tribehenin', 'Capryloyl Glycine',
      'Hydroxyacetophenone', 'Acetylated Glycol Stearate', 'Trideceth-6',
      'Copper Gluconate', 'Manganese Gluconate', 'Zinc Gluconate', 'Madecassoside',
    ],
  },
  {
    name: '2% BHA Liquid Exfoliant',
    brand: "Paula's Choice",
    category: 'face',
    productType: 'toner',
    inci: [
      'Water (Aqua)', 'Methylpropanediol', 'Butylene Glycol', 'Salicylic Acid',
      'Polysorbate 20', 'Sodium Hyaluronate', 'Trehalose', 'Urea',
      'Allantoin', 'Panthenol', 'Glycerin', 'Disodium EDTA',
      'Phenoxyethanol', 'Sodium Hydroxide', 'Dipotassium Glycyrrhizate',
      'Sodium Metabisulfite',
    ],
  },
  {
    name: 'Advanced Night Repair',
    brand: 'Estee Lauder',
    category: 'face',
    productType: 'serum',
    inci: [
      'Water/Aqua/Eau', 'Bifida Ferment Lysate', 'Peg-8', 'Propanediol',
      'Glycerin', 'Methyl Gluceth-20', 'Polysorbate 80', 'Betaine',
      'Bis-Peg-18 Methyl Ether Dimethyl Silane', 'Butylene Glycol',
      'Lactobacillus Ferment', 'Cola Acuminata (Kola) Seed Extract',
      'Citrullus Vulgaris (Watermelon) Fruit Extract', 'Lens Esculenta (Lentil) Fruit Extract',
      'Pyrus Cydonia Fruit Extract', 'Hydrolyzed Algin', 'Adansonia Digitata Seed Extract',
      'Tripeptide-32', 'Yeast Extract/Faex/Extrait De Levure', 'Sodium Hyaluronate',
      'Caffeine', 'Anthemis Nobilis (Chamomile)', 'Tocopheryl Acetate',
      'Squalane', 'Ethylhexylglycerin', 'Caprylyl Glycol', 'Oleth-3 Phosphate',
      'Choleth-24', 'Hydrogenated Lecithin', 'Ammonium Acryloyldimethyltaurate/VP Copolymer',
      'Carbomer', 'Polysorbate 40', 'Ceteth-24', 'Linoleic Acid',
      'Citronellol', 'Geraniol', 'Linalool', 'Chlorphenesin',
      'Phenoxyethanol', 'Sodium Benzoate', 'Potassium Sorbate',
      'Yellow 5 (CI 19140)', 'Red 4 (CI 14700)', 'Hexyl Cinnamal',
    ],
  },
  {
    name: 'C E Ferulic',
    brand: 'SkinCeuticals',
    category: 'face',
    productType: 'serum',
    inci: [
      'Water', 'Ethoxydiglycol', 'L-Ascorbic Acid', 'Propylene Glycol',
      'Glycerin', 'Laureth-23', 'Phenoxyethanol', 'Tocopherol',
      'Triethanolamine', 'Ferulic Acid', 'Panthenol', 'Sodium Hyaluronate',
      'Sodium PCA', 'Niacinamide',
    ],
  },
  {
    name: 'Advanced Snail 96 Mucin Power Essence',
    brand: 'COSRX',
    category: 'face',
    productType: 'essence',
    inci: [
      'Snail Secretion Filtrate', 'Betaine', 'Butylene Glycol', '1,2-Hexanediol',
      'Sodium Hyaluronate', 'Panthenol', 'Allantoin', 'Ethyl Hexanediol',
      'Carbomer', 'Phenoxyethanol', 'Arginine',
    ],
  },
  {
    name: 'TLC Framboos Glycolic Night Serum',
    brand: 'Drunk Elephant',
    category: 'face',
    productType: 'serum',
    inci: [
      'Water/Aqua/Eau', 'Glycolic Acid', 'Butylene Glycol', 'Glycerin',
      'Sodium Hydroxide', 'Salicylic Acid', 'Lactic Acid', 'Citric Acid',
      'Vitis Vinifera (Grape) Juice Extract', 'Aloe Barbadensis Leaf Juice',
      'Opuntia Ficus-Indica Extract', 'Aesculus Hippocastanum (Horse Chestnut) Seed Extract',
      'Camellia Sinensis Leaf Extract', 'Rubus Fruticosus (Blackberry) Fruit Extract',
      'Silybum Marianum Seed Extract', 'Saccharomyces Cerevisiae Extract',
      'Chamomilla Recutita (Matricaria) Flower Extract', 'Hamamelis Virginiana (Witch Hazel) Leaf Extract',
      'Salix Nigra (Willow) Bark Extract', 'Centella Asiatica Leaf Extract',
      'Epilobium Angustifolium Flower/Leaf/Stem Extract', 'Copper PCA',
      'Sodium Hyaluronate Crosspolymer', 'Sodium PCA', 'Zinc PCA',
      'Tocopherol', 'Phenoxyethanol', 'Caprylyl Glycol',
      'Quercetin', 'Sorbic Acid', 'Sodium Nitrate', 'Potassium Sorbate',
    ],
  },
  {
    name: 'UV Aqua Rich Watery Essence SPF50+',
    brand: 'Biore',
    category: 'face',
    productType: 'spf',
    inci: [
      'Water', 'Ethanol', 'Ethylhexyl Methoxycinnamate', 'Ethylhexyl Triazone',
      'Isopropyl Palmitate', 'Lauryl Methacrylate/Sodium Methacrylate Crosspolymer',
      'Diethylamino Hydroxybenzoyl Hexyl Benzoate', 'Hydrogenated Polyisobutene',
      'Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine', 'Palmitic Acid',
      'Polymethylsilsesquioxane', 'BHT', 'Xylitol', 'Acrylates/C10-30 Alkyl Acrylate Crosspolymer',
      'Dimethicone', 'Hydrated Silica', 'Sodium Hydroxide', 'Vinyl Dimethicone/Methicone Silsesquioxane Crosspolymer',
      'Ammonium Acryloyldimethyltaurate/Beheneth-25 Methacrylate Crosspolymer',
      'Peg-12 Dimethicone', 'Phenoxyethanol', 'Fragrance', 'Polyquaternium-51',
      'Agar',
    ],
  },
  {
    name: 'Retin-A Cream 0.025%',
    brand: 'Generic / Janssen',
    category: 'face',
    productType: 'cream',
    inci: [
      'Tretinoin', 'Stearic Acid', 'Isopropyl Myristate', 'Polyoxyethylenated',
      'Sorbitan Monostearate', 'Glyceryl Monostearate', 'Cetearyl Alcohol',
      'Xanthan Gum', 'Sorbic Acid', 'Butylated Hydroxytoluene', 'Water',
    ],
  },
  // ═════ HAIR (10) ═════
  {
    name: 'No.3 Hair Perfector',
    brand: 'Olaplex',
    category: 'hair',
    productType: 'hair-mask',
    inci: [
      'Water (Aqua)', 'Bis-Aminopropyl Diglycol Dimaleate', 'Cetearyl Alcohol',
      'Ascorbic Acid', 'Tocopheryl Acetate', 'Prunus Amygdalus Dulcis (Sweet Almond) Oil',
      'Aloe Barbadensis Leaf Juice', 'Phytantriol', 'Panthenol',
      'Sodium Laneth-40 Maleate/Styrene Sulfonate Copolymer', 'Ceteareth-20',
      'Dmdm Hydantoin', 'Fragrance (Parfum)', 'Citric Acid',
      'Etidronic Acid', 'Potassium Sorbate', 'Sodium Benzoate',
    ],
  },
  {
    name: 'Anti-Dandruff Shampoo 2%',
    brand: 'Nizoral',
    category: 'hair',
    productType: 'shampoo',
    inci: [
      'Ketoconazole', 'Water', 'Sodium Laureth Sulfate', 'Cocamide DEA',
      'Disodium Phosphate', 'Citric Acid', 'Sodium Hydroxide',
      'Benzyl Alcohol', 'Sodium Chloride', 'Fragrance',
      'Hydrochloric Acid',
    ],
  },
  {
    name: 'Resistance Bain Extentioniste',
    brand: 'Kérastase',
    category: 'hair',
    productType: 'shampoo',
    inci: [
      'Aqua / Water / Eau', 'Sodium Laureth Sulfate', 'Coco-Betaine',
      'Taurine', 'Cocamide Mipa', 'Sodium Chloride', 'Amodimethicone',
      'Sodium Benzoate', 'Hexylene Glycol', 'Polyquaternium-10',
      'Salicylic Acid', 'Linalool', 'Limonene', 'Trideceth-6',
      'Geraniol', 'Citric Acid', 'Hexyl Cinnamal', 'Cetrimonium Chloride',
      'Creatine', 'Benzyl Salicylate', 'Hydrolyzed Wheat Protein',
      'Hydrolyzed Soy Protein', 'Wheat Amino Acids', 'Sodium Hydroxide',
    ],
  },
  {
    name: 'Pro-V Daily Moisture Renewal Shampoo',
    brand: 'Pantene',
    category: 'hair',
    productType: 'shampoo',
    inci: [
      'Water', 'Sodium Laureth Sulfate', 'Sodium Lauryl Sulfate',
      'Cocamidopropyl Betaine', 'Sodium Citrate', 'Sodium Xylenesulfonate',
      'Fragrance', 'Cocamide MEA', 'Sodium Benzoate', 'Sodium Chloride',
      'Citric Acid', 'Guar Hydroxypropyltrimonium Chloride', 'Tetrasodium EDTA',
      'Trisodium Ethylenediamine Disuccinate', 'Panthenol',
      'Panthenyl Ethyl Ether', 'Methylchloroisothiazolinone',
      'Methylisothiazolinone',
    ],
  },
  {
    name: 'Multi-Peptide Serum for Hair Density',
    brand: 'The Ordinary',
    category: 'hair',
    productType: 'hair-serum',
    inci: [
      'Aqua (Water)', 'Propanediol', 'Butylene Glycol', 'Glycerin',
      'Caffeine', 'Apigenin', 'Biotinoyl Tripeptide-1', 'Acetyl Tetrapeptide-3',
      'Oleanolic Acid', 'Inositol', 'Arginine', 'Zinc PCA', 'Lactic Acid',
      'Niacinamide', 'Panthenol', 'Xanthan Gum', 'Sodium Benzoate',
      'Phenoxyethanol', 'Chlorphenesin',
    ],
  },
  {
    name: "Don't Despair, Repair! Deep Conditioning Mask",
    brand: 'Briogeo',
    category: 'hair',
    productType: 'hair-mask',
    inci: [
      'Water/Aqua/Eau', 'Brassica Alcohol', 'Cetearyl Alcohol',
      'Brassicyl Isoleucinate Esylate', 'Cetyl Esters', 'Orbignya Speciosa (Babassu) Kernel Oil',
      'Argania Spinosa Kernel Oil', 'Rosa Canina Fruit Oil',
      'Prunus Amygdalus Dulcis (Sweet Almond) Oil', 'Rosmarinus Officinalis (Rosemary) Leaf Extract',
      'Rosa Damascena Flower Water', 'Panthenol', 'Aloe Barbadensis Leaf Juice',
      'Algae Extract', 'Tocopheryl Acetate', 'Cetrimonium Chloride',
      'Cetyl Alcohol', 'Behentrimonium Chloride', 'Glycerin', 'Guar Hydroxypropyltrimonium Chloride',
      'Isododecane', 'Bis-Aminopropyl Dimethicone', 'Fragrance (Parfum)',
      'Benzyl Alcohol', 'Dehydroacetic Acid',
    ],
  },
  {
    name: 'Elvive Extraordinary Oil',
    brand: "L'Oréal Paris",
    category: 'hair',
    productType: 'hair-oil',
    inci: [
      'Cyclopentasiloxane', 'Dimethiconol', 'Camelina Sativa Seed Oil',
      'Cocos Nucifera (Coconut) Oil', 'Gardenia Tahitensis Flower Extract',
      'Helianthus Annuus (Sunflower) Seed Oil', 'Nelumbo Nucifera Flower Extract',
      'Fragrance', 'Alpha-Isomethyl Ionone', 'Benzyl Salicylate',
      'Linalool', 'Coumarin', 'Hexyl Cinnamal', 'Limonene',
    ],
  },
  {
    name: 'Classic Clean Anti-Dandruff Shampoo',
    brand: 'Head & Shoulders',
    category: 'hair',
    productType: 'shampoo',
    inci: [
      'Pyrithione Zinc', 'Water', 'Sodium Laureth Sulfate', 'Sodium Lauryl Sulfate',
      'Cocamide MEA', 'Zinc Carbonate', 'Glycol Distearate', 'Dimethicone',
      'Fragrance', 'Sodium Chloride', 'Guar Hydroxypropyltrimonium Chloride',
      'Cocamidopropyl Betaine', 'Sodium Xylenesulfonate', 'Menthol',
      'Stearyl Alcohol', 'Magnesium Nitrate', 'Sodium Benzoate',
      'Methylchloroisothiazolinone', 'Methylisothiazolinone',
    ],
  },
  {
    name: 'Treatment Original',
    brand: 'Moroccanoil',
    category: 'hair',
    productType: 'hair-oil',
    inci: [
      'Cyclopentasiloxane', 'Dimethicone', 'Argania Spinosa (Argan) Kernel Oil',
      'Fragrance (Parfum)', 'Linseed Extract', 'Coumarin',
      'Benzyl Benzoate', 'Alpha-Isomethyl Ionone',
    ],
  },
  {
    name: 'Jamaican Black Castor Oil Strengthen & Restore Treatment Masque',
    brand: 'SheaMoisture',
    category: 'hair',
    productType: 'hair-mask',
    inci: [
      'Water', 'Cetyl Alcohol', 'Cocos Nucifera (Coconut) Oil',
      'Behentrimonium Methosulfate', 'Cetrimonium Chloride',
      'Glycerin', 'Butyrospermum Parkii (Shea) Butter',
      'Ricinus Communis (Castor) Seed Oil', 'Stearyl Alcohol',
      'Mentha Piperita (Peppermint) Leaf Extract', 'Hydrolyzed Keratin',
      'Simmondsia Chinensis (Jojoba) Seed Oil', 'Panthenol',
      'Niacinamide', 'Fragrance', 'Guar Hydroxypropyltrimonium Chloride',
      'Menthol', 'Citric Acid', 'Tocopherol',
      'Sodium Benzoate', 'Trisodium Ethylenediamine Disuccinate',
    ],
  },
];

async function runTest() {
  const results = [];
  let totalIngredients = 0;
  let totalKnown = 0;
  let totalUnknown = 0;

  for (const product of PRODUCTS) {
    const analyzed = buildAnalyzedIngredients(product.inci);
    const report = generateStructuredReport(analyzed, {
      productName: `${product.brand} ${product.name}`,
      claimedCategory: product.productType as any,
    });

    const known = analyzed.filter((i) => i.entry !== null).length;
    const unknown = analyzed.filter((i) => i.entry === null).length;
    totalIngredients += analyzed.length;
    totalKnown += known;
    totalUnknown += unknown;

    results.push({
      product: `${product.brand} ${product.name}`,
      category: product.category,
      type: product.productType,
      ingredients: analyzed.length,
      known,
      unknown,
      unknownList: analyzed.filter((i) => i.entry === null).map((i) => i.displayName),
      overallScore: report.overallScore,
      verdict: report.verdict,
      safety: report.sections.safety.overallRating,
      pregnancySafe: report.sections.safety.pregnancySafe,
      comedogenicRisk: report.sections.comedogenic.riskLevel,
      uvCoverage: report.sections.uvProtection.coverage,
      fungalAcneSafe: report.sections.fungalAcne.isSafe,
      endocrineDisruptors: report.sections.endocrine.hasDisruptors,
      productFit: report.sections.productFit
        ? { fitScore: report.sections.productFit.fitScore, matched: (report.sections.productFit as any).matched?.length ?? 0 }
        : null,
    });
  }

  const coveragePct = totalIngredients > 0 ? Math.round((totalKnown / totalIngredients) * 100) : 0;

  const summary = {
    productsTested: PRODUCTS.length,
    totalIngredients,
    totalKnown,
    totalUnknown,
    coveragePercent: coveragePct,
    results,
  };

  console.log('\n═══════════════════════════════════════════════════════════════════');
  console.log('  20 REAL PRODUCTS — ANALYZER COVERAGE REPORT');
  console.log('═══════════════════════════════════════════════════════════════════\n');
  for (const r of results) {
    const status = r.unknown === 0 ? '✅' : r.unknown <= 2 ? '⚠️' : '❌';
    console.log(
      `${status} ${r.product} [${r.type}] — Score: ${r.overallScore} | ` +
      `Known: ${r.known}/${r.ingredients} | Safety: ${r.safety} | ` +
      `Comedo: ${r.comedogenicRisk} | Fungal: ${r.fungalAcneSafe ? 'safe' : 'risk'} | ` +
      `Endocrine: ${r.endocrineDisruptors ? 'YES' : 'no'}`,
    );
    if (r.unknownList.length > 0) {
      console.log(`   Unknown: ${r.unknownList.slice(0, 5).join(', ')}${r.unknownList.length > 5 ? ' ...' : ''}`);
    }
  }

  console.log('\n────────────────────────────────────────────────────────────────────');
  console.log(`Average Coverage: ${coveragePct}% (${totalKnown}/${totalIngredients})`);
  console.log(`Unknown Ingredients Total: ${totalUnknown}`);
  console.log('────────────────────────────────────────────────────────────────────\n');

  // Write JSON report
  const fs = await import('fs');
  const outPath = new URL('./output/product-test-20-results.json', import.meta.url);
  fs.mkdirSync(new URL('./output', import.meta.url), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2), 'utf-8');
  console.log(`💾 Full report written to: ${outPath.pathname}`);
}

runTest().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
