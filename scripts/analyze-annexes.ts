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
      } else if (text[i] === ',') {
        row.push('');
        i++;
      } else if (text[i] === '\n' || text[i] === '\r') {
        if (text[i] === '\r') i++;
        if (text[i] === '\n') i++;
        break;
      } else {
        let val = '';
        while (i < len && text[i] !== ',' && text[i] !== '\n' && text[i] !== '\r') {
          val += text[i]; i++;
        }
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
console.log(`Total ingredients: ${data.length}`);

// Better regex patterns for Annex references
// Formats: "Annex II/191", "II/191", "Annex III/98", "III/98", "IV/...", "V/...", "VI/..."
// Also: "Annex III/98 - Directive 2012/21/EU"
function classifyAnnex(restriction: string): string[] {
  const r = restriction.toUpperCase();
  const annexes: string[] = [];

  // Match patterns like "II/123", "ANNEX II/123", "ANNEX II", "Annex III/98"
  const patterns = [
    { regex: /(?:ANNEX\s*)?II(?:\/|$|\s)/, type: 'Annex II (prohibited)' },
    { regex: /(?:ANNEX\s*)?III(?:\/|$|\s)/, type: 'Annex III (restricted)' },
    { regex: /(?:ANNEX\s*)?IV(?:\/|$|\s)/, type: 'Annex IV (colorants)' },
    { regex: /(?:ANNEX\s*)?V(?:\/|$|\s)/, type: 'Annex V (preservatives)' },
    { regex: /(?:ANNEX\s*)?VI(?:\/|$|\s)/, type: 'Annex VI (UV filters)' },
  ];

  for (const { regex, type } of patterns) {
    if (regex.test(r)) annexes.push(type);
  }

  return annexes;
}

// Count by Annex type
const annexCounts: Record<string, number> = {
  'Annex II (prohibited)': 0,
  'Annex III (restricted)': 0,
  'Annex IV (colorants)': 0,
  'Annex V (preservatives)': 0,
  'Annex VI (UV filters)': 0,
};

// Store ALL restricted ingredients
const restricted: { inci: string; restriction: string; func: string; cas: string; annexes: string[] }[] = [];
let noRestriction = 0;

for (const row of data) {
  const [refNo, inci, , , cas, , , restriction, func] = row;
  const r = restriction?.trim() || '';

  if (!r) {
    noRestriction++;
    continue;
  }

  const annexes = classifyAnnex(r);
  restricted.push({ inci, restriction: r, func: func || '', cas: cas || '', annexes });

  for (const a of annexes) {
    if (annexCounts[a] !== undefined) annexCounts[a]++;
  }
}

console.log('\n=== ANNEX DISTRIBUTION ===');
for (const [annex, count] of Object.entries(annexCounts)) {
  console.log(`  ${count.toString().padStart(6)}  ${annex}`);
}
console.log(`  ${noRestriction.toString().padStart(6)}  No restriction`);
console.log(`  ${restricted.length.toString().padStart(6)}  Total with restrictions`);

// Show restriction patterns
const restrictionPatterns: Record<string, number> = {};
for (const r of restricted) {
  // Extract just the annex reference part
  const match = r.restriction.match(/^(?:ANNEX\s*)?(II|III|IV|V|VI)(\/\d+)?/i);
  const key = match ? match[0].toUpperCase() : r.restriction.substring(0, 40);
  restrictionPatterns[key] = (restrictionPatterns[key] || 0) + 1;
}

console.log('\n=== TOP RESTRICTION PATTERNS ===');
const sortedPatterns = Object.entries(restrictionPatterns).sort((a, b) => b[1] - a[1]);
for (const [p, c] of sortedPatterns.slice(0, 30)) {
  console.log(`  ${c.toString().padStart(5)}  ${p}`);
}

// UV filters specifically
console.log(`\n=== UV FILTERS (Annex VI) ===`);
const uvFilters = restricted.filter(r => r.annexes.includes('Annex VI (UV filters)'));
for (const r of uvFilters) {
  console.log(`  ${r.inci.padEnd(45)} CAS: ${r.cas || 'N/A'}`);
}

// Preservatives
console.log(`\n=== PRESERVATIVES (Annex V) ===`);
const preservatives = restricted.filter(r => r.annexes.includes('Annex V (preservatives)'));
for (const r of preservatives) {
  console.log(`  ${r.inci.padEnd(45)} CAS: ${r.cas || 'N/A'} | ${r.restriction.substring(0, 30)}`);
}

// Colorants
console.log(`\n=== COLORANTS (Annex IV) ===`);
const colorants = restricted.filter(r => r.annexes.includes('Annex IV (colorants)'));
console.log(`  Total: ${colorants.length}`);
for (const r of colorants.slice(0, 15)) {
  console.log(`  ${r.inci.padEnd(45)} CAS: ${r.cas || 'N/A'}`);
}

// Prohibited
console.log(`\n=== PROHIBITED (Annex II) ===`);
const prohibited = restricted.filter(r => r.annexes.includes('Annex II (prohibited)'));
for (const r of prohibited) {
  console.log(`  ${r.inci.padEnd(45)} | ${r.restriction.substring(0, 50)}`);
}

// Known fragrance allergens
console.log(`\n=== FRAGRANCE ALLERGENS (from Annex III) ===`);
const allergens = restricted.filter(r =>
  r.annexes.includes('Annex III (restricted)') &&
  (r.func.includes('PERFUMING') || r.func.includes('FRAGRANCE'))
);
for (const r of allergens.slice(0, 30)) {
  console.log(`  ${r.inci.padEnd(40)} ${r.restriction.substring(0, 30)}`);
}
console.log(`  Total allergen fragrances: ${allergens.length}`);

// Save all data to JSON
fs.writeFileSync(
  'c:/projects/inci-analyzer/data/cosing-restricted.json',
  JSON.stringify(restricted, null, 2)
);
console.log(`\nSaved ${restricted.length} restricted ingredients to cosing-restricted.json`);
