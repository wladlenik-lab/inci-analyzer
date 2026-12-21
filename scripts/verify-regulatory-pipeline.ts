/**
 * verify-regulatory-pipeline.ts (9.6a)
 *
 * Deterministic verification gate for the CAS/EC-keyed regulatory pipeline:
 *  1. Confirms dated official EU CosIng Annex II/III/V/VI CSV exports and
 *     manifest checksums exist under `data/cosing-official-*`.
 *  2. Confirms `src/data/cosing-compiled.json` retains high CAS/EC & Annex
 *     record coverage.
 *  3. Cross-checks critical sentinel CAS numbers across Annex II, III, V, VI
 *     so accidental regressions during future CosIng/ECHA/IFRA/FDA refreshes
 *     fail fast in CI.
 *
 * Run: npm run qa:regulatory:sync
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

interface CompactCosingEntry {
  n: string;
  ca?: string[];
  ec?: string[];
  v?: Array<{ a: 'II' | 'III' | 'V' | 'VI'; r: string; ca?: string[]; ec?: string[] }>;
}

const SENTINEL_CAS: Array<{ cas: string; label: string; expectedAnnex: 'II' | 'III' | 'V' | 'VI' }> = [
  { cas: '123-31-9', label: 'Hydroquinone', expectedAnnex: 'II' },
  { cas: '80-54-6', label: 'Butylphenyl Methylpropional (Lilial)', expectedAnnex: 'II' },
  { cas: '69-72-7', label: 'Salicylic Acid', expectedAnnex: 'III' },
  { cas: '122-99-6', label: 'Phenoxyethanol', expectedAnnex: 'V' },
  { cas: '118-56-9', label: 'Homosalate', expectedAnnex: 'VI' },
];

function sha256File(filePath: string): string {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function main() {
  const failures: string[] = [];

  // 1. Locate latest official EU CosIng snapshot directory
  const dataDir = resolve(ROOT, 'data');
  const officialDirs = existsSync(dataDir)
    ? readdirSync(dataDir)
        .filter((d) => d.startsWith('cosing-official-'))
        .sort()
    : [];
  if (officialDirs.length === 0) {
    failures.push('No data/cosing-official-* snapshot directory found');
  } else {
    const latestDir = resolve(dataDir, officialDirs[officialDirs.length - 1]);
    for (const file of ['annex-II.csv', 'annex-III.csv', 'annex-V.csv', 'annex-VI.csv', 'manifest.json']) {
      const full = resolve(latestDir, file);
      if (!existsSync(full)) {
        failures.push(`Missing official regulatory artifact: ${full}`);
      }
    }
    const manifestPath = resolve(latestDir, 'manifest.json');
    if (existsSync(manifestPath)) {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
        files?: Record<string, { sha256?: string }>;
      };
      for (const [name, meta] of Object.entries(manifest.files ?? {})) {
        const target = resolve(latestDir, name);
        if (meta?.sha256 && existsSync(target)) {
          const actual = sha256File(target);
          if (actual !== meta.sha256) {
            failures.push(`SHA-256 mismatch for ${name}: expected ${meta.sha256}, got ${actual}`);
          }
        }
      }
    }
    console.log(`Official snapshot verified: ${officialDirs[officialDirs.length - 1]}`);
  }

  // 2. Verify compiled CosIng bundle CAS/EC/Annex coverage
  const compiledPath = resolve(ROOT, 'src/data/cosing-compiled.json');
  if (!existsSync(compiledPath)) {
    failures.push('Missing src/data/cosing-compiled.json');
  } else {
    const entries = JSON.parse(readFileSync(compiledPath, 'utf8')) as CompactCosingEntry[];
    const withCas = entries.filter((e) => (e.ca?.length ?? 0) > 0).length;
    const withEc = entries.filter((e) => (e.ec?.length ?? 0) > 0).length;
    const withAnnex = entries.filter((e) => (e.v?.length ?? 0) > 0).length;
    console.log(
      `Compiled CosIng: ${entries.length} entries | CAS=${withCas} | EC=${withEc} | Annex=${withAnnex}`,
    );
    if (withCas < 15000) failures.push(`CAS coverage too low: ${withCas} < 15000`);
    if (withEc < 10000) failures.push(`EC coverage too low: ${withEc} < 10000`);
    if (withAnnex < 3500) failures.push(`EU Annex coverage too low: ${withAnnex} < 3500`);

    // 3. Cross-check sentinel CAS numbers against EU Annex tags
    for (const s of SENTINEL_CAS) {
      const hit = entries.find(
        (e) =>
          (e.ca?.includes(s.cas) || e.v?.some((v) => v.ca?.includes(s.cas))) &&
          e.v?.some((v) => v.a === s.expectedAnnex),
      );
      if (!hit) {
        failures.push(`Sentinel CAS ${s.cas} (${s.label}) missing Annex ${s.expectedAnnex} tag`);
      }
    }
  }

  if (failures.length > 0) {
    console.error('❌ Regulatory pipeline verification FAILED:');
    for (const f of failures) console.error('  -', f);
    process.exit(1);
  }
  console.log('✅ Regulatory CAS/EC pipeline OK (all sentinels & official CSV snapshots verified)');
}

main();
