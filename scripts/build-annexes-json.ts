/**
 * Build annexes.json from COSING Annex CSV exports (08/06/2026)
 * Output: src/data/annexes.json
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, '..', 'data');
const OUTPUT = path.join(__dirname, '..', 'src', 'data', 'annexes.json');

// ─────────────────────────────────────────────────────────────────────────────
// CSV Parser (handles quoted multi-line fields)
// ─────────────────────────────────────────────────────────────────────────────

function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;
  let i = 0;

  while (i < text.length) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          currentField += '"';
          i += 2;
        } else {
          inQuotes = false;
          i++;
        }
      } else {
        currentField += ch;
        i++;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
        i++;
      } else if (ch === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentField.trim());
        currentField = '';
        if (currentRow.length > 1 || currentRow[0] !== '') {
          rows.push(currentRow);
        }
        currentRow = [];
        if (ch === '\r' && i + 1 < text.length && text[i + 1] === '\n') {
          i += 2;
        } else {
          i++;
        }
      } else {
        currentField += ch;
        i++;
      }
    }
  }

  // Last field/row
  if (currentField || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.length > 1 || currentRow[0] !== '') {
      rows.push(currentRow);
    }
  }

  return rows;
}

// ─────────────────────────────────────────────────────────────────────────────
// Extract ingredient names from a cell (comma-separated, multi-value)
// ─────────────────────────────────────────────────────────────────────────────

function extractNames(cell: string): string[] {
  if (!cell || cell === '-' || cell === '') return [];
  return cell
    .split(',')
    .map(s => s.trim().replace(/^["']|["']$/g, ''))
    .filter(s => s.length > 0 && s !== '-' && s !== 'Moved or deleted');
}

// ─────────────────────────────────────────────────────────────────────────────
// Build each annex
// ─────────────────────────────────────────────────────────────────────────────

interface AnnexData {
  II: string[];
  III: Record<string, { maxPct: string; warnings: string }>;
  IV: string[];
  V: Record<string, { maxPct: string }>;
  VI: Record<string, { maxPct: string }>;
}

function buildAnnexII(): string[] {
  const csv = fs.readFileSync(path.join(DATA_DIR, 'cosing-annex-II.csv'), 'utf-8');
  const rows = parseCSV(csv);
  const names = new Set<string>();

  // Skip header rows (first 5 rows)
  for (let i = 5; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length < 2) continue;

    // Column 1: Chemical name / INN
    const chemName = row[1] || '';
    if (chemName && chemName !== 'Moved or deleted') {
      // Extract INCI names from the chemical name
      const extracted = extractInciFromChemName(chemName);
      extracted.forEach(n => names.add(n));
    }

    // Column 8 (index 8): Identified INGREDIENTS
    if (row.length > 8) {
      const identified = extractNames(row[8]);
      identified.forEach(n => names.add(n.toUpperCase()));
    }
  }

  return [...names].sort();
}

function buildAnnexIII(): Record<string, { maxPct: string; warnings: string }> {
  const csv = fs.readFileSync(path.join(DATA_DIR, 'cosing-annex-III.csv'), 'utf-8');
  const rows = parseCSV(csv);
  const result: Record<string, { maxPct: string; warnings: string }> = {};

  for (let i = 5; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length < 7) continue;

    const maxPct = row[6] || '';
    const warnings = row[8] || '';

    // Column 2: Name of Common Ingredients Glossary
    const glossaryName = row[2] || '';
    if (glossaryName && glossaryName !== '-') {
      const names = extractNames(glossaryName);
      for (const n of names) {
        const upper = n.toUpperCase();
        if (!result[upper]) {
          result[upper] = { maxPct: maxPct.trim(), warnings: warnings.trim().substring(0, 200) };
        }
      }
    }

    // Column 13 (index 13): Identified INGREDIENTS
    if (row.length > 13) {
      const identified = extractNames(row[13]);
      for (const n of identified) {
        const upper = n.toUpperCase();
        if (!result[upper]) {
          result[upper] = { maxPct: maxPct.trim(), warnings: warnings.trim().substring(0, 200) };
        }
      }
    }
  }

  return result;
}

function buildAnnexIV(): string[] {
  const csv = fs.readFileSync(path.join(DATA_DIR, 'cosing-annex-IV.csv'), 'utf-8');
  const rows = parseCSV(csv);
  const names = new Set<string>();

  for (let i = 5; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length < 3) continue;

    // Column 2: Colour Index Number / Name
    const colorName = row[2] || '';
    if (colorName && colorName !== '-') {
      extractNames(colorName).forEach(n => names.add(n.toUpperCase()));
    }

    // Column 14 (index 14): Identified INGREDIENTS
    if (row.length > 14) {
      extractNames(row[14]).forEach(n => names.add(n.toUpperCase()));
    }
  }

  return [...names].sort();
}

function buildAnnexV(): Record<string, { maxPct: string }> {
  const csv = fs.readFileSync(path.join(DATA_DIR, 'cosing-annex-V.csv'), 'utf-8');
  const rows = parseCSV(csv);
  const result: Record<string, { maxPct: string }> = {};

  for (let i = 5; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length < 7) continue;

    const maxPct = row[6] || '';

    // Column 2: Name of Common Ingredients Glossary
    const glossaryName = row[2] || '';
    if (glossaryName && glossaryName !== '-' && glossaryName !== 'Moved or deleted') {
      const names = extractNames(glossaryName);
      for (const n of names) {
        const upper = n.toUpperCase();
        if (!result[upper]) {
          result[upper] = { maxPct: maxPct.trim() };
        }
      }
    }

    // Column 13 (index 13): Identified INGREDIENTS
    if (row.length > 13) {
      const identified = extractNames(row[13]);
      for (const n of identified) {
        const upper = n.toUpperCase();
        if (!result[upper]) {
          result[upper] = { maxPct: maxPct.trim() };
        }
      }
    }
  }

  return result;
}

function buildAnnexVI(): Record<string, { maxPct: string }> {
  const csv = fs.readFileSync(path.join(DATA_DIR, 'cosing-annex-VI.csv'), 'utf-8');
  const rows = parseCSV(csv);
  const result: Record<string, { maxPct: string }> = {};

  for (let i = 5; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length < 7) continue;

    const maxPct = row[6] || '';

    // Column 2: Name of Common Ingredients Glossary
    const glossaryName = row[2] || '';
    if (glossaryName && glossaryName !== '-' && glossaryName !== 'Moved or deleted') {
      const names = extractNames(glossaryName);
      for (const n of names) {
        const upper = n.toUpperCase();
        if (!result[upper]) {
          result[upper] = { maxPct: maxPct.trim() };
        }
      }
    }

    // Column 14 (index 14): Identified INGREDIENTS
    if (row.length > 14) {
      const identified = extractNames(row[14]);
      for (const n of identified) {
        const upper = n.toUpperCase();
        if (!result[upper]) {
          result[upper] = { maxPct: maxPct.trim() };
        }
      }
    }
  }

  return result;
}

function extractInciFromChemName(chemName: string): string[] {
  const names: string[] = [];
  // Clean up
  const cleaned = chemName.replace(/\s+/g, ' ').trim();
  if (cleaned.length > 3 && cleaned !== 'Moved or deleted') {
    names.push(cleaned);
  }
  return names;
}

// ─────────────────────────────────────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────────────────────────────────────

console.log('Building annexes.json...');

const annexII = buildAnnexII();
console.log(`Annex II: ${annexII.length} prohibited substances`);

const annexIII = buildAnnexIII();
console.log(`Annex III: ${Object.keys(annexIII).length} restricted substances`);

const annexIV = buildAnnexIV();
console.log(`Annex IV: ${annexIV.length} allowed colorants`);

const annexV = buildAnnexV();
console.log(`Annex V: ${Object.keys(annexV).length} allowed preservatives`);

const annexVI = buildAnnexVI();
console.log(`Annex VI: ${Object.keys(annexVI).length} allowed UV filters`);

const output: AnnexData = {
  II: annexII,
  III: annexIII,
  IV: annexIV,
  V: annexV,
  VI: annexVI,
};

fs.writeFileSync(OUTPUT, JSON.stringify(output));
const size = fs.statSync(OUTPUT).size;
console.log(`\nOutput: ${OUTPUT} (${(size / 1024).toFixed(1)} KB)`);

// Spot checks
console.log('\n--- Spot checks ---');
console.log('SALICYLIC ACID in III:', 'SALICYLIC ACID' in annexIII);
console.log('PHENOXYETHANOL in V:', 'PHENOXYETHANOL' in annexV);
console.log('ZINC OXIDE in VI:', 'ZINC OXIDE' in annexVI);
console.log('BENZOPHENONE-3 in VI:', 'BENZOPHENONE-3' in annexVI);
console.log('TITANIUM DIOXIDE in VI:', 'TITANIUM DIOXIDE' in annexVI);
console.log('METHYLPARABEN in V:', 'METHYLPARABEN' in annexV);
