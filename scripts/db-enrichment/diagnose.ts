/**
 * Quick diagnostic: check if hair columns exist, sample data quality,
 * and identify problematic classifications
 */
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl!, supabaseKey!);

async function diagnose() {
  console.log("=== DB Diagnostic Report ===\n");

  // 1. Check if hair columns exist by trying to select them
  console.log("1. Checking hair-specific columns...");
  const { data: sample, error: colError } = await supabase
    .from('ingredients')
    .select('id, name, hair_functions, sulfate_free, water_soluble, silicone_free, fungal_scalp_safe')
    .limit(1);

  if (colError) {
    console.log("   ❌ Hair columns DO NOT EXIST yet. Migration 007 needed!");
    console.log("   Error:", colError.message);
  } else {
    console.log("   ✅ Hair columns exist. Sample:", JSON.stringify(sample?.[0], null, 2));
  }

  // 2. Check more columns
  const { data: sample2, error: col2Error } = await supabase
    .from('ingredients')
    .select('id, name, scalp_irritant, film_forming, dht_blocker, protein_sensitive, hair_porosity_fit, hair_type_fit, scalp_type_fit')
    .limit(1);

  if (col2Error) {
    console.log("   ❌ Extended hair columns DO NOT EXIST. Migration 007 needed!");
    console.log("   Error:", col2Error.message);
  } else {
    console.log("   ✅ Extended hair columns exist.");
  }

  // 3. Distribution of categories in Tier 2
  console.log("\n2. Tier 2 Category Distribution (top 20):");
  const categories = ['active', 'emollient', 'surfactant', 'uv_filter', 'antioxidant',
    'soothing', 'humectant', 'peptide', 'botanical', 'preservative',
    'emulsifier', 'fragrance', 'silicone', 'other'];

  for (const cat of categories) {
    const { count } = await supabase
      .from('ingredients')
      .select('*', { count: 'exact', head: true })
      .eq('tier', 2)
      .eq('category', cat);
    if (count && count > 0) {
      console.log(`   ${cat}: ${count}`);
    }
  }

  // 4. Distribution of ratings in Tier 2
  console.log("\n3. Tier 2 Rating Distribution:");
  for (const rating of ['good', 'warning', 'bad', 'unknown']) {
    const { count } = await supabase
      .from('ingredients')
      .select('*', { count: 'exact', head: true })
      .eq('tier', 2)
      .eq('rating', rating);
    if (count && count > 0) {
      console.log(`   ${rating}: ${count}`);
    }
  }

  // 5. Sample problematic CI dyes
  console.log("\n4. CI Dyes classification check:");
  const { data: ciDyes } = await supabase
    .from('ingredients')
    .select('name, category, rating, functions, hair_functions, description, source')
    .like('name', 'CI %')
    .limit(5);

  if (ciDyes) {
    for (const dye of ciDyes) {
      console.log(`   ${dye.name}: cat=${dye.category} rating=${dye.rating} src=${dye.source}`);
      console.log(`     functions: ${JSON.stringify(dye.functions)}`);
      console.log(`     hair_functions: ${JSON.stringify(dye.hair_functions)}`);
      console.log(`     description: ${dye.description || '(empty)'}`);
    }
  }

  // 6. Sample good Tier 1 data
  console.log("\n5. Sample Tier 1 data (reference quality):");
  const { data: tier1 } = await supabase
    .from('ingredients')
    .select('name, category, rating, functions, hair_functions, conflicts, synergies, typical_concentration, description, notes')
    .eq('tier', 1)
    .limit(3);

  if (tier1) {
    for (const item of tier1) {
      console.log(`   ${item.name}: cat=${item.category} rating=${item.rating}`);
      console.log(`     functions: ${JSON.stringify(item.functions)}`);
      console.log(`     hair_functions: ${JSON.stringify(item.hair_functions)}`);
      console.log(`     conflicts: ${JSON.stringify(item.conflicts)}`);
      console.log(`     synergies: ${JSON.stringify(item.synergies)}`);
      console.log(`     typical_concentration: ${item.typical_concentration}`);
      console.log(`     description: ${item.description?.substring(0, 80)}...`);
      console.log(`     notes: ${item.notes?.substring(0, 80) || '(empty)'}`);
    }
  }

  // 7. Sample Tier 2 with old source (what needs enrichment)
  console.log("\n6. Sample Tier 2 old source (needs enrichment):");
  const { data: oldTier2 } = await supabase
    .from('ingredients')
    .select('name, category, rating, functions, hair_functions, description, source')
    .eq('tier', 2)
    .or('source.eq.json_import,source.eq.ollama_mass_enrichment')
    .limit(5);

  if (oldTier2) {
    for (const item of oldTier2) {
      console.log(`   ${item.name}: cat=${item.category} rating=${item.rating} src=${item.source}`);
      console.log(`     functions: ${JSON.stringify(item.functions)}`);
      console.log(`     hair_functions: ${JSON.stringify(item.hair_functions)}`);
      console.log(`     description: ${item.description?.substring(0, 80) || '(empty)'}`);
    }
  }

  // 8. How many ingredients have empty functions AND empty hair_functions
  const { count: noFunctions } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .eq('functions', '{}')
    .eq('hair_functions', '{}');

  console.log(`\n7. Ingredients with NO functions at all (face+hair empty): ${noFunctions}`);

  // 9. Count by source
  console.log("\n8. Distribution by source:");
  const sources = ['json_import', 'ollama_mass_enrichment', 'ollama_professional_enrichment', 'regex_classifier', 'known', 'manual', 'cosing'];
  for (const src of sources) {
    const { count } = await supabase
      .from('ingredients')
      .select('*', { count: 'exact', head: true })
      .eq('source', src);
    if (count && count > 0) {
      console.log(`   ${src}: ${count}`);
    }
  }
  // Also check null source
  const { count: nullSrc } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .is('source', null);
  if (nullSrc && nullSrc > 0) console.log(`   NULL: ${nullSrc}`);
}

diagnose().catch(console.error);
