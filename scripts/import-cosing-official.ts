/**
 * Import the Commission's current CosIng Annex II, III, V and VI CSV exports.
 *
 * Inventory bulk export is not exposed by the current public CosIng API. The
 * existing, locally available inventory snapshot remains the compiler input;
 * this importer deliberately does not crawl the search API to reconstruct a
 * bulk copy. Annex CSVs are committed byte-for-byte in the dated data folder.
 *
 * Usage:
 *   npx tsx scripts/import-cosing-official.ts           # compile committed CSVs
 *   npx tsx scripts/import-cosing-official.ts --download # refresh CSVs first
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseCsvRows, splitIdentified } from './lib/annexCsv';

const ROOT = process.cwd();
const SOURCE_DIR = resolve(ROOT, 'data/cosing-official-2026-12-21');
const REGULATORY_OUTPUT = resolve(ROOT, 'src/data/eu-cosmetic-regulation.json');
const ALLERGEN_OUTPUT = resolve(ROOT, 'src/data/fragrance-allergens.json');
const UV_OUTPUT = resolve(ROOT, 'src/data/eu-annex-vi.json');
const ANNEXES = ['II', 'III', 'V', 'VI'] as const;
const URL = (annex: string) => `https://api.tech.ec.europa.eu/cosing20/1.0/api/annexes/${annex}/export-csv`;
const INVENTORY_FILE = resolve(ROOT, 'data/cosing-2026-full.json');

interface RegulatoryRecord {
  annex: 'II' | 'III' | 'V' | 'VI';
  referenceNumber: string;
  chemicalName: string;
  commonIngredientName: string;
  casNumbers: string[];
  ecNumbers: string[];
  productTypes: string;
  maximumConcentration: string;
  otherConditions: string;
  labelConditions: string;
  regulation: string;
  identifiedIngredients: string[];
  updateDate: string;
}

interface AllergenRecord {
  labelNames: string[];
  casNumbers: string[];
  ecNumbers: string[];
  annexReference: string;
  sourceRegulation: string;
  labelingAmendment: '(EU) 2023/1545';
  sourceId: 'CELEX:32023R1545; CELEX:02009R1223';
  leaveOnThresholdPct: 0.001;
  rinseOffThresholdPct: 0.01;
}

interface LegacyAllergenRecord {
  legacyName: string;
  currentInciName: string;
  status: 'alias' | 'prohibited';
  casNumbers: string[];
  ecNumbers: string[];
  annex: 'II' | 'III';
  annexReference: string;
  sourceId: string;
}

function clean(value: string | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

function splitIdentifiers(value: string): string[] {
  return [...new Set(value.split(/[;/]/).map(clean).filter((part) => part && part !== '-'))];
}

function digest(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

async function downloadSources(): Promise<void> {
  mkdirSync(SOURCE_DIR, { recursive: true });
  for (const annex of ANNEXES) {
    const response = await fetch(URL(annex));
    if (!response.ok) throw new Error(`CosIng Annex ${annex}: HTTP ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const text = new TextDecoder().decode(bytes);
    if (!text.startsWith('"File creation date:')) {
      throw new Error(`CosIng Annex ${annex}: unexpected CSV response`);
    }
    writeFileSync(resolve(SOURCE_DIR, `annex-${annex}.csv`), bytes);
    console.log(`Downloaded Annex ${annex}: ${bytes.byteLength} bytes sha256=${digest(bytes)}`);
  }
}

function readAnnex(annex: (typeof ANNEXES)[number]): { records: RegulatoryRecord[]; sha256: string; created: string; updated: string } {
  const file = resolve(SOURCE_DIR, `annex-${annex}.csv`);
  const bytes = readFileSync(file);
  const text = bytes.toString('utf8');
  const rows = parseCsvRows(text);
  const headerRow = rows.findIndex((row) => row[0] === 'Reference Number');
  if (headerRow < 0) throw new Error(`${file}: could not find column header`);
  const header = rows[headerRow];
  const ix = (name: string) => {
    const index = header.indexOf(name);
    if (index < 0) throw new Error(`${file}: missing column ${name}`);
    return index;
  };
  const optionalIx = (name: string) => header.indexOf(name);
  const col = {
    reference: ix('Reference Number'),
    chemical: ix('Chemical name / INN'),
    common: optionalIx('Name of Common Ingredients Glossary'),
    cas: ix('CAS Number'),
    ec: ix('EC Number'),
    products: optionalIx('Product Type, body parts'),
    max: optionalIx('Maximum concentration in ready for use preparation'),
    other: optionalIx('Other'),
    label: optionalIx('Wording of conditions of use and warnings'),
    regulation: ix('Regulation'),
    identified: ix('Identified INGREDIENTS or substances e.g.'),
    date: ix('Update Date'),
  };
  const records = rows.slice(headerRow + 1).flatMap((row): RegulatoryRecord[] => {
    const referenceNumber = clean(row[col.reference]);
    if (!referenceNumber || referenceNumber === 'Moved or deleted') return [];
    return [{
      annex,
      referenceNumber,
      chemicalName: clean(row[col.chemical]),
      commonIngredientName: col.common >= 0 ? clean(row[col.common]) : '',
      casNumbers: splitIdentifiers(row[col.cas] ?? ''),
      ecNumbers: splitIdentifiers(row[col.ec] ?? ''),
      productTypes: col.products >= 0 ? clean(row[col.products]) : '',
      maximumConcentration: col.max >= 0 ? clean(row[col.max]) : '',
      otherConditions: col.other >= 0 ? clean(row[col.other]) : '',
      labelConditions: col.label >= 0 ? clean(row[col.label]) : '',
      regulation: clean(row[col.regulation]),
      identifiedIngredients: splitIdentified(row[col.identified] ?? ''),
      updateDate: clean(row[col.date]),
    }];
  });
  const created = /^"File creation date:\s*([^"\r\n]+)/m.exec(text)?.[1]?.trim() ?? '';
  const updated = /^"ANNEX [^"]+","Last update:\s*([^"\r\n]+)/m.exec(text)?.[1]?.trim() ?? '';
  return { records, sha256: digest(bytes), created, updated };
}

function isLabelThreshold(text: string): boolean {
  const normalized = text.replace(/\s+/g, ' ');
  return /0[,.]001\s*%[^\n]*leave-on/i.test(normalized) && /0[,.]01\s*%[^\n]*rinse-off/i.test(normalized);
}

function allergenLabelNames(record: RegulatoryRecord): string[] {
  const identified = record.identifiedIngredients.filter((name) => name && name !== '-');
  const candidates = identified.length > 0 ? identified : [record.commonIngredientName];
  return [...new Set(candidates.map(clean).filter((name) => name && name !== '-'))];
}

async function main(): Promise<void> {
  if (process.argv.includes('--download')) await downloadSources();

  const inventoryBytes = readFileSync(INVENTORY_FILE);
  const inventoryRows = JSON.parse(inventoryBytes.toString('utf8')) as unknown[];

  const manifest: Record<string, unknown> = {
    source: 'European Commission CosIng Annex exports',
    attribution: 'CosIng, European Commission, Annexes II, III, V and VI of Regulation (EC) No 1223/2009; retrieved from the European Commission CosIng API.',
    sourceUrls: Object.fromEntries(ANNEXES.map((annex) => [annex, URL(annex)])),
    files: {},
    inventory: {
      sourceFile: 'data/cosing-2026-full.json',
      sha256: digest(inventoryBytes),
      rows: inventoryRows.length,
      snapshotDate: '2026-10-08',
      note: 'Retained local CosIng Inventory snapshot; the current public API exposes no bulk Inventory CSV endpoint. The workflow does not crawl or redistribute a reconstructed bulk inventory.',
    },
  };
  const all: RegulatoryRecord[] = [];
  const fileManifest: Record<string, { bytes: number; sha256: string; fileCreated: string; lastUpdate: string; rows: number }> = {};
  for (const annex of ANNEXES) {
    const parsed = readAnnex(annex);
    all.push(...parsed.records);
    fileManifest[annex] = {
      bytes: readFileSync(resolve(SOURCE_DIR, `annex-${annex}.csv`)).byteLength,
      sha256: parsed.sha256,
      fileCreated: parsed.created,
      lastUpdate: parsed.updated,
      rows: parsed.records.length,
    };
  }
  manifest.files = fileManifest;

  const thresholdRows = readAnnex('III').records.filter((record) =>
    isLabelThreshold(`${record.otherConditions}\n${record.labelConditions}`),
  );
  if (thresholdRows.length < 80) {
    throw new Error(`Expected at least 80 Annex III label-threshold records; found ${thresholdRows.length}`);
  }
  const allergens = thresholdRows.flatMap((record): AllergenRecord[] => {
    const labelNames = allergenLabelNames(record);
    if (labelNames.length === 0) return [];
    return [{
      labelNames,
      casNumbers: record.casNumbers,
      ecNumbers: record.ecNumbers,
      annexReference: record.referenceNumber,
      sourceRegulation: record.regulation || '(EC) 2009/1223',
      labelingAmendment: '(EU) 2023/1545',
      sourceId: 'CELEX:32023R1545; CELEX:02009R1223',
      leaveOnThresholdPct: 0.001,
      rinseOffThresholdPct: 0.01,
    }];
  });
  const legacyRecords: LegacyAllergenRecord[] = [
    {
      legacyName: 'OAK MOSS EXTRACT',
      currentInciName: 'EVERNIA PRUNASTRI EXTRACT',
      status: 'alias',
      casNumbers: ['90028-68-5'],
      ecNumbers: ['289-861-3'],
      annex: 'III',
      annexReference: '91',
      sourceId: 'CELEX:02009R1223',
    },
    {
      legacyName: 'TREE MOSS EXTRACT',
      currentInciName: 'EVERNIA FURFURACEA EXTRACT',
      status: 'alias',
      casNumbers: ['90028-67-4'],
      ecNumbers: ['289-860-8'],
      annex: 'III',
      annexReference: '92',
      sourceId: 'CELEX:02009R1223',
    },
    {
      legacyName: 'BUTYLPHENYL METHYLPROPIONAL',
      currentInciName: 'BUTYLPHENYL METHYLPROPIONAL',
      status: 'prohibited',
      casNumbers: ['80-54-6'],
      ecNumbers: ['201-289-8'],
      annex: 'II',
      annexReference: '1666',
      sourceId: 'CELEX:02009R1223',
    },
  ];

  writeFileSync(REGULATORY_OUTPUT, `${JSON.stringify({ source: manifest.source, files: fileManifest, records: all }, null, 2)}\n`);
  writeFileSync(ALLERGEN_OUTPUT, `${JSON.stringify({ source: 'CosIng Annex III; Regulation (EU) 2023/1545', thresholdRows: allergens.length, records: allergens, legacyRecords }, null, 2)}\n`);
  writeFileSync(UV_OUTPUT, `${JSON.stringify({ source: 'CosIng Annex VI', records: all.filter((record) => record.annex === 'VI') }, null, 2)}\n`);
  writeFileSync(resolve(SOURCE_DIR, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Compiled ${all.length} regulatory rows; ${thresholdRows.length} Annex III labelling rows and ${new Set(allergens.flatMap((record) => record.labelNames.map((name) => name.toLowerCase()))).size} distinct label names.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
