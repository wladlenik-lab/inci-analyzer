/**
 * P0.5: Tier 2 enrichment orchestrator.
 * Combines PubChem + CIR data into the KNOWN_DATABASE entries.
 * Produces a Tier 2 enriched dataset with scientific metadata.
 */

import { KNOWN_DATABASE, type MasterEntry } from '../known-database.js';
import { fetchPubChemData, batchEnrichPubChem, type PubChemData } from './pubchem.js';
import { fetchCIRData, batchEnrichCIR, type CIRData } from './cir.js';

export interface Tier2Enrichment {
  name: string;
  pubchem: PubChemData | null;
  cir: CIRData | null;
  merged: Partial<MasterEntry> & {
    tier: 2;
    pubchemCid?: number;
    molecularWeight?: number;
    molecularFormula?: string;
    iupacName?: string;
    casNumber?: string;
    cirSafetyStatus?: string;
    cirConclusion?: string;
    cirConcentrationLimits?: string;
  };
}

/**
 * Enrich a single ingredient with PubChem + CIR.
 */
export async function enrichTier2(name: string): Promise<Tier2Enrichment | null> {
  const known = KNOWN_DATABASE[name.toLowerCase()];
  if (!known) {
    console.warn(`Tier 2: "${name}" not in KNOWN_DATABASE. Skipping.`);
    return null;
  }

  const [pubchem, cir] = await Promise.all([
    fetchPubChemData(name).catch(() => null),
    fetchCIRData(name).catch(() => null),
  ]);

  const merged: Tier2Enrichment['merged'] = {
    tier: 2,
    source: 'tier2',
  };

  if (pubchem) {
    merged.pubchemCid = pubchem.cid ?? undefined;
    merged.molecularWeight = pubchem.molecularWeight ?? undefined;
    merged.molecularFormula = pubchem.molecularFormula ?? undefined;
    merged.iupacName = pubchem.iupacName ?? undefined;
    merged.casNumber = pubchem.casNumber ?? undefined;
  }

  if (cir) {
    merged.cirSafetyStatus = cir.safetyStatus;
    merged.cirConclusion = cir.conclusionSummary ?? undefined;
    merged.cirConcentrationLimits = cir.concentrationLimits ?? undefined;
  }

  return { name, pubchem, cir, merged };
}

/**
 * Batch enrich a subset of the KNOWN_DATABASE.
 * @param limit Max ingredients to enrich (default 50 for rate-limit politeness).
 */
export async function batchEnrichTier2(
  names?: string[],
  limit = 50
): Promise<Tier2Enrichment[]> {
  const targetNames = names ?? Object.keys(KNOWN_DATABASE).slice(0, limit);
  console.log(`Tier 2: Enriching ${targetNames.length} ingredients...`);

  const results: Tier2Enrichment[] = [];
  for (let i = 0; i < targetNames.length; i++) {
    const name = targetNames[i];
    const enriched = await enrichTier2(name);
    if (enriched) results.push(enriched);
    if ((i + 1) % 10 === 0) {
      console.log(`  Progress: ${i + 1}/${targetNames.length}`);
    }
  }

  // Stats
  const withPubchem = results.filter((r) => r.pubchem !== null).length;
  const withCir = results.filter((r) => r.cir !== null).length;
  console.log(`Tier 2 complete: ${withPubchem} PubChem hits, ${withCir} CIR hits.`);

  return results;
}

/**
 * Export Tier 2 results to JSON file.
 */
import * as fs from 'fs';
import * as path from 'path';

export function exportTier2(results: Tier2Enrichment[], outDir?: string): void {
  const dir = outDir ?? path.join(process.cwd(), 'scripts', 'scraper', 'output');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filePath = path.join(dir, `tier2_enrichment_${timestamp}.json`);
  fs.writeFileSync(filePath, JSON.stringify(results, null, 2), 'utf8');
  console.log(`Tier 2 export: ${filePath}`);
}

/**
 * CLI entrypoint.
 * Usage: npx tsx scripts/scraper/tier2/enrich-tier2.ts [limit]
 */
async function main() {
  const limit = process.argv[2] ? parseInt(process.argv[2], 10) : 20;
  const results = await batchEnrichTier2(undefined, limit);
  exportTier2(results);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
