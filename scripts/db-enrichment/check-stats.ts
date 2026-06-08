import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl!, supabaseKey!);

async function checkStats() {
  console.log("--- Database Stats ---");
  
  const { count: total, error: totalError } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true });
    
  if (totalError) {
    console.error(totalError);
    return;
  }

  const { count: t1, error: t1Error } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .eq('tier', 1);

  const { count: t2, error: t2Error } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .eq('tier', 2);

  const { count: t3, error: t3Error } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .eq('tier', 3);

  const { count: emptyDesc, error: descError } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .or('description.eq."",description.is.null');

  const { count: oldSource, error: oldSourceError } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .or('source.eq.ollama_mass_enrichment,source.eq.json_import');

  const { count: profSource, error: profSourceError } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .eq('source', 'ollama_professional_enrichment');

  console.log(`Total Ingredients: ${total}`);
  console.log(`Tier 1 (Golden): ${t1}`);
  console.log(`Tier 2 (Enriched): ${t2}`);
  console.log(`Tier 3 (Raw): ${t3}`);
  console.log(`-------------------`);
  console.log(`Without description: ${emptyDesc}`);
  console.log(`Old source (need upgrade): ${oldSource}`);
  console.log(`Professional Upgrade Done: ${profSource}`);
}

checkStats();
