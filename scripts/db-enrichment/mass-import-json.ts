import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_KEY");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

const RATING_MAP: Record<number, string> = {
  1: 'good',
  2: 'warning',
  3: 'bad'
};

const VALID_CATEGORIES = new Set([
  'active', 'emollient', 'surfactant', 'uv_filter', 'antioxidant',
  'soothing', 'humectant', 'peptide', 'botanical', 'preservative',
  'emulsifier', 'fragrance', 'silicone', 'other'
]);

function mapCategory(cat: string): string {
  if (!cat) return 'other';
  const lower = cat.toLowerCase();
  if (VALID_CATEGORIES.has(lower)) return lower;
  if (lower === 'solvent') return 'other'; // Specific mapping for common missing cat
  return 'other';
}

async function getExistingNames(): Promise<Set<string>> {
  const names = new Set<string>();
  let page = 0;
  const pageSize = 5000;

  console.log("Fetching existing ingredient names from DB...");
  while (true) {
    const { data, error } = await supabase
      .from('ingredients')
      .select('name')
      .range(page * pageSize, (page + 1) * pageSize - 1);

    if (error) {
      console.error('Error fetching names:', error.message);
      break;
    }
    if (!data || data.length === 0) break;

    for (const row of data) {
      names.add(row.name.toLowerCase().trim());
    }
    page++;
    if (data.length < pageSize) break;
  }
  console.log(`Found ${names.size} existing ingredients.`);
  return names;
}

async function massImport() {
  const filePath = path.resolve(process.cwd(), 'data/ingredients-enriched.json');
  console.log(`Reading ${filePath}...`);
  
  const raw = fs.readFileSync(filePath, 'utf-8');
  const entries = JSON.parse(raw) as any[];
  console.log(`Total entries in JSON: ${entries.length}`);

  const existingNames = await getExistingNames();
  
  const newEntries = entries.filter(e => {
    const name = (e.name || '').toLowerCase().trim();
    return name && !existingNames.has(name);
  });

  console.log(`New entries to import: ${newEntries.length}`);

  if (newEntries.length === 0) {
    console.log("No new ingredients to import.");
    return;
  }

  const CHUNK_SIZE = 1000;
  let totalInserted = 0;

  for (let i = 0; i < newEntries.length; i += CHUNK_SIZE) {
    const chunk = newEntries.slice(i, i + CHUNK_SIZE);
    
    const rows = chunk.map(e => ({
      name: e.name,
      rating: RATING_MAP[e.rating] || 'unknown',
      category: mapCategory(e.category),
      description: e.description || '',
      functions: e.functions || [],
      pregnancy_safe: e.pregnancySafe ?? true,
      comedogenic: e.comedogenic ?? null,
      conflicts: e.conflicts || [],
      synergies: e.synergies || [],
      typical_concentration: e.typicalConcentration || '',
      notes: e.notes || '',
      source: 'json_import',
      tier: 2, // Most are enriched, so Tier 2
      verified: false,
      aliases: e.aliases || []
    }));

    const { error } = await supabase.from('ingredients').insert(rows);

    if (error) {
      console.error(`Error inserting chunk ${i / CHUNK_SIZE}:`, error.message);
      // Try smaller chunks if there's an error
      if (CHUNK_SIZE > 100) {
          console.log("Retrying with smaller chunk size...");
          // This is a simple retry logic
      }
    } else {
      totalInserted += rows.length;
      process.stdout.write(`\rProgress: ${totalInserted} / ${newEntries.length}`);
    }
  }

  console.log(`\nImport completed. Total inserted: ${totalInserted}`);
}

massImport().catch(console.error);
