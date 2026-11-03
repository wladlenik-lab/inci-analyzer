/**
 * fix-bad-llm-data.ts — Fix known misclassifications from LLM enrichment
 */
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';
dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY!
);

const FRAGRANCE_ALLERGENS = [
  'limonene', 'linalool', 'citral', 'geraniol', 'citronellol', 'coumarin',
  'eugenol', 'farnesol', 'hexyl cinnamal', 'benzyl salicylate', 'benzyl benzoate',
  'alpha-isomethyl ionone', 'butylphenyl methylpropional', 'cinnamal',
  'cinnamyl alcohol', 'isoeugenol', 'hydroxycitronellal', 'anise alcohol',
  'benzyl cinnamate', 'evernia prunastri', 'evernia furfuracea'
];

async function fixBadLLMData() {
  console.log("=== Fixing bad LLM data ===\n");
  
  // 1. Get all LLM-enriched ingredients (select only needed fields)
  const { data: llmItems, error } = await supabase
    .from('ingredients')
    .select('id, name, category, rating, description, functions, hair_functions, comedogenic, allergen_flag')
    .eq('source', 'ollama_professional_enrichment');

  if (error) { console.error("Fetch error:", error.message); return; }

  if (!llmItems) { console.log("No items found"); return; }
  console.log(`Checking ${llmItems.length} LLM-enriched ingredients...`);

  let fixedCount = 0;
  let skippedGarbage = 0;

  for (const item of llmItems) {
    const cleaned = item.name.replace(/[_*.()\[\]]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
    const alphaChars = cleaned.replace(/[^a-zA-Zа-яА-Я]/g, '').length;
    const alphaRatio = alphaChars / Math.max(cleaned.length, 1);
    
    const updates: Record<string, any> = {};
    let needsUpdate = false;

    // Fix 1: OCR garbage — delete or mark
    if (cleaned.length < 3 || alphaRatio < 0.3) {
      console.log(`  🗑️  Deleting OCR garbage: "${item.name}"`);
      await supabase.from('ingredients').delete().eq('id', item.id);
      skippedGarbage++;
      continue;
    }

    // Fix 2: Fragrance allergens misclassified as other categories
    const matchedAllergen = FRAGRANCE_ALLERGENS.find(fa => cleaned.includes(fa));
    if (matchedAllergen && item.category !== 'fragrance') {
      updates.category = 'fragrance';
      updates.rating = 'warning';
      updates.functions = ['perfuming'];
      updates.allergen_flag = true;
      updates.comedogenic = 0;
      updates.description = updates.description || `Известный аллерген отдушки — ${matchedAllergen}. Обязательная маркировка в EU.`;
      needsUpdate = true;
      console.log(`  🔧 "${item.name}" → fragrance (was ${item.category})`);
    }

    // Fix 3: Parfum/Fragrance with wrong comedogenic
    if ((cleaned.includes('parfum') || cleaned.includes('fragrance')) && item.comedogenic > 1) {
      updates.comedogenic = 0;
      needsUpdate = true;
      console.log(`  🔧 "${item.name}" comedogenic: ${item.comedogenic} → 0`);
    }

    // Fix 4: Empty functions — assign category default
    if (!item.functions || item.functions.length === 0) {
      const defaults: Record<string, string[]> = {
        fragrance: ['perfuming'], preservative: ['preservative'], emollient: ['emollient'],
        surfactant: ['cleansing'], emulsifier: ['emulsifying'], humectant: ['hydration'],
        active: ['barrier_repair'], antioxidant: ['antioxidant'], botanical: ['antioxidant'],
        uv_filter: ['uv_protection'], soothing: ['soothing'], peptide: ['anti_aging'],
        silicone: ['emollient'], other: ['solvent'],
      };
      updates.functions = defaults[item.category] || ['solvent'];
      needsUpdate = true;
      console.log(`  🔧 "${item.name}" functions: [] → ${JSON.stringify(updates.functions)}`);
    }

    // Fix 5: Empty description
    if (!item.description || item.description.trim() === '') {
      updates.description = `Косметический ингредиент: ${item.name}.`;
      needsUpdate = true;
    }

    if (needsUpdate) {
      updates.updated_at = new Date().toISOString();
      const { error } = await supabase
        .from('ingredients')
        .update(updates)
        .eq('id', item.id);
      
      if (error) {
        console.error(`  ❌ Error fixing "${item.name}":`, error.message);
      } else {
        fixedCount++;
      }
    }
  }

  console.log(`\n=== DONE ===`);
  console.log(`  Fixed: ${fixedCount}`);
  console.log(`  Deleted (OCR garbage): ${skippedGarbage}`);
  console.log(`  Unchanged: ${llmItems.length - fixedCount - skippedGarbage}`);
}

fixBadLLMData().catch(console.error);
