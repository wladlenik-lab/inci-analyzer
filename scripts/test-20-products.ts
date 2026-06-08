/**
 * Test analyzer on 20 popular skincare products
 * Identifies missing ingredients and generates coverage report
 */

import { analyzeProductLocally } from '../src/services/localAnalysisService';
import { KNOWN_DATABASE } from './scraper/known-database';
import type { UserProfile } from '../src/types';

// TOP-20 Popular skincare products (real INCI lists)
const TEST_PRODUCTS = [
  {
    name: 'CeraVe Hydrating Cleanser',
    brand: 'CeraVe',
    category: 'cleanser',
    inci: 'Aqua/Water/Eau, Glycerin, Cetearyl Alcohol, Phenoxyethanol, Stearyl Alcohol, Cetyl Alcohol, Xanthan Gum, Ethylhexylglycerin, Ceramide NP, Ceramide AP, Ceramide EOP, Sodium Hyaluronate, Sodium Lauroyl Lactylate, Cholesterol, Phytosphingosine, Carbomer, Disodium EDTA',
  },
  {
    name: 'CeraVe Moisturizing Cream',
    brand: 'CeraVe',
    category: 'cream',
    inci: 'Aqua/Water/Eau, Glycerin, Cetearyl Alcohol, Caprylic/Capric Triglyceride, Cetyl Alcohol, Ceteareth-20, Petrolatum, Ceramide NP, Ceramide AP, Ceramide EOP, Sodium Hyaluronate, Phenoxyethanol, Cholesterol, Phytosphingosine, Prunus Amygdalus Dulcis Oil/Sweet Almond Oil, Tocopherol, Ascorbyl Palmitate, PEG-40 Stearate, Glyceryl Stearate, Stearyl Alcohol, Polysorbate 20, Dimethicone, Disodium EDTA, Sodium Lauroyl Lactylate, Carbomer',
  },
  {
    name: 'The Ordinary Niacinamide 10% + Zinc 1%',
    brand: 'The Ordinary',
    category: 'serum',
    inci: 'Aqua/Water/Eau, Niacinamide, Pentylene Glycol, Zinc PCA, Dimethyl Isosorbide, Tamarindus Indica Seed Gum, Xanthan Gum, Isoceteth-20, Ethoxydiglycol, Phenoxyethanol, Chlorphenesin',
  },
  {
    name: 'The Ordinary Hyaluronic Acid 2% + B5',
    brand: 'The Ordinary',
    category: 'serum',
    inci: 'Aqua/Water/Eau, Sodium Hyaluronate, Pentylene Glycol, Propanediol, Sodium Hyaluronate Crosspolymer, Panthenol, Ahnfeltia Concinna Extract, Glycerin, Trisodium Ethylenediamine Disuccinate, Citric Acid, Isoceteth-20, Ethoxydiglycol, Ethylhexylglycerin, Hexylene Glycol, 1,2-Hexanediol, Phenoxyethanol, Caprylyl Glycol',
  },
  {
    name: 'La Roche-Posay Cicaplast Baume B5',
    brand: 'La Roche-Posay',
    category: 'cream',
    inci: 'Aqua/Water/Eau, Hydrogenated Polyisobutene, Dimethicone, Glycerin, Butyrospermum Parkii Butter/Shea Butter, Panthenol, Propanediol, Butylene Glycol, Aluminum Starch Octenylsuccinate, Cetyl PEG/PPG-10/1 Dimethicone, Madecassoside, Copper Gluconate, Manganese Gluconate, Zinc Gluconate, Magnesium Gluconate, Silica, PEG-20 Methyl Glucose Sesquistearate, Tromethamine, Dimethiconol, Hydroxyethylpiperazine Ethane Sulfonic Acid, Disteardimonium Hectorite, Tocopherol, Xanthan Gum, PEG-100 Stearate, Glyceryl Stearate, Disodium EDTA, Sodium Benzoate, Phenoxyethanol',
  },
  {
    name: 'La Roche-Posay Anthelios SPF 50',
    brand: 'La Roche-Posay',
    category: 'spf',
    inci: 'Aqua/Water/Eau, Homosalate, Silica, Ethylhexyl Salicylate, Butyloctyl Salicylate, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Ethylhexyl Triazone, C12-15 Alkyl Benzoate, Diisopropyl Sebacate, Glycerin, Alcohol Denat., Propylene Glycol, Aluminum Starch Octenylsuccinate, Styrene/Acrylates Copolymer, Drometrizole Trisiloxane, Caprylic/Capric Triglyceride, Acrylates/Dimethicone Copolymer, Pentylene Glycol, Terephthalylidene Dicamphor Sulfonic Acid, Triethanolamine, Tocopherol, PEG-8 Laurate, Inulin Lauryl Carbamate, Disodium Stearoyl Glutamate, Isopropyl Lauroyl Sarcosinate, Xanthan Gum, P-Anisic Acid, Caprylyl Glycol, Ethylhexylglycerin, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Trisodium Ethylenediamine Disuccinate, Disodium EDTA',
  },
  {
    name: 'Paula\'s Choice 2% BHA Liquid Exfoliant',
    brand: 'Paula\'s Choice',
    category: 'exfoliant',
    inci: 'Water (Aqua), Methylpropanediol, Butylene Glycol, Salicylic Acid, Polysorbate 20, Green Tea (Camellia Sinensis) Extract, Sodium Hyaluronate, Dipotassium Glycyrrhizate, Allantoin, Panthenol, Sodium Hydroxide, Tetrasodium EDTA',
  },
  {
    name: 'COSRX Advanced Snail 96 Mucin Power Essence',
    brand: 'COSRX',
    category: 'essence',
    inci: 'Snail Secretion Filtrate, Betaine, Butylene Glycol, 1,2-Hexanediol, Sodium Hyaluronate, Panthenol, Arginine, Allantoin, Ethyl Hexanediol, Sodium Polyacrylate, Carbomer, Phenoxyethanol',
  },
  {
    name: 'COSRX Low pH Good Morning Cleanser',
    brand: 'COSRX',
    category: 'cleanser',
    inci: 'Water, Cocamidopropyl Betaine, Sodium Lauroyl Methyl Isethionate, Polysorbate 20, Styrax Japonicus Branch/Fruit/Leaf Extract, Saccharomyces Ferment, Cryptomeria Japonica Leaf Extract, Nelumbo Nucifera Leaf Extract, Pinus Palustris Leaf Extract, Ulmus Davidiana Root Extract, Oenothera Biennis (Evening Primrose) Flower Extract, Pueraria Lobata Root Extract, Melaleuca Alternifolia (Tea Tree) Leaf Oil, Allantoin, Caprylyl Glycol, Ethylhexylglycerin, Betaine Salicylate, Citric Acid, Ethyl Hexanediol, 1,2-Hexanediol, Trisodium Ethylenediamine Disuccinate, Sodium Benzoate, Disodium EDTA',
  },
  {
    name: 'Beauty of Joseon Dynasty Cream',
    brand: 'Beauty of Joseon',
    category: 'cream',
    inci: 'Water, Oryza Sativa (Rice) Bran Water, Glycerin, Panax Ginseng Root Water, Hydrogenated Polydecene, Niacinamide, Hydrogenated Polyisobutene, 1,2-Hexanediol, Cetearyl Olivate, Cyclohexasiloxane, Cetearyl Alcohol, Sorbitan Olivate, Cyclopentasiloxane, Stearyl Alcohol, Stearyl Dimethicone, Polysorbate 60, Glyceryl Stearate, PEG-100 Stearate, Centella Asiatica Extract, Ganoderma Lucidum (Mushroom) Extract, Panax Ginseng Root Extract, Beeswax, Dimethicone, Dimethicone/Vinyl Dimethicone Crosspolymer, Sodium Hyaluronate, Hydroxyethyl Acrylate/Sodium Acryloyldimethyl Taurate Copolymer, Squalane, Carbomer, Arginine, Hydrolyzed Jojoba Esters, Tocopherol, Adenosine, Disodium EDTA, Ethylhexylglycerin, Fragrance',
  },
  {
    name: 'Beauty of Joseon Glow Serum',
    brand: 'Beauty of Joseon',
    category: 'serum',
    inci: 'Propolis Extract, Dipropylene Glycol, Glycerin, Butylene Glycol, Water, Niacinamide, 1,2-Hexanediol, Melia Azadirachta Flower Extract, Melia Azadirachta Leaf Extract, Sodium Hyaluronate, Curcuma Longa (Turmeric) Root Extract, Moringa Oleifera Seed Oil, Ocimum Sanctum Leaf Extract, Theobroma Cacao (Cocoa) Seed Extract, Melaleuca Alternifolia (Tea Tree) Extract, Centella Asiatica Extract, Corallina Officinalis Extract, Lotus Corniculatus Seed Extract, Calophyllum Inophyllum Seed Oil, Betaine Salicylate, Sodium Polyacryloyldimethyl Taurate, Tromethamine, Polyglyceryl-10 Laurate, Pullulan, Tocopherol, Adenosine, Xanthan Gum, Ethylhexylglycerin',
  },
  {
    name: 'Krave Beauty Great Barrier Relief',
    brand: 'Krave Beauty',
    category: 'serum',
    inci: 'Water, Propanediol, Calophyllum Inophyllum Seed Oil (Tamanu), Dipropylene Glycol, Niacinamide, Carthamus Tinctorius (Safflower) Seed Oil, Cetyl Ethylhexanoate, Olea Europaea (Olive) Fruit Oil, Ceramide NP, Ceramide NS, Ceramide AS, Ceramide EOP, Ceramide AP, Squalane, Tocopherol, Phytosphingosine, Stearic Acid, Cetearyl Alcohol, Phytosterols, Sucrose Stearate, Candelilla Cera/Euphorbia Cerifera (Candelilla) Wax/Cire De Candelilla, Sorbitan Isostearate, Glycerin, Sodium Hyaluronate, Oryza Sativa (Rice) Bran Oil, Camellia Sinensis Seed Oil, Vaccinium Vitis-Idaea Seed Oil, Orbignya Oleifera Seed Oil, Hydrogenated Lecithin, Glycine Soja (Soybean) Sterols, Allantoin, Beta-Glucan, Bisabolol, Oryza Sativa (Rice) Lees Extract, Tocopheryl Acetate, Xanthan Gum, Hydroxyethyl Acrylate/Sodium Acryloyldimethyl Taurate Copolymer, Carbomer, Ethylhexylglycerin, Arginine, 1,2-Hexanediol, Disodium EDTA',
  },
  {
    name: 'Krave Beauty Matcha Hemp Hydrating Cleanser',
    brand: 'Krave Beauty',
    category: 'cleanser',
    inci: 'Water, Glycerin, Stearic Acid, Myristic Acid, Lauric Acid, Potassium Hydroxide, Palmitic Acid, Cocamidopropyl Betaine, Sodium Methyl Cocoyl Taurate, Glyceryl Stearate, Stearic Acid, PEG-100 Stearate, Camellia Sinensis (Matcha) Leaf Powder, Cannabis Sativa (Hemp) Seed Oil, Sodium Chloride, Polyquaternium-7, Panthenol, Allantoin, Sodium Phytate, Melaleuca Alternifolia (Tea Tree) Leaf Oil, Centella Asiatica (Cica) Extract, Butylene Glycol, 1,2-Hexanediol, Ethylhexylglycerin, Caprylyl Glycol, Citrus Aurantium Dulcis (Orange) Oil',
  },
  {
    name: 'SKIN1004 Centella Ampoule',
    brand: 'SKIN1004',
    category: 'serum',
    inci: 'Centella Asiatica Extract, Water, 1,2-Hexanediol, Butylene Glycol',
  },
  {
    name: 'Isntree Hyaluronic Acid Watery Sun Gel SPF50+',
    brand: 'Isntree',
    category: 'spf',
    inci: 'Water, Ethylhexyl Methoxycinnamate, Butylene Glycol, Butyloctyl Salicylate, Niacinamide, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Sodium Hyaluronate, Hyaluronic Acid, Hydrolyzed Hyaluronic Acid, Centella Asiatica Extract, Asiaticoside, Madecassic Acid, Asiatic Acid, Palmitoyl Pentapeptide-4, Palmitoyl Tripeptide-1, Palmitoyl Tetrapeptide-7, Camellia Sinensis (Green Tea) Leaf Extract, Chamomilla Recutita (Matricaria) Flower Extract, Thymus Vulgaris (Thyme) Extract, Rosemary Leaf Extract, Houttuynia Cordata Extract, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Adenosine, Allantoin, Panthenol, Glycerin, Dipropylene Glycol, Poly C10-30 Alkyl Acrylate, 1,2-Hexanediol, Tromethamine, Ethylhexylglycerin, Caprylyl Glycol, Dipotassium Glycyrrhizate, Carbomer, Xanthan Gum',
  },
  {
    name: 'Round Lab Birch Juice Moisturizing Sunscreen',
    brand: 'Round Lab',
    category: 'spf',
    inci: 'Water, Dibutyl Adipate, Propanediol, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Polymethylsilsesquioxane, Ethylhexyl Triazone, Niacinamide, Methylene Bis-Benzotriazolyl Tetramethylbutylphenol, Coco-Caprylate/Caprate, Caprylyl Methicone, Diethylhexyl Butamido Triazone, Glycerin, 1,2-Hexanediol, Betula Platyphylla Japonica Juice, Betula Platyphylla Japonica (Birch) Juice, Sodium Hyaluronate, Hyaluronic Acid, Glyceryl Glucoside, Dipotassium Glycyrrhizate, Allantoin, Adenosine, Portulaca Oleracea Extract, Artemisia Annua Extract, Anthemis Nobilis Flower Oil, Thuja Orientalis Extract, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Sodium Stearoyl Glutamate, Polyacrylate Crosspolymer-6, Ethylhexylglycerin, Butylene Glycol, Xanthan Gum, Tromethamine, Sodium Hydroxide, Caprylyl Glycol',
  },
  {
    name: 'Purito Centella Unscented Sunscreen SPF50+',
    brand: 'Purito',
    category: 'spf',
    inci: 'Water, Butyloctyl Salicylate, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Niacinamide, Ethylhexyl Triazone, Isoamyl p-Methoxycinnamate, Diethylhexyl Butamido Triazone, Polysilicone-15, 1,2-Hexanediol, Pentylene Glycol, Centella Asiatica Extract, Glyceryl Stearate, Stearyl Alcohol, Glycerin, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Cetyl Alcohol, Sodium Stearoyl Glutamate, Carbomer, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Ammonium Acryloyldimethyltaurate/VP Copolymer, Adenosine, Dipotassium Glycyrrhizate, Sodium Hyaluronate, Hyaluronic Acid, Madecassoside, Asiaticoside, Asiatic Acid, Madecassic Acid, Ethylhexylglycerin, Tocopherol, Allantoin, Xanthan Gum, Tromethamine',
  },
  {
    name: 'Some By Mi AHA BHA PHA 30 Days Miracle Toner',
    brand: 'Some By Mi',
    category: 'toner',
    inci: 'Water, Butylene Glycol, Dipropylene Glycol, Glycerin, Niacinamide, Melaleuca Alternifolia (Tea Tree) Leaf Extract, Polyglyceryl-4 Caprate, Carica Papaya (Papaya) Fruit Extract, Lens Esculenta (Lentil) Seed Extract, Hamamelis Virginiana (Witch Hazel) Extract, Nelumbo Nucifera Flower Extract, Lotus Flower Extract, Swiftlet Nest Extract, Sodium Hyaluronate, Fructan, Allantoin, Adenosine, Hydroxyethyl Urea, Xylitol, Salicylic Acid, Lactobionic Acid, Citric Acid, Sodium Citrate, 1,2-Hexanediol, Benzyl Glycol, Ethylhexylglycerin, Raspberry Ketone, Mentha Piperita (Peppermint) Oil',
  },
  {
    name: 'Kiehl\'s Ultra Facial Cream',
    brand: 'Kiehl\'s',
    category: 'cream',
    inci: 'Water, Glycerin, Cyclohexasiloxane, Squalane, Bis-PEG-18 Methyl Ether Dimethyl Silane, Cetyl Alcohol, Shorea Stenoptera (Illipe) Seed Butter, Stearyl Alcohol, PEG-100 Stearate, Glyceryl Stearate, Myristyl Myristate, Pentylene Glycol, Octyldodecanol, Arachidyl Alcohol, Sodium Hyaluronate, Persea Gratissima (Avocado) Oil, Sesamum Indicum (Sesame) Seed Oil, Olea Europaea (Olive) Fruit Oil, Oryza Sativa (Rice) Bran Oil, Sodium PCA, Caprylyl Glycol, Tocopherol, Cetearyl Alcohol, Behenyl Alcohol, Arachidyl Glucoside, Carbomer, Xanthan Gum, Sodium Hydroxide, Myristyl Glucoside, Disodium EDTA, Adenosine, Phenoxyethanol',
  },
  {
    name: 'Drunk Elephant T.L.C. Framboos Glycolic Night Serum',
    brand: 'Drunk Elephant',
    category: 'serum',
    inci: 'Water, Glycolic Acid, Butylene Glycol, Glycerin, Sodium Hydroxide, Lactic Acid, Salicylic Acid, Sodium Hyaluronate, Sodium PCA, Aesculus Hippocastanum (Horse Chestnut) Seed Extract, Arnica Montana Flower Extract, Camellia Sinensis (White Tea) Leaf Extract, Saccharomyces Cerevisiae Extract, Silybum Marianum (Milk Thistle) Extract, Vitis Vinifera (Grape) Juice Extract, Opuntia Ficus-Indica (Prickly Pear) Extract, Rubus Nubigenus (Wild Raspberry) Root Extract, Leuconostoc/Radish Root Ferment Filtrate, Phospholipids, Phytosterols, Sodium Lauroyl Lactylate, Tocopheryl Acetate, Disodium EDTA, Phenoxyethanol, Ethylhexylglycerin, Xanthan Gum',
  },
];

const DEFAULT_PROFILE: UserProfile = {
  skinType: 'combination',
  sensitivity: 'medium',
  concerns: ['hydration', 'pore_minimizing'],
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'system',
  notificationsEnabled: false,
};

async function runTests() {
  console.log('='.repeat(70));
  console.log('INCI Analyzer — Testing 20 Popular Products');
  console.log('='.repeat(70));

  let totalIngredients = 0;
  let knownIngredients = 0;
  const unknownSet = new Set<string>();
  const productResults: {
    name: string;
    total: number;
    known: number;
    unknown: number;
    score: number;
  }[] = [];

  for (const product of TEST_PRODUCTS) {
    console.log(`\n🧴 Testing: ${product.name}`);
    
    try {
      const result = await analyzeProductLocally(
        product.inci,
        product.category,
        product.name,
        DEFAULT_PROFILE
      );

      const total = result.ingredients.length;
      const known = result.ingredients.filter(i => i.rating !== 'unknown').length;
      const unknown = total - known;

      totalIngredients += total;
      knownIngredients += known;
      
      result.ingredients
        .filter(i => i.rating === 'unknown')
        .forEach(i => unknownSet.add(i.name));

      productResults.push({
        name: product.name,
        total,
        known,
        unknown,
        score: result.overallScore,
      });

      console.log(`   Total: ${total}, Known: ${known}, Unknown: ${unknown}, Score: ${result.overallScore}`);
      if (unknown > 0) {
        const unknownNames = result.ingredients
          .filter(i => i.rating === 'unknown')
          .map(i => i.name)
          .slice(0, 5);
        console.log(`   Missing: ${unknownNames.join(', ')}${unknown > 5 ? '...' : ''}`);
      }
    } catch (err) {
      console.error(`   ❌ Error analyzing ${product.name}:`, err);
    }
  }

  console.log('\n' + '='.repeat(70));
  console.log('SUMMARY REPORT');
  console.log('='.repeat(70));

  console.log('\n📊 Coverage Statistics:');
  console.log(`   Total ingredients analyzed: ${totalIngredients}`);
  console.log(`   Known (Tier 1): ${knownIngredients}`);
  console.log(`   Unknown: ${unknownSet.size}`);
  console.log(`   Coverage: ${((knownIngredients / totalIngredients) * 100).toFixed(1)}%`);

  console.log('\n📋 Per-Product Results:');
  for (const r of productResults) {
    const pct = ((r.known / r.total) * 100).toFixed(0);
    const bar = '█'.repeat(Math.round(pct as unknown as number / 5)) + '░'.repeat(20 - Math.round(pct as unknown as number / 5));
    console.log(`   ${r.name.slice(0, 35).padEnd(37)} ${bar} ${pct}% (${r.known}/${r.total}) Score: ${r.score}`);
  }

  console.log('\n❌ Top Unknown Ingredients (need to be added):');
  const sortedUnknown = Array.from(unknownSet).slice(0, 30);
  sortedUnknown.forEach((name, i) => {
    console.log(`   ${(i + 1).toString().padStart(2)}. ${name}`);
  });

  console.log('\n💡 Recommendations:');
  if (unknownSet.size > 50) {
    console.log('   • High number of unknowns — prioritize adding most common ingredients');
    console.log('   • Focus on botanical extracts, complex polymers, and esters');
  }
  const lowCoverage = productResults.filter(r => (r.known / r.total) < 0.5);
  if (lowCoverage.length > 0) {
    console.log(`   • ${lowCoverage.length} products have <50% coverage — needs attention`);
  }

  return {
    totalIngredients,
    knownIngredients,
    unknownCount: unknownSet.size,
    coverage: knownIngredients / totalIngredients,
    unknownList: Array.from(unknownSet),
    products: productResults,
  };
}

// Run if executed directly
if (require.main === module) {
  runTests().then((results) => {
    console.log('\n' + '='.repeat(70));
    console.log('Test complete!');
    console.log('='.repeat(70));
    
    // Save results to JSON
    const fs = require('fs');
    const outputPath = './scripts/output/test-20-products.json';
    fs.mkdirSync('./scripts/output', { recursive: true });
    fs.writeFileSync(outputPath, JSON.stringify(results, null, 2));
    console.log(`\nResults saved to: ${outputPath}`);
    
    process.exit(0);
  }).catch((err) => {
    console.error('Test failed:', err);
    process.exit(1);
  });
}

export { runTests, TEST_PRODUCTS };
