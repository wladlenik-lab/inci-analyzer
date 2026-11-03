/**
 * coverage-audit-2.ts — Part 2: Quick category check using SQL
 */
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';
dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY!
);

async function quickCheck() {
  // ===== UV GENERATION =====
  console.log("=== UV FILTER GENERATION ===\n");
  const { data: uvGen } = await supabase
    .from('ingredients')
    .select('uv_filter_generation')
    .not('uv_filter_generation', 'is', null)
    .limit(100);
  
  const genDist: Record<number, number> = {};
  if (uvGen) {
    uvGen.forEach(r => { genDist[r.uv_filter_generation] = (genDist[r.uv_filter_generation]||0) + 1; });
    console.log("  UV generation distribution:", JSON.stringify(genDist));
  }

  const { count: totalUV } = await supabase
    .from('ingredients').select('*',{count:'exact',head:true}).not('uv_filter_generation','is',null);
  console.log(`  Total with uv_filter_generation: ${totalUV}`);

  // ===== EXFOLIANTS (single query) =====
  console.log("\n=== EXFOLIANTS ===\n");
  const exfoliants = ['glycolic acid','lactic acid','salicylic acid','mandelic acid','azelaic acid','gluconolactone'];
  for (const e of exfoliants) {
    const { data } = await supabase.from('ingredients').select('name,rating,category').ilike('name',`%${e}%`).limit(1);
    if (data && data[0]) console.log(`  ✅ ${data[0].name}: ${data[0].category}/${data[0].rating}`);
    else console.log(`  ❌ ${e}: NOT FOUND`);
  }

  // ===== ANTI-AGING (single query) =====
  console.log("\n=== ANTI-AGING ACTIVES ===\n");
  const antiAging = ['niacinamide','retinol','ascorbic acid','hyaluronic acid','ceramide','peptide','panthenol','centella','bakuchiol','ferulic','tranexamic','alpha arbutin','resveratrol','caffeine','squalane'];
  for (const a of antiAging) {
    const { data } = await supabase.from('ingredients').select('name,rating,category').ilike('name',`%${a}%`).limit(1);
    if (data && data[0]) console.log(`  ✅ ${data[0].name.padEnd(45)} ${data[0].category}/${data[0].rating}`);
    else console.log(`  ❌ ${a}`);
  }

  // ===== CONFLICTS / SYNERGIES =====
  console.log("\n=== CONFLICTS & SYNERGIES ===\n");
  const { count: hasConflicts } = await supabase.from('ingredients').select('*',{count:'exact',head:true}).not('conflicts','eq','{}');
  const { count: hasSynergies } = await supabase.from('ingredients').select('*',{count:'exact',head:true}).not('synergies','eq','{}');
  console.log(`  Has conflicts: ${hasConflicts || 0}`);
  console.log(`  Has synergies: ${hasSynergies || 0}`);

  // ===== ALLERGEN / COMEDOGENIC =====
  console.log("\n=== ALLERGEN & COMEDOGENIC ===\n");
  const { count: hasAllergenTrue } = await supabase.from('ingredients').select('*',{count:'exact',head:true}).eq('allergen_flag',true);
  const { count: hasComedo } = await supabase.from('ingredients').select('*',{count:'exact',head:true}).not('comedogenic','is',null);
  console.log(`  allergen_flag=true: ${hasAllergenTrue || 0}`);
  console.log(`  Has comedogenic rating: ${hasComedo || 0}`);

  // ===== SKIN TYPE FIT =====
  console.log("\n=== SKIN TYPE FIT ===\n");
  const { count: skinFit } = await supabase.from('ingredients').select('*',{count:'exact',head:true}).not('skin_type_fit','is',null);
  console.log(`  Has skin_type_fit: ${skinFit || 0}`);

  // Check actually filled skin_type_fit (not null but has values)
  const { data: stfSample } = await supabase
    .from('ingredients')
    .select('name, skin_type_fit')
    .not('skin_type_fit', 'is', null)
    .limit(5);
  if (stfSample) {
    console.log("  Sample skin_type_fit:");
    stfSample.forEach(s => console.log(`    ${s.name}: ${JSON.stringify(s.skin_type_fit)}`));
  }

  console.log("\n=== DONE ===");
}

quickCheck().catch(console.error);
