import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';
dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY!
);

async function audit() {
  console.log("=== DEEP AUDIT OF LLM ENRICHED DATA ===\n");

  // 1. Get all LLM-enriched ingredients with full fields
  const { data: llmItems } = await supabase
    .from('ingredients')
    .select('*')
    .eq('source', 'ollama_professional_enrichment')
    .order('updated_at', { ascending: false })
    .limit(50);

  if (!llmItems || llmItems.length === 0) {
    console.log("No LLM items found");
    return;
  }

  console.log(`Checking ${llmItems.length} LLM-enriched ingredients...\n`);

  // 2. Check for problems
  let issues = 0;
  const issueList: string[] = [];

  for (const item of llmItems) {
    const problems: string[] = [];

    // Check category is valid
    const validCats = ['active','emollient','surfactant','uv_filter','antioxidant','soothing','humectant','peptide','botanical','preservative','emulsifier','fragrance','silicone','other'];
    if (!validCats.includes(item.category)) {
      problems.push(`invalid category: "${item.category}"`);
    }

    // Check rating is valid
    if (!['good','warning','bad'].includes(item.rating)) {
      problems.push(`invalid rating: "${item.rating}"`);
    }

    // Check description exists
    if (!item.description || item.description.trim() === '') {
      problems.push('empty description');
    }

    // Check functions array is not empty (should have at least 1)
    if (!item.functions || item.functions.length === 0) {
      problems.push('no functions');
    }

    // Check for known misclassifications
    const name = item.name.toLowerCase().replace(/[_*]/g, '').trim();
    
    if ((name === 'limonene' || name === 'd-limonene') && item.category === 'uv_filter') {
      problems.push(`WRONG: limonene should be fragrance, not uv_filter`);
    }
    if (name === 'parfum' && item.comedogenic > 2) {
      problems.push(`WRONG: parfum comedogenic=${item.comedogenic}, should be 0`);
    }
    if (name.includes('paraben') && item.rating !== 'bad') {
      problems.push(`WRONG: paraben should be rating=bad`);
    }

    // Check skin_type_fit structure
    const stf = item.skin_type_fit;
    if (stf) {
      for (const key of ['oily','dry','sensitive','acne']) {
        if (typeof stf[key] !== 'number' || stf[key] < -1 || stf[key] > 1) {
          problems.push(`invalid skin_type_fit.${key}: ${stf[key]}`);
          break;
        }
      }
    }

    // Check for duplicate names (same ingredient different OCR artifacts)
    // e.g. "_prunus amygdalus dulcis oil" and "prunus amygdalus dulcis oil"
    
    if (problems.length > 0) {
      issues++;
      issueList.push(`  ❌ "${item.name}": ${problems.join(', ')}`);
    }
  }

  console.log(`\n=== ISSUES FOUND: ${issues}/${llmItems.length} ===`);
  issueList.forEach(i => console.log(i));

  // 3. Check for duplicate ingredient names
  console.log("\n=== DUPLICATE NAMES CHECK ===");
  const { data: dupes } = await supabase.rpc('unknown_ingredients_count'); // not right, let me check differently
  
  const nameCounts: Record<string, number> = {};
  for (const item of llmItems) {
    const normalized = item.name.toLowerCase().replace(/[_*.]/g, '').replace(/\s+/g, ' ').trim();
    nameCounts[normalized] = (nameCounts[normalized] || 0) + 1;
  }
  
  const duplicates = Object.entries(nameCounts).filter(([_, count]) => count > 1);
  if (duplicates.length > 0) {
    console.log(`  Found ${duplicates.length} duplicate name groups:`);
    duplicates.forEach(([name, count]) => {
      console.log(`    "${name}" appears ${count} times`);
    });
  } else {
    console.log("  No duplicates found in last 50.");
  }

  // 4. Sample: check if conflicts/synergies are filled
  const withConflicts = llmItems.filter(i => i.conflicts && i.conflicts.length > 0).length;
  const withSynergies = llmItems.filter(i => i.synergies && i.synergies.length > 0).length;
  const withAliases = llmItems.filter(i => i.aliases && i.aliases.length > 0).length;
  const withConcentration = llmItems.filter(i => i.typical_concentration && i.typical_concentration.trim() !== '').length;
  const withNotes = llmItems.filter(i => i.notes && i.notes.trim() !== '').length;
  
  console.log(`\n=== FIELD COVERAGE (out of ${llmItems.length}) ===`);
  console.log(`  Has conflicts: ${withConflicts}`);
  console.log(`  Has synergies: ${withSynergies}`);
  console.log(`  Has aliases: ${withAliases}`);
  console.log(`  Has concentration: ${withConcentration}`);
  console.log(`  Has notes: ${withNotes}`);
  console.log(`  Has description: ${llmItems.filter(i => i.description).length}`);
  console.log(`  Has functions: ${llmItems.filter(i => i.functions && i.functions.length > 0).length}`);
  console.log(`  Has hair_functions: ${llmItems.filter(i => i.hair_functions && i.hair_functions.length > 0).length}`);

  // 5. Check previously enriched (earlier batches)
  console.log("\n=== EARLIER LLM ENRICHED (first 5 by date) ===");
  const { data: early } = await supabase
    .from('ingredients')
    .select('name, rating, category, description, functions, hair_functions, comedogenic')
    .eq('source', 'ollama_professional_enrichment')
    .order('updated_at', { ascending: true })
    .limit(5);

  if (early) {
    for (const e of early) {
      console.log(`  ${e.name} → ${e.category}/${e.rating} | desc: ${(e.description || '').substring(0, 60)}... | comed: ${e.comedogenic}`);
    }
  }

  // 6. Check regex_classifier data integrity
  console.log("\n=== REGEX CLASSIFIER SAMPLE (random 5) ===");
  const { data: regexSample } = await supabase
    .from('ingredients')
    .select('name, rating, category, description, functions, hair_functions, source')
    .eq('source', 'regex_classifier')
    .limit(5);

  if (regexSample) {
    for (const r of regexSample) {
      console.log(`  ${r.name} → ${r.category}/${r.rating} | f:${JSON.stringify(r.functions)} | hf:${JSON.stringify(r.hair_functions)}`);
    }
  }
}

audit().catch(console.error);
