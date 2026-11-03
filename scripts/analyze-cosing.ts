import fs from 'fs';

const raw = fs.readFileSync('c:/projects/inci-analyzer/data/cosing-ingredients.csv', 'utf8');
const lines = raw.split('\n');

// Find the header line
let headerIdx = -1;
for (let i = 0; i < 20; i++) {
  if (lines[i].includes('COSING Ref No')) {
    headerIdx = i;
    break;
  }
}

console.log(`Header at line ${headerIdx}`);
console.log(`Total lines: ${lines.length}`);

// Parse CSV with proper quote handling
function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let i = 0;
  const len = text.length;

  while (i < len) {
    const row: string[] = [];
    while (i < len) {
      if (text[i] === '"') {
        // Quoted field
        i++; // skip opening quote
        let val = '';
        while (i < len) {
          if (text[i] === '"' && text[i + 1] === '"') {
            val += '"';
            i += 2;
          } else if (text[i] === '"') {
            i++; // skip closing quote
            break;
          } else {
            val += text[i];
            i++;
          }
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
          val += text[i];
          i++;
        }
        row.push(val.trim());
        if (text[i] === ',') i++;
        else if (text[i] === '\r') i++;
        else if (text[i] === '\n') { i++; break; }
        else if (i >= len) break;
      }
    }
    if (row.length > 0 && row.some(c => c.length > 0)) {
      rows.push(row);
    }
  }
  return rows;
}

const rows = parseCSV(raw);
console.log(`Total rows parsed: ${rows.length}`);

// Find header
let headerRow = -1;
for (let i = 0; i < 10; i++) {
  if (rows[i] && rows[i][0] === 'COSING Ref No') {
    headerRow = i;
    break;
  }
}
console.log(`Header row index: ${headerRow}`);
console.log(`Header: ${rows[headerRow]?.join(' | ')}`);

// Column indices: COSING Ref No, INCI name, INN name, Ph. Eur. Name, CAS No, EC No, Chem/IUPAC Name / Description, Restriction, Function, Update Date
const dataRows = rows.slice(headerRow + 1);
console.log(`Data rows: ${dataRows.length}`);

// Count unique functions
const funcCounts: Record<string, number> = {};
let hasCAS = 0;
let hasFunc = 0;

for (const row of dataRows) {
  const func = row[8] || '';
  const cas = row[4] || '';
  if (cas.trim()) hasCAS++;
  if (func) {
    hasFunc++;
    for (const f of func.split(/,\s*/)) {
      const key = f.trim().toUpperCase();
      if (key) funcCounts[key] = (funcCounts[key] || 0) + 1;
    }
  }
}

console.log(`\nIngredients with CAS: ${hasCAS}`);
console.log(`Ingredients with function: ${hasFunc}`);
console.log(`\nUnique functions: ${Object.keys(funcCounts).length}`);

// Sort by count
const sorted = Object.entries(funcCounts).sort((a, b) => b[1] - a[1]);
console.log('\nTop 40 functions:');
for (const [fn, cnt] of sorted.slice(0, 40)) {
  console.log(`  ${cnt.toString().padStart(6)}  ${fn}`);
}
console.log('\nAll functions:');
for (const [fn, cnt] of sorted) {
  console.log(`  ${cnt.toString().padStart(6)}  ${fn}`);
}

// Sample some data
console.log('\nSample rows:');
for (let i = 0; i < 5; i++) {
  const r = dataRows[i];
  console.log(`  INCI: ${r[1]}, CAS: ${r[4]}, Func: ${r[8]}`);
}

// Count ingredients with restrictions
let withRestriction = 0;
for (const row of dataRows) {
  if (row[7]?.trim()) withRestriction++;
}
console.log(`\nIngredients with restrictions: ${withRestriction}`);
