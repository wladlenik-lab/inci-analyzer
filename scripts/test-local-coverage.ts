/**
 * Local ingredient coverage test — without Supabase dependency
 * Tests KNOWN_DATABASE coverage on popular product INCI lists
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { KNOWN_DATABASE } from './scraper/known-database';
import { normalizeInci } from '../src/utils/inciParser';

// TOP-20 Popular products INCI lists
const TEST_PRODUCTS = [
  {
    name: 'CeraVe Hydrating Cleanser',
    inci: 'Aqua/Water/Eau, Glycerin, Cetearyl Alcohol, Phenoxyethanol, Stearyl Alcohol, Cetyl Alcohol, Xanthan Gum, Ethylhexylglycerin, Ceramide NP, Ceramide AP, Ceramide EOP, Sodium Hyaluronate, Sodium Lauroyl Lactylate, Cholesterol, Phytosphingosine, Carbomer, Disodium EDTA',
  },
  {
    name: 'CeraVe Moisturizing Cream',
    inci: 'Aqua/Water/Eau, Glycerin, Cetearyl Alcohol, Caprylic/Capric Triglyceride, Cetyl Alcohol, Ceteareth-20, Petrolatum, Ceramide NP, Ceramide AP, Ceramide EOP, Sodium Hyaluronate, Phenoxyethanol, Cholesterol, Phytosphingosine, Prunus Amygdalus Dulcis Oil/Sweet Almond Oil, Tocopherol, Ascorbyl Palmitate, PEG-40 Stearate, Glyceryl Stearate, Stearyl Alcohol, Polysorbate 20, Dimethicone, Disodium EDTA, Sodium Lauroyl Lactylate, Carbomer',
  },
  {
    name: 'The Ordinary Niacinamide 10% + Zinc 1%',
    inci: 'Aqua/Water/Eau, Niacinamide, Pentylene Glycol, Zinc PCA, Dimethyl Isosorbide, Tamarindus Indica Seed Gum, Xanthan Gum, Isoceteth-20, Ethoxydiglycol, Phenoxyethanol, Chlorphenesin',
  },
  {
    name: 'La Roche-Posay Cicaplast Baume B5',
    inci: 'Aqua/Water/Eau, Hydrogenated Polyisobutene, Dimethicone, Glycerin, Butyrospermum Parkii Butter/Shea Butter, Panthenol, Propanediol, Butylene Glycol, Aluminum Starch Octenylsuccinate, Cetyl PEG/PPG-10/1 Dimethicone, Madecassoside, Copper Gluconate, Manganese Gluconate, Zinc Gluconate, Magnesium Gluconate, Silica, PEG-20 Methyl Glucose Sesquistearate, Tromethamine, Dimethiconol, Hydroxyethylpiperazine Ethane Sulfonic Acid, Disteardimonium Hectorite, Tocopherol, Xanthan Gum, PEG-100 Stearate, Glyceryl Stearate, Disodium EDTA, Sodium Benzoate, Phenoxyethanol',
  },
  {
    name: 'Paula\'s Choice 2% BHA Liquid',
    inci: 'Water (Aqua), Methylpropanediol, Butylene Glycol, Salicylic Acid, Polysorbate 20, Green Tea (Camellia Sinensis) Extract, Sodium Hyaluronate, Dipotassium Glycyrrhizate, Allantoin, Panthenol, Sodium Hydroxide, Tetrasodium EDTA',
  },
  {
    name: 'COSRX Snail 96 Mucin Essence',
    inci: 'Snail Secretion Filtrate, Betaine, Butylene Glycol, 1,2-Hexanediol, Sodium Hyaluronate, Panthenol, Arginine, Allantoin, Ethyl Hexanediol, Sodium Polyacrylate, Carbomer, Phenoxyethanol',
  },
  {
    name: 'COSRX Low pH Good Morning Cleanser',
    inci: 'Water, Cocamidopropyl Betaine, Sodium Lauroyl Methyl Isethionate, Polysorbate 20, Styrax Japonicus Branch/Fruit/Leaf Extract, Saccharomyces Ferment, Cryptomeria Japonica Leaf Extract, Nelumbo Nucifera Leaf Extract, Pinus Palustris Leaf Extract, Ulmus Davidiana Root Extract, Oenothera Biennis Flower Extract, Pueraria Lobata Root Extract, Melaleuca Alternifolia Leaf Oil, Allantoin, Caprylyl Glycol, Ethylhexylglycerin, Betaine Salicylate, Citric Acid, Ethyl Hexanediol, 1,2-Hexanediol, Trisodium Ethylenediamine Disuccinate, Sodium Benzoate, Disodium EDTA',
  },
  {
    name: 'Beauty of Joseon Dynasty Cream',
    inci: 'Water, Oryza Sativa Bran Water, Glycerin, Panax Ginseng Root Water, Hydrogenated Polydecene, Niacinamide, Hydrogenated Polyisobutene, 1,2-Hexanediol, Cetearyl Olivate, Cyclohexasiloxane, Cetearyl Alcohol, Sorbitan Olivate, Cyclopentasiloxane, Stearyl Alcohol, Stearyl Dimethicone, Polysorbate 60, Glyceryl Stearate, PEG-100 Stearate, Centella Asiatica Extract, Ganoderma Lucidum Extract, Panax Ginseng Root Extract, Beeswax, Dimethicone, Dimethicone/Vinyl Dimethicone Crosspolymer, Sodium Hyaluronate, Hydroxyethyl Acrylate/Sodium Acryloyldimethyl Taurate Copolymer, Squalane, Carbomer, Arginine, Hydrolyzed Jojoba Esters, Tocopherol, Adenosine, Disodium EDTA, Ethylhexylglycerin, Fragrance',
  },
  {
    name: 'SKIN1004 Centella Ampoule',
    inci: 'Centella Asiatica Extract, Water, 1,2-Hexanediol, Butylene Glycol',
  },
  {
    name: 'Kiehl\'s Ultra Facial Cream',
    inci: 'Water, Glycerin, Cyclohexasiloxane, Squalane, Bis-PEG-18 Methyl Ether Dimethyl Silane, Cetyl Alcohol, Shorea Stenoptera Seed Butter, Stearyl Alcohol, PEG-100 Stearate, Glyceryl Stearate, Myristyl Myristate, Pentylene Glycol, Octyldodecanol, Arachidyl Alcohol, Sodium Hyaluronate, Persea Gratissima Oil, Sesamum Indicum Seed Oil, Olea Europaea Fruit Oil, Oryza Sativa Bran Oil, Sodium PCA, Caprylyl Glycol, Tocopherol, Cetearyl Alcohol, Behenyl Alcohol, Arachidyl Glucoside, Carbomer, Xanthan Gum, Sodium Hydroxide, Myristyl Glucoside, Disodium EDTA, Adenosine, Phenoxyethanol',
  },
  {
    name: 'Drunk Elephant Framboos Night Serum',
    inci: 'Water, Glycolic Acid, Butylene Glycol, Glycerin, Sodium Hydroxide, Lactic Acid, Salicylic Acid, Sodium Hyaluronate, Sodium PCA, Aesculus Hippocastanum Seed Extract, Arnica Montana Flower Extract, Camellia Sinensis Leaf Extract, Saccharomyces Cerevisiae Extract, Silybum Marianum Extract, Vitis Vinifera Juice Extract, Opuntia Ficus-Indica Extract, Rubus Nubigenus Root Extract, Leuconostoc/Radish Root Ferment Filtrate, Phospholipids, Phytosterols, Sodium Lauroyl Lactylate, Tocopheryl Acetate, Disodium EDTA, Phenoxyethanol, Ethylhexylglycerin, Xanthan Gum',
  },
  {
    name: 'La Roche-Posay Anthelios SPF 50',
    inci: 'Aqua/Water/Eau, Homosalate, Silica, Ethylhexyl Salicylate, Butyloctyl Salicylate, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Ethylhexyl Triazone, C12-15 Alkyl Benzoate, Diisopropyl Sebacate, Glycerin, Alcohol Denat., Propylene Glycol, Aluminum Starch Octenylsuccinate, Styrene/Acrylates Copolymer, Drometrizole Trisiloxane, Caprylic/Capric Triglyceride, Acrylates/Dimethicone Copolymer, Pentylene Glycol, Terephthalylidene Dicamphor Sulfonic Acid, Triethanolamine, Tocopherol, PEG-8 Laurate, Inulin Lauryl Carbamate, Disodium Stearoyl Glutamate, Isopropyl Lauroyl Sarcosinate, Xanthan Gum, P-Anisic Acid, Caprylyl Glycol, Ethylhexylglycerin, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Trisodium Ethylenediamine Disuccinate, Disodium EDTA',
  },
  {
    name: 'Isntree Hyaluronic Sun Gel SPF50+',
    inci: 'Water, Ethylhexyl Methoxycinnamate, Butylene Glycol, Butyloctyl Salicylate, Niacinamide, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Sodium Hyaluronate, Hyaluronic Acid, Hydrolyzed Hyaluronic Acid, Centella Asiatica Extract, Asiaticoside, Madecassic Acid, Asiatic Acid, Palmitoyl Pentapeptide-4, Palmitoyl Tripeptide-1, Palmitoyl Tetrapeptide-7, Camellia Sinensis Leaf Extract, Chamomilla Recutita Flower Extract, Thymus Vulgaris Extract, Rosemary Leaf Extract, Houttuynia Cordata Extract, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Adenosine, Allantoin, Panthenol, Glycerin, Dipropylene Glycol, Poly C10-30 Alkyl Acrylate, 1,2-Hexanediol, Tromethamine, Ethylhexylglycerin, Caprylyl Glycol, Dipotassium Glycyrrhizate, Carbomer, Xanthan Gum',
  },
  {
    name: 'Purito Centella Sunscreen SPF50+',
    inci: 'Water, Butyloctyl Salicylate, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Niacinamide, Ethylhexyl Triazone, Isoamyl p-Methoxycinnamate, Diethylhexyl Butamido Triazone, Polysilicone-15, 1,2-Hexanediol, Pentylene Glycol, Centella Asiatica Extract, Glyceryl Stearate, Stearyl Alcohol, Glycerin, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Cetyl Alcohol, Sodium Stearoyl Glutamate, Carbomer, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Ammonium Acryloyldimethyltaurate/VP Copolymer, Adenosine, Dipotassium Glycyrrhizate, Sodium Hyaluronate, Hyaluronic Acid, Madecassoside, Asiaticoside, Asiatic Acid, Madecassic Acid, Ethylhexylglycerin, Tocopherol, Allantoin, Xanthan Gum, Tromethamine',
  },
  {
    name: 'Some By Mi AHA BHA PHA Toner',
    inci: 'Water, Butylene Glycol, Dipropylene Glycol, Glycerin, Niacinamide, Melaleuca Alternifolia Leaf Extract, Polyglyceryl-4 Caprate, Carica Papaya Fruit Extract, Lens Esculenta Seed Extract, Hamamelis Virginiana Extract, Nelumbo Nucifera Flower Extract, Lotus Flower Extract, Swiftlet Nest Extract, Sodium Hyaluronate, Fructan, Allantoin, Adenosine, Hydroxyethyl Urea, Xylitol, Salicylic Acid, Lactobionic Acid, Citric Acid, Sodium Citrate, 1,2-Hexanediol, Benzyl Glycol, Ethylhexylglycerin, Raspberry Ketone, Mentha Piperita Oil',
  },
];

// Simple name cleaning function (no external deps)
function cleanName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\d+[\.,]?\d*\s*%/g, '')
    .replace(/\*/g, '')
    .trim();
}

function checkIngredient(name: string): { name: string; known: boolean; entry?: any } {
  const cleaned = cleanName(name);
  const entry = KNOWN_DATABASE[cleaned];
  return { name, known: !!entry, entry };
}

function analyzeProduct(inci: string): { total: number; known: number; unknown: number; unknownNames: string[] } {
  const names = inci.split(',').map(s => s.trim()).filter(Boolean);
  const results = names.map(checkIngredient);
  
  return {
    total: results.length,
    known: results.filter(r => r.known).length,
    unknown: results.filter(r => !r.known).length,
    unknownNames: results.filter(r => !r.known).map(r => r.name),
  };
}

function runTests() {
  console.log('='.repeat(75));
  console.log('INCI Analyzer — Testing 15 Popular Products (Local DB Only)');
  console.log('='.repeat(75));

  let totalIngredients = 0;
  let knownIngredients = 0;
  const allUnknown = new Set<string>();
  const productResults: any[] = [];

  for (const product of TEST_PRODUCTS) {
    const result = analyzeProduct(product.inci);
    
    totalIngredients += result.total;
    knownIngredients += result.known;
    result.unknownNames.forEach(n => allUnknown.add(n));

    productResults.push({
      name: product.name,
      ...result,
    });

    const pct = ((result.known / result.total) * 100).toFixed(0);
    const bar = '█'.repeat(parseInt(pct) / 5) + '░'.repeat(20 - parseInt(pct) / 5);
    console.log(`${product.name.slice(0, 35).padEnd(37)} ${bar} ${pct}% (${result.known}/${result.total})`);
    
    if (result.unknown > 0) {
      console.log(`  Missing: ${result.unknownNames.slice(0, 5).join(', ')}${result.unknown > 5 ? '...' : ''}`);
    }
  }

  console.log('\n' + '='.repeat(75));
  console.log('SUMMARY');
  console.log('='.repeat(75));
  console.log(`Total ingredients:    ${totalIngredients}`);
  console.log(`Known (in KNOWN_DB):  ${knownIngredients}`);
  console.log(`Unknown:              ${allUnknown.size}`);
  console.log(`Coverage:             ${((knownIngredients / totalIngredients) * 100).toFixed(1)}%`);

  console.log('\n❌ Top Missing Ingredients (to add to KNOWN_DB):');
  Array.from(allUnknown).slice(0, 40).forEach((name, i) => {
    console.log(`  ${(i + 1).toString().padStart(2)}. ${name}`);
  });

  // Save report
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const outputDir = path.join(__dirname, 'output');
  fs.mkdirSync(outputDir, { recursive: true });

  const report = {
    date: new Date().toISOString(),
    totalIngredients,
    knownIngredients,
    unknownCount: allUnknown.size,
    coverage: knownIngredients / totalIngredients,
    products: productResults,
    unknownList: Array.from(allUnknown).sort(),
  };

  fs.writeFileSync(path.join(outputDir, 'test-coverage-report.json'), JSON.stringify(report, null, 2));
  console.log(`\n📄 Report saved to: ${outputDir}/test-coverage-report.json`);

  return report;
}

runTests();
