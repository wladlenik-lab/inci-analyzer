import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY!
);

async function checkLLMQuality() {
  // 1. Count by source
  const { data: sourceStats } = await supabase.rpc('unknown_ingredients_count');
  
  // Manual source count via raw query
  console.log("=== SOURCE DISTRIBUTION ===");
  for (const src of ['regex_classifier', 'ollama_professional_enrichment', 'json_import', 'ollama_mass_enrichment', 'ollama_local_enrichment', 'manual']) {
    const { count } = await supabase
      .from('ingredients')
      .select('*', { count: 'exact', head: true })
      .eq('source', src);
    console.log(`  ${src}: ${count}`);
  }
  
  // 2. Sample 5 LLM-enriched ingredients
  console.log("\n=== LLM SAMPLE (last 5 enriched) ===");
  const { data: samples } = await supabase
    .from('ingredients')
    .select('name, rating, category, description, functions, hair_functions, pregnancy_safe, comedogenic, conflicts, synergies, skin_type_fit, sulfate_free, dht_blocker, source, updated_at')
    .eq('source', 'ollama_professional_enrichment')
    .order('updated_at', { ascending: false })
    .limit(5);

  if (samples) {
    for (const s of samples) {
      console.log(`\n  📦 ${s.name}`);
      console.log(`     rating: ${s.rating} | category: ${s.category}`);
      console.log(`     description: ${s.description}`);
      console.log(`     functions: ${JSON.stringify(s.functions)}`);
      console.log(`     hair_functions: ${JSON.stringify(s.hair_functions)}`);
      console.log(`     pregnancy_safe: ${s.pregnancy_safe} | comedogenic: ${s.comedogenic}`);
      console.log(`     conflicts: ${JSON.stringify(s.conflicts)}`);
      console.log(`     synergies: ${JSON.stringify(s.synergies)}`);
      console.log(`     skin_type_fit: ${JSON.stringify(s.skin_type_fit)}`);
      console.log(`     sulfate_free: ${s.sulfate_free} | dht_blocker: ${s.dht_blocker}`);
      console.log(`     updated: ${s.updated_at}`);
    }
  }

  // 3. Check unknown_ingredients table
  const { count: unknownCount } = await supabase
    .from('unknown_ingredients')
    .select('*', { count: 'exact', head: true });
  console.log(`\n=== UNKNOWN INGREDIENTS TABLE ===`);
  console.log(`  Remaining: ${unknownCount}`);

  // 4. Without description still
  const { count: noDesc } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .or('description.eq."",description.is.null');
  console.log(`\n=== WITHOUT DESCRIPTION: ${noDesc} ===`);
}

checkLLMQuality().catch(console.error);
