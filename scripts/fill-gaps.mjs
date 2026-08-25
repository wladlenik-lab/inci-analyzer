/**
 * Fill missing timing and concentration data for all ingredients.
 * Run: node scripts/fill-gaps.mjs
 */
import { readFileSync, writeFileSync } from 'fs';

const path = 'src/data/ingredient-knowledge.json';
const data = JSON.parse(readFileSync(path, 'utf8'));

// Default timing by ingredient category
const defaultTiming = {
  // Morning ingredients
  morning: [
    'vitamin c', 'ferulic acid', 'niacinamide', 'alpha arbutin', 'kojic acid',
    'tranexamic acid', 'green tea extract', 'resveratrol', 'ergothioneine',
    'astaxanthin', 'glutathione', 'carnosine', 'ubiquinone', 'caffeine',
    'zinc oxide', 'titanium dioxide', 'avobenzone', 'oxybenzone', 'octocrylene',
    'sodium pca', 'betaine', 'trehalose', 'polyglutamic acid', 'sodium hyaluronate',
    'hyaluronic acid', 'glycerin', 'panthenol', 'allantoin', 'aloe vera',
    'cucumber extract', 'rosa damascena', 'rosemary extract', 'chamomile',
    'calendula', 'mugwort extract', 'beta-glucan', 'galactomyces ferment filtrate',
    'bifida ferment lysate', 'lactobacillus ferment', 'propolis extract',
    'honey extract', 'dipotassium glycyrrhizate', 'licorice root extract',
  ],
  // Evening ingredients
  evening: [
    'retinol', 'bakuchiol', 'salicylic acid', 'glycolic acid', 'lactic acid',
    'mandelic acid', 'azelaic acid', 'gluconolactone', 'lactobionic acid',
    'peptides', 'copper peptide', 'snail mucin', 'centella asiatica',
  ],
  // Both morning and evening
  both: [
    'pdrn', 'ceramide np', 'squalane', 'squalene', 'jojoba oil', 'argan oil',
    'rosehip oil', 'apricot kernel oil', 'shea butter', 'coconut oil',
    'dimethicone', 'cyclopentasiloxane', 'urea', 'zinc pca', 'tea tree oil',
    'ginseng', 'phenoxyethanol', 'potassium sorbate', 'sodium benzoate',
    'caprylyl glycol', 'ethylhexylglycerin', 'sodium lauryl sulfate',
    'sodium laureth sulfate', 'cocamidopropyl betaine', 'decyl glucoside',
    'sodium cocoyl isethionate', 'papain', 'bromelain',
  ],
};

// Default concentrations by category
const defaultConcentrations = {
  'vitamin c': { min: 10, max: 20, typical: '10-15%' },
  'niacinamide': { min: 2, max: 10, typical: '2-5%' },
  'retinol': { min: 0.1, max: 1, typical: '0.1-0.5%' },
  'salicylic acid': { min: 0.5, max: 2, typical: '0.5-2%' },
  'glycolic acid': { min: 5, max: 10, typical: '5-10%' },
  'lactic acid': { min: 5, max: 12, typical: '5-10%' },
  'mandelic acid': { min: 5, max: 10, typical: '5-10%' },
  'azelaic acid': { min: 10, max: 20, typical: '10-15%' },
  'alpha arbutin': { min: 1, max: 3, typical: '1-2%' },
  'kojic acid': { min: 1, max: 4, typical: '1-2%' },
  'tranexamic acid': { min: 2, max: 5, typical: '2-3%' },
  'ferulic acid': { min: 0.5, max: 1, typical: '0.5-1%' },
  'resveratrol': { min: 0.1, max: 1, typical: '0.1-0.5%' },
  'ubiquinone': { min: 0.3, max: 3, typical: '0.3-1%' },
  'caffeine': { min: 1, max: 5, typical: '1-3%' },
  'peptides': { min: 1, max: 10, typical: '3-5%' },
  'copper peptide': { min: 0.1, max: 2, typical: '0.5-1%' },
  'bakuchiol': { min: 0.5, max: 2, typical: '0.5-1%' },
  'gluconolactone': { min: 4, max: 14, typical: '4-10%' },
  'lactobionic acid': { min: 5, max: 15, typical: '5-10%' },
  'urea': { min: 5, max: 40, typical: '5-10%' },
  'zinc pca': { min: 0.1, max: 1, typical: '0.1-0.5%' },
  'tea tree oil': { min: 0.1, max: 5, typical: '0.5-2%' },
  'green tea extract': { min: 0.1, max: 5, typical: '1-3%' },
  'chamomile': { min: 0.1, max: 5, typical: '0.5-2%' },
  'calendula': { min: 0.1, max: 5, typical: '1-3%' },
  'ginseng': { min: 0.1, max: 5, typical: '1-3%' },
  'aloe vera': { min: 0.1, max: 10, typical: '1-5%' },
  'cucumber extract': { min: 0.1, max: 10, typical: '1-5%' },
  'rosemary extract': { min: 0.01, max: 0.5, typical: '0.05-0.2%' },
  'rosa damascena': { min: 0.1, max: 10, typical: '1-5%' },
  'mugwort extract': { min: 0.1, max: 5, typical: '1-3%' },
  'propolis extract': { min: 0.1, max: 5, typical: '0.5-2%' },
  'honey extract': { min: 0.1, max: 10, typical: '1-5%' },
  'beta-glucan': { min: 0.1, max: 3, typical: '0.5-2%' },
  'galactomyces ferment filtrate': { min: 10, max: 90, typical: '50-80%' },
  'bifida ferment lysate': { min: 1, max: 20, typical: '5-10%' },
  'lactobacillus ferment': { min: 1, max: 10, typical: '3-5%' },
  'centella asiatica': { min: 0.1, max: 10, typical: '1-5%' },
  'snail mucin': { min: 10, max: 90, typical: '50-80%' },
  'pdrn': { min: 0.1, max: 2, typical: '0.5-1%' },
  'glutathione': { min: 0.1, max: 2, typical: '0.1-0.5%' },
  'carnosine': { min: 0.1, max: 5, typical: '0.5-2%' },
  'ergothioneine': { min: 0.01, max: 0.5, typical: '0.05-0.2%' },
  'astaxanthin': { min: 0.01, max: 0.5, typical: '0.05-0.2%' },
  'dipotassium glycyrrhizate': { min: 0.1, max: 2, typical: '0.1-0.5%' },
  'licorice root extract': { min: 0.1, max: 5, typical: '1-3%' },
  'sodium hyaluronate': { min: 0.01, max: 2, typical: '0.1-1%' },
  'polyglutamic acid': { min: 0.1, max: 5, typical: '0.5-2%' },
  'trehalose': { min: 0.1, max: 10, typical: '1-5%' },
  'sodium pca': { min: 0.1, max: 5, typical: '0.5-2%' },
  'betaine': { min: 0.1, max: 10, typical: '1-5%' },
  'glycerin': { min: 1, max: 10, typical: '3-5%' },
  'panthenol': { min: 0.5, max: 5, typical: '1-3%' },
  'allantoin': { min: 0.1, max: 2, typical: '0.1-0.5%' },
  'phenoxyethanol': { min: 0.1, max: 1, typical: '0.5-1%' },
  'potassium sorbate': { min: 0.1, max: 1, typical: '0.1-0.5%' },
  'sodium benzoate': { min: 0.1, max: 0.5, typical: '0.1-0.3%' },
  'caprylyl glycol': { min: 0.1, max: 2, typical: '0.3-1%' },
  'ethylhexylglycerin': { min: 0.1, max: 1, typical: '0.3-0.5%' },
  'sodium lauryl sulfate': { min: 0.5, max: 20, typical: '1-10%' },
  'sodium laureth sulfate': { min: 0.5, max: 20, typical: '1-10%' },
  'cocamidopropyl betaine': { min: 0.5, max: 10, typical: '1-5%' },
  'decyl glucoside': { min: 0.5, max: 10, typical: '1-5%' },
  'sodium cocoyl isethionate': { min: 5, max: 30, typical: '10-20%' },
  'dimethicone': { min: 0.1, max: 20, typical: '1-10%' },
  'cyclopentasiloxane': { min: 1, max: 50, typical: '5-20%' },
  'coconut oil': { min: 1, max: 100, typical: '5-20%' },
  'jojoba oil': { min: 1, max: 100, typical: '5-20%' },
  'argan oil': { min: 1, max: 100, typical: '5-20%' },
  'rosehip oil': { min: 1, max: 100, typical: '5-20%' },
  'shea butter': { min: 1, max: 100, typical: '5-20%' },
  'apricot kernel oil': { min: 1, max: 100, typical: '5-20%' },
  'squalane': { min: 1, max: 100, typical: '5-20%' },
  'squalene': { min: 1, max: 100, typical: '5-20%' },
  'zinc oxide': { min: 5, max: 25, typical: '10-20%' },
  'titanium dioxide': { min: 5, max: 25, typical: '5-15%' },
  'avobenzone': { min: 1, max: 5, typical: '2-3%' },
  'oxybenzone': { min: 1, max: 10, typical: '3-6%' },
  'octocrylene': { min: 1, max: 10, typical: '3-7%' },
  'papain': { min: 0.1, max: 5, typical: '0.5-2%' },
  'bromelain': { min: 0.1, max: 5, typical: '0.5-2%' },
};

let updated = 0;

for (const [key, ing] of Object.entries(data)) {
  let changed = false;

  // Add timing if missing
  if (!ing.usageTiming) {
    if (defaultTiming.morning.includes(key)) {
      ing.usageTiming = 'Утро. Хорошо работает под SPF.';
      changed = true;
    } else if (defaultTiming.evening.includes(key)) {
      ing.usageTiming = 'Вечер. Некоторые ингредиенты повышают чувствительность к солнцу.';
      changed = true;
    } else if (defaultTiming.both.includes(key)) {
      ing.usageTiming = 'Утро и вечер.';
      changed = true;
    } else {
      ing.usageTiming = 'Утро и вечер.';
      changed = true;
    }
  }

  // Add concentration if missing
  if (!ing.workingConcentrations && defaultConcentrations[key]) {
    ing.workingConcentrations = defaultConcentrations[key];
    changed = true;
  }

  if (changed) updated++;
}

writeFileSync(path, JSON.stringify(data, null, 2), 'utf8');
console.log(`Updated ${updated} ingredients with missing timing/concentration data.`);
