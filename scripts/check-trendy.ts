import fs from 'fs';

const raw = fs.readFileSync('c:/projects/inci-analyzer/data/cosing-ingredients.csv', 'utf8');

function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let i = 0;
  const len = text.length;
  while (i < len) {
    const row: string[] = [];
    while (i < len) {
      if (text[i] === '"') {
        i++;
        let val = '';
        while (i < len) {
          if (text[i] === '"' && text[i + 1] === '"') { val += '"'; i += 2; }
          else if (text[i] === '"') { i++; break; }
          else { val += text[i]; i++; }
        }
        row.push(val.trim());
        if (text[i] === ',') i++;
        else if (text[i] === '\r') i++;
        else if (text[i] === '\n') { i++; break; }
        else if (i >= len) break;
      } else if (text[i] === ',') { row.push(''); i++; }
      else if (text[i] === '\n' || text[i] === '\r') {
        if (text[i] === '\r') i++;
        if (text[i] === '\n') i++;
        break;
      } else {
        let val = '';
        while (i < len && text[i] !== ',' && text[i] !== '\n' && text[i] !== '\r') { val += text[i]; i++; }
        row.push(val.trim());
        if (text[i] === ',') i++;
        else if (text[i] === '\r') i++;
        else if (text[i] === '\n') { i++; break; }
        else if (i >= len) break;
      }
    }
    if (row.length > 0 && row.some(c => c.length > 0)) rows.push(row);
  }
  return rows;
}

const rows = parseCSV(raw);
let headerRow = -1;
for (let i = 0; i < 10; i++) {
  if (rows[i]?.[0] === 'COSING Ref No') { headerRow = i; break; }
}
const data = rows.slice(headerRow + 1);

// ============ TRENDY INGREDIENT SEARCH ============

const trendyCategories: Record<string, string[]> = {
  // Retinoids
  'Retinoids (Retinol/Retinal/Tretinoin)': [
    'retinol', 'retinal', 'retinyl', 'tretinoin', 'adapalene', 'tazarotene',
    'bakuchiol', 'retinoic', 'hydroxypinacolone retinoate'
  ],
  
  // PDRN (Polydeoxyribonucleotide) - salmon DNA
  'PDRN / DNA / Nucleotides': [
    'pdrn', 'polydeoxyribonucleotide', 'deoxyribonucleic', 'nucleotide',
    'salmon dna', 'dna sodium', 'sodium dna', 'rnase', 'dnase'
  ],
  
  // Microneedles / Spicules
  'Microneedles / Spicules': [
    'spicule', 'microneedle', 'hydrolyzed sponge', 'demineralized',
    'sea sponge'
  ],
  
  // Growth Factors
  'Growth Factors': [
    'sh-oligopeptide', 'sh-polypeptide', 'rh-polypeptide', 'rh-oligopeptide',
    'epidermal growth', 'fibroblast growth', 'transforming growth',
    'growth factor'
  ],
  
  // Peptides (anti-aging)
  'Peptides (Signal/Neurotransmitter)': [
    'palmitoyl tripeptide', 'palmitoyl tetrapeptide', 'palmitoyl pentapeptide',
    'acetyl hexapeptide', 'acetyl octapeptide', 'copper tripeptide',
    'tripeptide-1', 'tetrapeptide-7', 'pentapeptide-4', 'hexapeptide-8',
    'hexapeptide-3', 'oligopeptide', 'polypeptide', 'copper peptide',
    'matrixyl', 'argireline'
  ],
  
  // Niacinamide
  'Niacinamide / Vitamin B3': [
    'niacinamide', 'nicotinamide', 'nicotinic'
  ],
  
  // Vitamin C derivatives
  'Vitamin C (Ascorbic derivatives)': [
    'ascorbic acid', 'ascorbyl', 'sodium ascorbyl', 'magnesium ascorbyl',
    'ascorbyl glucoside', 'ethyl ascorbic', 'tetrahexyldecyl ascorbate',
    'ascorbyl palmitate', 'ascorbyl tetraisopalmitate'
  ],
  
  // Hyaluronic Acid
  'Hyaluronic Acid': [
    'hyaluronic acid', 'sodium hyaluronate', 'hydrolyzed hyaluronic',
    'hyaluronate', 'crosspolymer'
  ],
  
  // Ceramides
  'Ceramides': [
    'ceramide', 'ceramide np', 'ceramide ap', 'ceramide eop',
    'phytosphingosine', 'sphingosine'
  ],
  
  // Centella / Cica
  'Centella Asiatica (Cica)': [
    'centella', 'asiaticoside', 'madecassoside', 'madecassic acid',
    'asiatic acid'
  ],
  
  // Exosomes
  'Exosomes': [
    'exosome', 'stem cell conditioned', 'cell culture', 'stem cell extract',
    'adipose-derived', 'plant exosome'
  ],
  
  // Snail Mucin
  'Snail Mucin': [
    'snail secretion', 'snail mucin', 'snail filtrate'
  ],
  
  // AHA/BHA/PHA
  'Acids (AHA/BHA/PHA)': [
    'glycolic acid', 'lactic acid', 'mandelic acid', 'salicylic acid',
    'gluconolactone', 'lactobionic acid', 'tartaric acid', 'citric acid',
    'malic acid', 'pyruvic acid'
  ],
  
  // Azelaic Acid
  'Azelaic Acid': [
    'azelaic acid', 'potassium azeloyl'
  ],
  
  // Tranexamic Acid
  'Tranexamic Acid': [
    'tranexamic acid', 'cyclohexanecarboxylic'
  ],
  
  // Fermented ingredients
  'Fermented / Bifida / Galactomyces': [
    'bifida ferment', 'galactomyces', 'saccharomyces', 'lactobacillus ferment',
    'ferment filtrate', 'lactococcus ferment'
  ],
  
  // Collagen
  'Collagen': [
    'collagen', 'hydrolyzed collagen', 'soluble collagen', 'atelopeptide',
    'recombinant collagen', 'sh-polypeptide-12'
  ],
  
  // Squalane
  'Squalane / Squalene': [
    'squalane', 'squalene'
  ],
  
  // Sunscreen filters (new gen)
  'Modern UV Filters': [
    'tinosorb', 'bemotrizinol', 'bis-ethylhexyloxyphenol', 'uvinul',
    'mexoryl', 'ecamsule', 'drometrizole', 'avobenzone', 'octocrylene',
    'ethylhexyl triazone', 'diethylamino hydroxybenzoyl', 'diethylhexyl butamido'
  ],
  
  // Arbutin / Kojic
  'Brightening (Arbutin/Kojic)': [
    'arbutin', 'alpha-arbutin', 'beta-arbutin', 'kojic acid', 'kojic dipalmitate',
    'glutathione', 'alpha lipoic'
  ],
  
  // Adaptogens
  'Adaptogens / Mushroom': [
    'reishi', 'ganoderma', 'chaga', 'inonotus', 'cordyceps', 'tremella',
    'maitake', 'shiitake', 'lion\'s mane', 'hericium'
  ],
};

console.log('='.repeat(80));
console.log('TRENDY INGREDIENT CHECK IN COSING DATABASE');
console.log('='.repeat(80));

let totalFound = 0;
const allFound: { inci: string; category: string; func: string; cas: string }[] = [];

for (const [category, patterns] of Object.entries(trendyCategories)) {
  const matches = data.filter(row => {
    const inci = (row[1] || '').toLowerCase();
    return patterns.some(p => inci.includes(p.toLowerCase()));
  });

  console.log(`\n${category} (${matches.length} found):`);
  
  if (matches.length > 0) {
    for (const m of matches.slice(0, 15)) {
      const inci = m[1];
      const func = m[8] || 'N/A';
      const cas = m[4] || 'N/A';
      console.log(`  ${inci.padEnd(50)} ${func}`);
      allFound.push({ inci, category, func, cas });
      totalFound++;
    }
    if (matches.length > 15) {
      console.log(`  ... and ${matches.length - 15} more`);
      for (const m of matches.slice(15)) {
        allFound.push({ inci: m[1], category, func: m[8] || '', cas: m[4] || '' });
        totalFound++;
      }
    }
  } else {
    console.log('  ❌ NOT FOUND in COSING');
  }
}

console.log(`\n${'='.repeat(80)}`);
console.log(`SUMMARY: ${totalFound} trendy ingredients found across all categories`);
console.log(`${'='.repeat(80)}`);

// Categories with 0 results
console.log('\n❌ Categories with NO results:');
for (const [category, patterns] of Object.entries(trendyCategories)) {
  const matches = data.filter(row => {
    const inci = (row[1] || '').toLowerCase();
    return patterns.some(p => inci.includes(p.toLowerCase()));
  });
  if (matches.length === 0) {
    console.log(`  ${category}: searched for ${patterns.join(', ')}`);
  }
}

// Save full results
fs.writeFileSync(
  'c:/projects/inci-analyzer/data/trendy-ingredients-found.json',
  JSON.stringify(allFound, null, 2)
);
console.log(`\nSaved to trendy-ingredients-found.json`);
