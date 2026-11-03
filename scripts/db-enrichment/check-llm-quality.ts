import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';
dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY!
);

async function checkLLM() {
  console.log("=== LLM PROFESSIONAL ENRICHMENT AUDIT ===\n");

  const { data: sample, error } = await supabase
    .from('ingredients')
    .select('name, rating, category, description, functions, hair_functions, comedogenic, conflicts, synergies, typical_concentration, aliases, allergen_flag, pregnancy_safe, skin_type_fit')
    .eq('source', 'ollama_professional_enrichment')
    .limit(100);

  if (error) { console.error("Error:", error); return; }
  if (!sample) { console.log("No data"); return; }

  console.log(`Found: ${sample.length} LLM-enriched ingredients (sample)\n`);

  // Issues
  let issues = 0;
  let emptyDesc = 0, emptyFuncs = 0, emptyHair = 0;
  let noConflicts = 0, noSynergies = 0, noConc = 0, noAliases = 0;
  let badComedo = 0;

  const VALID_CATS = ['active','emollient','surfactant','uv_filter','antioxidant','soothing','humectant','peptide','botanical','preservative','emulsifier','fragrance','silicone','other'];

  for (const item of sample) {
    if (!item.description) emptyDesc++;
    if (!item.functions || item.functions.length === 0) emptyFuncs++;
    if (!item.hair_functions || item.hair_functions.length === 0) emptyHair++;
    if (!item.conflicts || item.conflicts.length === 0) noConflicts++;
    if (!item.synergies || item.synergies.length === 0) noSynergies++;
    if (!item.typical_concentration) noConc++;
    if (!item.aliases || item.aliases.length === 0) noAliases++;
    if (item.comedogenic !== null && (item.comedogenic < 0 || item.comedogenic > 5)) badComedo++;
    if (!VALID_CATS.includes(item.category)) issues++;
  }

  const total = sample.length;
  console.log(`QUALITY (out of ${total}):`);
  console.log(`  Empty description:    ${emptyDesc}/${total} (${Math.round(emptyDesc/total*100)}%)`);
  console.log(`  Empty functions:      ${emptyFuncs}/${total} (${Math.round(emptyFuncs/total*100)}%)`);
  console.log(`  Empty hair_functions: ${emptyHair}/${total} (${Math.round(emptyHair/total*100)}%)`);
  console.log(`  No conflicts:         ${noConflicts}/${total} (${Math.round(noConflicts/total*100)}%)`);
  console.log(`  No synergies:         ${noSynergies}/${total} (${Math.round(noSynergies/total*100)}%)`);
  console.log(`  No concentration:     ${noConc}/${total} (${Math.round(noConc/total*100)}%)`);
  console.log(`  No aliases:           ${noAliases}/${total} (${Math.round(noAliases/total*100)}%)`);
  console.log(`  Invalid category:     ${issues}`);

  // Category distribution
  const catDist: Record<string,number> = {};
  const ratingDist: Record<string,number> = {};
  sample.forEach(i => {
    catDist[i.category] = (catDist[i.category] || 0) + 1;
    ratingDist[i.rating] = (ratingDist[i.rating] || 0) + 1;
  });

  console.log(`\nCATEGORIES:`);
  Object.entries(catDist).sort((a,b) => b[1]-a[1]).forEach(([k,v]) => console.log(`  ${k}: ${v}`));
  console.log(`\nRATINGS:`);
  Object.entries(ratingDist).sort((a,b) => b[1]-a[1]).forEach(([k,v]) => console.log(`  ${k}: ${v}`));

  console.log(`\nSAMPLE (first 10):`);
  sample.slice(0, 10).forEach((item, i) => {
    console.log(`  ${i+1}. ${(item.name||'').substring(0,45).padEnd(47)} ${item.category}/${item.rating} | f:${(item.functions||[]).length} hf:${(item.hair_functions||[]).length} cf:${(item.conflicts||[]).length} sy:${(item.synergies||[]).length} | ${(item.description||'').substring(0,40)}`);
  });

  // Check allergen_flag for known allergens
  const allergens = sample.filter(i => {
    const n = (i.name||'').toLowerCase();
    return ['limonene','linalool','citral','geraniol','coumarin','benzyl'].some(a => n.includes(a));
  });
  console.log(`\n  Allergen check: ${allergens.length} fragrance allergens in sample`);
  const allergenOk = allergens.filter(i => i.allergen_flag === true).length;
  console.log(`  Allergen flag correct: ${allergenOk}/${allergens.length}`);
}

checkLLM().catch(console.error);
