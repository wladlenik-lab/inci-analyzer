/**
 * Phase 3: Bulk import tier-1 ingredients into Supabase from prepared JSON.
 *
 * Usage (with service_role key):
 *   npx tsx scripts/bulk-import-ingredients.ts scripts/output/tier1_prepared.json
 *
 * Features:
 *   - Deduplication: skips ingredients already in DB by name
 *   - Validation: skips entries without category or rating
 *   - Handles tier, verified, skin_type_fit, hair_functions
 *   - Batch insert with error recovery
 */
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

const supabaseUrl = process.env.SUPABASE_URL || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

if (!supabaseUrl || !serviceRoleKey) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY env vars');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

interface AliasEntry {
  ingredient_id: string;
  alias: string;
}

async function getExistingNames(): Promise<Set<string>> {
  const names = new Set<string>();
  let page = 0;
  const pageSize = 1000;

  while (true) {
    const { data, error } = await supabase
      .from('ingredients')
      .select('name')
      .range(page * pageSize, (page + 1) * pageSize - 1);

    if (error) {
      console.error('Error fetching existing names:', error.message);
      break;
    }
    if (!data || data.length === 0) break;

    for (const row of data) {
      names.add(row.name.toLowerCase().trim());
    }
    page++;
  }

  console.log(`Found ${names.size} existing ingredients in DB.`);
  return names;
}

async function importFromFile(filePath: string) {
  const raw = fs.readFileSync(path.resolve(filePath), 'utf-8');
  const entries = JSON.parse(raw) as any[];

  console.log(`Loaded ${entries.length} entries from ${filePath}`);

  // Deduplication
  const existingNames = await getExistingNames();
  const newEntries = entries.filter(e => {
    const name = (e.name || '').toLowerCase().trim();
    return !existingNames.has(name);
  });

  console.log(`After dedup: ${newEntries.length} new entries to import.`);
  if (newEntries.length === 0) {
    console.log('Nothing to import — all entries already exist.');
    return;
  }

  // Validation
  const validEntries = newEntries.filter(e => {
    if (!e.category) {
      console.warn(`Skipping ${e.name}: missing category`);
      return false;
    }
    if (!e.rating) {
      console.warn(`Skipping ${e.name}: missing rating`);
      return false;
    }
    return true;
  });

  console.log(`After validation: ${validEntries.length} valid entries.`);

  const chunkSize = 200;
  let insertedIngredients = 0;
  let insertedAliases = 0;
  let skippedChunks = 0;

  for (let i = 0; i < validEntries.length; i += chunkSize) {
    const chunk = validEntries.slice(i, i + chunkSize);
    const rows = chunk.map((e) => ({
      name: e.name,
      rating: e.rating,
      category: e.category,
      description: e.description ?? '',
      functions: e.functions ?? [],
      pregnancy_safe: e.pregnancySafe ?? true,
      comedogenic: e.comedogenic ?? null,
      conflicts: e.conflicts ?? [],
      synergies: e.synergies ?? [],
      skin_type_fit: e.skinTypeFit ?? { oily: 0, dry: 0, sensitive: 0, acne: 0 },
      typical_concentration: e.typicalConcentration ?? '',
      notes: e.notes ?? '',
      source: e.source ?? 'enriched',
      tier: e.tier ?? 1,
      verified: e.verified ?? false,
      hair_functions: e.hairFunctions ?? [],
    }));

    const { data, error } = await supabase.from('ingredients').insert(rows).select('id,name');
    if (error) {
      console.error('Insert error at chunk', i, error.message);
      skippedChunks++;
      continue;
    }

    insertedIngredients += data?.length ?? 0;

    // Insert aliases
    const aliases: AliasEntry[] = [];
    for (const row of data ?? []) {
      const entry = chunk.find((e) => e.name === row.name);
      if (entry?.aliases?.length) {
        for (const alias of entry.aliases) {
          aliases.push({ ingredient_id: row.id, alias });
        }
      }
    }

    if (aliases.length) {
      const { error: aliasError } = await supabase.from('ingredient_aliases').insert(aliases);
      if (aliasError) {
        console.error('Alias insert error:', aliasError.message);
      } else {
        insertedAliases += aliases.length;
      }
    }

    console.log(`Processed ${Math.min(i + chunkSize, validEntries.length)} / ${validEntries.length}`);
  }

  console.log(`\nDone. Inserted: ${insertedIngredients}, Aliases: ${insertedAliases}, Skipped chunks: ${skippedChunks}`);
  console.log(`New tier-1 total in DB should be ~${existingNames.size + insertedIngredients}`);
}

const file = process.argv[2];
if (!file) {
  console.error('Usage: npx tsx scripts/bulk-import-ingredients.ts <file.json>');
  process.exit(1);
}

importFromFile(file).catch((err) => {
  console.error(err);
  process.exit(1);
});
