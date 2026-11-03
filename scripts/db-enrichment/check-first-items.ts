import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY!
);

async function check() {
  // Sample first 20 json_import ingredients (alphabetically)
  const { data } = await supabase
    .from('ingredients')
    .select('name')
    .eq('source', 'json_import')
    .order('name', { ascending: true })
    .limit(30);

  console.log("=== First 30 json_import ingredients (by name) ===");
  data?.forEach((d, i) => console.log(`  ${i+1}. "${d.name}"`));

  // Check how many total remain
  const { count } = await supabase
    .from('ingredients').select('*', { count: 'exact', head: true })
    .eq('source', 'json_import');
  console.log(`\nTotal json_import remaining: ${count}`);
}

check().catch(console.error);
