/**
 * Phase 5 (database roadmap) — semi-automatic candidate enrichment.
 */

import * as fs from 'fs';
import { fetchPubChemData } from './tier2/pubchem.js';
import { KNOWN_DATABASE } from './known-database.js';

function normalizeName(name: string): string {
  return name.toLowerCase().trim().replace(/\s+/g, ' ');
}

function buildDraftEntry(inciName: string, pubchem: any) {
  const name = normalizeName(inciName);
  const aliases = (pubchem?.synonyms ?? [])
    .map((s: string) => s.toLowerCase().trim())
    .filter((s: string) => s !== name && s.length > 2 && s.length < 80)
    .slice(0, 8);

  return {
    name,
    displayName: inciName.split(' ').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
    aliases: [...new Set(aliases)],
    category: 'unknown',
    rating: null,
    comedogenic: null,
    fungalAcneSafe: null,
    pregnancySafe: null,
    endocrineDisruptor: null,
    carcinogenFlag: null,
    allergenFlag: null,
    skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
    hairPorosityFit: { low: 0, medium: 0, high: 0 },
    scalpTypeFit: { dry: 0, oily: 0, sensitive: 0, dandruff: 0 },
    hairTypeFit: { fine: 0, medium: 0, thick: 0, curly: 0, color_treated: 0, damaged: 0 },
    hairFunctions: [],
    sulfateFree: null,
    proteinSensitive: null,
    filmForming: null,
    waterSoluble: null,
    description: pubchem?.description ?? pubchem?.iupacName ?? '',
    notes: 'DRAFT — verify CIR/EWG/comedogenic before merge',
    source: 'pubchem_draft',
    tier: 1,
    verified: false,
  };
}

async function enrichOne(inciName: string): Promise<void> {
  const key = normalizeName(inciName);
  if (KNOWN_DATABASE[key]) {
    console.log(`Skip: "${key}" already in KNOWN_DATABASE`);
    return;
  }

  console.log(`\nFetching PubChem for: ${inciName}...`);
  try {
    const pubchem = await fetchPubChemData(inciName);
    const draft = buildDraftEntry(inciName, pubchem);

    const outDir = 'scripts/scraper/output';
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    
    // Shorten filename to avoid Windows MAX_PATH issues
    const safeName = key.length > 30 ? key.substring(0, 30) + '-' + Math.random().toString(36).substring(2, 5) : key;
    const outFile = `${outDir}/draft-${safeName.replace(/[^a-z0-9]+/g, '-')}.json`;
    
    fs.writeFileSync(outFile, JSON.stringify(draft, null, 2), 'utf-8');
    console.log(JSON.stringify(draft, null, 2));
    console.log(`\nSaved draft 🚀 ${outFile}`);
  } catch (err) {
    console.error(`Failed to enrich "${inciName}":`, err);
  }
}

async function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.error('Usage: npx tsx scripts/scraper/auto-enrich-candidate.ts "Name 1" "Name 2" ...');
    process.exit(1);
  }

  for (const name of args) {
    await enrichOne(name);
  }
}

main().catch(console.error);
