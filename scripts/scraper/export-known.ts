/**
 * Export the Master KNOWN database to SQL (Supabase import) and JSON.
 * Run with: npx tsx scripts/scraper/export-known.ts
 */

import { KNOWN_DATABASE } from './known-database.js';
import * as fs from 'fs';
import * as path from 'path';

interface ExportEntry {
  name: string;
  aliases: string[];
  category: string;
  rating: number;
  pregnancy_safe: boolean | null;
  comedogenic: number | null;
  functions: string[];
  conflicts: string[];
  synergies: string[];
  skin_type_fit: { oily: number; dry: number; sensitive: number; acne: number } | null;
  uv_filter_generation: number | null;
  min_effective_pct: number | null;
  max_safe_pct: number | null;
  typical_concentration: string | null;
  fungal_acne_safe: boolean | null;
  endocrine_disruptor: boolean | null;
  carcinogen_flag: boolean | null;
  allergen_flag: boolean | null;
  description: string | null;
  notes: string | null;
  source: string;
  tier: number;
  verified: boolean;
}

function snakeCase(str: string): string {
  return str.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
}

function escapeSql(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'number') return String(val);
  if (Array.isArray(val)) {
    return `'{${val.map((v) => `"${String(v).replace(/"/g, '\\"')}"`).join(',')}}'`;
  }
  if (typeof val === 'object') {
    return escapeSql(JSON.stringify(val));
  }
  return `'${String(val).replace(/'/g, "''")}'`;
}

function buildSql(): string {
  const lines: string[] = [];
  lines.push('-- Master KNOWN database Tier 1 export');
  lines.push(`-- Generated: ${new Date().toISOString()}`);
  lines.push(`-- Entries: ${Object.keys(KNOWN_DATABASE).length}`);
  lines.push('');
  lines.push('INSERT INTO ingredients (');
  lines.push('  id, name, aliases, category, rating, pregnancy_safe, comedogenic,');
  lines.push('  functions, conflicts, synergies, skin_type_fit, uv_filter_generation,');
  lines.push('  min_effective_pct, max_safe_pct, typical_concentration,');
  lines.push('  fungal_acne_safe, endocrine_disruptor, carcinogen_flag, allergen_flag,');
  lines.push('  description, notes, source, tier, verified');
  lines.push(') VALUES');

  let idx = 0;
  for (const [key, e] of Object.entries(KNOWN_DATABASE)) {
    const name = key;
    const aliases = `{"${name}"}`; // minimal alias set; can be expanded
    const values = [
      `gen_random_uuid()`,
      escapeSql(name),
      escapeSql(aliases),
      escapeSql(e.category || 'other'),
      e.rating ?? 'NULL',
      e.pregnancySafe ?? 'NULL',
      e.comedogenic ?? 'NULL',
      escapeSql(e.functions || []),
      escapeSql(e.conflicts || []),
      escapeSql(e.synergies || []),
      escapeSql(e.skinTypeFit || null),
      e.uvFilterGeneration ?? 'NULL',
      e.minEffectivePct ?? 'NULL',
      e.maxSafePct ?? 'NULL',
      escapeSql(e.typicalConcentration || null),
      e.fungalAcneSafe ?? 'NULL',
      e.endocrineDisruptor ?? 'NULL',
      e.carcinogenFlag ?? 'NULL',
      e.allergenFlag ?? 'NULL',
      escapeSql(e.description || null),
      escapeSql(e.notes || null),
      escapeSql(e.source || 'known'),
      e.tier ?? 1,
      e.verified ?? true,
    ];
    const suffix = idx === Object.keys(KNOWN_DATABASE).length - 1 ? ';' : ',';
    lines.push(`  (${values.join(', ')})${suffix}`);
    idx++;
  }

  return lines.join('\n');
}

function buildJson(): ExportEntry[] {
  return Object.entries(KNOWN_DATABASE).map(([key, e]) => ({
    name: key,
    aliases: [key],
    category: e.category || 'other',
    rating: e.rating ?? 0,
    pregnancy_safe: e.pregnancySafe ?? null,
    comedogenic: e.comedogenic ?? null,
    functions: e.functions || [],
    conflicts: e.conflicts || [],
    synergies: e.synergies || [],
    skin_type_fit: e.skinTypeFit || null,
    uv_filter_generation: e.uvFilterGeneration ?? null,
    min_effective_pct: e.minEffectivePct ?? null,
    max_safe_pct: e.maxSafePct ?? null,
    typical_concentration: e.typicalConcentration || null,
    fungal_acne_safe: e.fungalAcneSafe ?? null,
    endocrine_disruptor: e.endocrineDisruptor ?? null,
    carcinogen_flag: e.carcinogenFlag ?? null,
    allergen_flag: e.allergenFlag ?? null,
    description: e.description || null,
    notes: e.notes || null,
    source: e.source || 'known',
    tier: e.tier ?? 1,
    verified: e.verified ?? true,
  }));
}

function buildStats(): Record<string, unknown> {
  const entries = Object.values(KNOWN_DATABASE);
  const byCategory: Record<string, number> = {};
  const byRating: Record<number, number> = {};
  let withComedogenic = 0;
  let withConcentration = 0;
  let withSkinTypeFit = 0;
  let withUvg = 0;
  let withFungalSafe = 0;
  let withEndocrine = 0;
  let pregnancyUnsafe = 0;
  let allergen = 0;
  let carcinogen = 0;

  for (const e of entries) {
    byCategory[e.category || 'other'] = (byCategory[e.category || 'other'] || 0) + 1;
    byRating[e.rating ?? 0] = (byRating[e.rating ?? 0] || 0) + 1;
    if (e.comedogenic !== null && e.comedogenic !== undefined) withComedogenic++;
    if (e.typicalConcentration) withConcentration++;
    if (e.skinTypeFit) withSkinTypeFit++;
    if (e.uvFilterGeneration) withUvg++;
    if (e.fungalAcneSafe !== null && e.fungalAcneSafe !== undefined) withFungalSafe++;
    if (e.endocrineDisruptor) withEndocrine++;
    if (e.pregnancySafe === false) pregnancyUnsafe++;
    if (e.allergenFlag) allergen++;
    if (e.carcinogenFlag) carcinogen++;
  }

  return {
    total: entries.length,
    byCategory,
    byRating,
    withComedogenic,
    withConcentration,
    withSkinTypeFit,
    withUvg,
    withFungalSafe,
    withEndocrine,
    pregnancyUnsafe,
    allergen,
    carcinogen,
    timestamp: new Date().toISOString(),
  };
}

async function main() {
  const outDir = path.join(process.cwd(), 'scripts', 'scraper', 'output');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  // SQL
  const sql = buildSql();
  fs.writeFileSync(path.join(outDir, 'known_database_tier1.sql'), sql, 'utf8');
  console.log(`SQL written: ${sql.length} chars`);

  // JSON
  const json = buildJson();
  fs.writeFileSync(path.join(outDir, 'known_database_tier1.json'), JSON.stringify(json, null, 2), 'utf8');
  console.log(`JSON written: ${json.length} entries`);

  // Stats
  const stats = buildStats();
  fs.writeFileSync(path.join(outDir, 'known_database_stats.json'), JSON.stringify(stats, null, 2), 'utf8');
  console.log('Stats:');
  console.log(JSON.stringify(stats, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
