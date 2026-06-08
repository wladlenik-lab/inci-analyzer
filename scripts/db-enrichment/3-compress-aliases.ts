import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing ENV variables");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

function normalizeName(name: string): string {
  if (!name) return "";
  return name.toLowerCase().replace(/[\(\)\[\]]/g, '').replace(/\s+/g, ' ').trim();
}

async function getAllIngredients(): Promise<any[]> {
  let all: any[] = [];
  let from = 0;
  const pageSize = 1000; // Stick to Supabase default limit for safety

  console.log("Fetching all ingredients for deduplication...");
  while (true) {
    const { data, error } = await supabase
      .from('ingredients')
      .select('id, name, tier, aliases')
      .range(from, from + pageSize - 1);

    if (error) {
      console.error('Error fetching:', error.message);
      break;
    }
    if (!data || data.length === 0) break;

    all = all.concat(data);
    from += data.length;
    process.stdout.write(`\rLoaded ${all.length} ingredients...`);
    if (data.length < pageSize) break;
  }
  console.log("\nFetch complete.");
  return all;
}

async function compressAliases() {
  const all = await getAllIngredients();
  
  // Map normalized name -> canonical ingredient
  // Tier 1 has priority, then Tier 2
  const canonicalMap = new Map<string, any>();
  
  console.log("Building canonical map...");
  // First pass: Tier 1
  for (const item of all.filter(i => i.tier === 1)) {
    const norm = normalizeName(item.name);
    if (!canonicalMap.has(norm)) canonicalMap.set(norm, item);
  }
  // Second pass: Tier 2 (if not already in map)
  for (const item of all.filter(i => i.tier === 2)) {
    const norm = normalizeName(item.name);
    if (!canonicalMap.has(norm)) canonicalMap.set(norm, item);
  }

  console.log(`Unique canonical ingredients found: ${canonicalMap.size}`);
  
  let mergedCount = 0;
  
  for (const item of all) {
    const norm = normalizeName(item.name);
    const canonical = canonicalMap.get(norm);
    
    if (canonical && canonical.id !== item.id) {
      // Merge item into canonical
      console.log(`Merging "${item.name}" (ID: ${item.id}) -> "${canonical.name}" (ID: ${canonical.id})`);
      
      const currentAliases = canonical.aliases || [];
      const newAliases = [...new Set([...currentAliases, item.name, ...(item.aliases || [])])];
      
      // Update canonical
      await supabase.from('ingredients').update({
        aliases: newAliases
      }).eq('id', canonical.id);
      
      // Delete duplicate
      await supabase.from('ingredients').delete().eq('id', item.id);
      mergedCount++;
    }
  }

  console.log(`✅ Deduplication complete. Merged ${mergedCount} duplicates into aliases.`);
}

compressAliases().catch(console.error);
