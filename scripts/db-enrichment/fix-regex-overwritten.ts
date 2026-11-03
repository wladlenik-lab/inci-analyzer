/**
 * fix-regex-overwritten.ts — Restore regex-classified ingredients that LLM overwrote
 * 
 * The LLM script (before fix) was re-processing regex_classifier ingredients
 * and changing their source to ollama_professional_enrichment.
 * This script re-runs regex rules on those ingredients to restore proper data.
 */
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY!
);

async function fix() {
  // Count current sources
  console.log("=== BEFORE FIX ===");
  for (const src of ['regex_classifier', 'ollama_professional_enrichment', 'json_import']) {
    const { count } = await supabase
      .from('ingredients').select('*', { count: 'exact', head: true }).eq('source', src);
    console.log(`  ${src}: ${count}`);
  }

  // Find LLM-processed ingredients whose names match regex patterns
  // We'll just re-run the regex classifier on ALL ollama_professional_enrichment entries
  const { data: llmItems } = await supabase
    .from('ingredients')
    .select('id, name')
    .eq('source', 'ollama_professional_enrichment');

  if (!llmItems || llmItems.length === 0) {
    console.log("No LLM-processed items found.");
    return;
  }

  console.log(`\nChecking ${llmItems.length} LLM-processed ingredients against regex rules...`);

  // Import the RULES from the regex classifier
  // We'll inline the key patterns here for speed
  const RULES: { label: string; pattern: RegExp; category: string; rating: string }[] = [
    { label: 'CI dyes', pattern: /^CI\s+\d{4,5}/i, category: 'other', rating: 'warning' },
    { label: 'Mineral pigments', pattern: /^(Iron Oxides|CI 77491|CI 77492|CI 77499|Mica|Titanium Dioxide|Zinc Oxide|Ultramarines)/i, category: 'other', rating: 'good' },
    { label: 'Silicones', pattern: /(-cone|-siloxane|-conol|silsesquioxane|silicate|trimethylsiloxy|dimethiconol|silicone quaternium)/i, category: 'silicone', rating: 'warning' },
    { label: 'Parabens', pattern: /paraben/i, category: 'preservative', rating: 'bad' },
    { label: 'PEG/PPG', pattern: /^PEG[-\/]|^PPG[-\/]|^PEG\/PPG/i, category: 'emulsifier', rating: 'warning' },
    { label: 'Fragrance', pattern: /^(Fragrance|Parfum|Perfume|Aroma)$/i, category: 'fragrance', rating: 'warning' },
    { label: 'Botanical extracts', pattern: /(Extract$|Root Extract|Leaf Extract|Bark Extract|Flower Extract|Seed Extract|Fruit Extract|Juice$)/i, category: 'botanical', rating: 'good' },
    { label: 'Plant oils', pattern: /(Seed Oil$|Kernel Oil$|Fruit Oil$|Nut Oil$|Olea Europaea|Argania Spinosa|Simmondsia Chinensis|Squalane)/i, category: 'emollient', rating: 'good' },
    { label: 'Humectants', pattern: /^(Glycerin|Propylene Glycol|Butylene Glycol|Sorbitol|Hyaluronic Acid|Sodium Hyaluronate)$/i, category: 'humectant', rating: 'good' },
    { label: 'Peptides', pattern: /(Peptide$|Oligopeptide|Polypeptide|Acetyl Hexapeptide|Palmitoyl)/i, category: 'peptide', rating: 'good' },
    { label: 'AHAs', pattern: /^(Glycolic Acid|Lactic Acid|Mandelic Acid|Tartaric Acid|Malic Acid)$/i, category: 'active', rating: 'good' },
    { label: 'Retinoids', pattern: /^(Retinol|Retinal|Retinyl Palmitate|Retinyl Acetate|Bakuchiol)$/i, category: 'active', rating: 'good' },
    { label: 'Niacinamide', pattern: /^Niacinamide$/i, category: 'active', rating: 'good' },
    { label: 'Water', pattern: /^(Water|Aqua|Eau)$/i, category: 'other', rating: 'good' },
    { label: 'Thickeners', pattern: /(Gum$|Carbomer|Xanthan Gum|Cellulose Gum|Hydroxyethylcellulose)/i, category: 'other', rating: 'good' },
    { label: 'Emulsifiers', pattern: /^(Glyceryl Stearate|Cetearyl Alcohol|Stearyl Alcohol|Cetyl Alcohol|Polysorbate \d)/i, category: 'emulsifier', rating: 'good' },
    { label: 'Cationic conditioners', pattern: /(Behentrimonium|Cetrimonium|Stearamidopropyl|Guar Hydroxypropyltrimonium|Polyquaternium-\d+)/i, category: 'other', rating: 'good' },
    { label: 'Waxes', pattern: /(Beeswax|Cera Alba|Candelilla Wax|Carnauba Wax|Copernicia Cerifera)/i, category: 'emollient', rating: 'good' },
  ];

  let matched = 0;
  let restored = 0;
  const toRestore: { id: string; name: string; label: string }[] = [];

  for (const item of llmItems) {
    for (const rule of RULES) {
      if (rule.pattern.test(item.name)) {
        toRestore.push({ id: item.id, name: item.name, label: rule.label });
        matched++;
        break;
      }
    }
  }

  console.log(`  Matched regex patterns: ${matched}/${llmItems.length}`);
  
  if (matched === 0) {
    console.log("✅ Nothing to restore — LLM items don't match regex patterns.");
    return;
  }

  console.log(`\nRestoring ${toRestore.length} ingredients to regex_classifier source...`);
  
  // We need to re-run the full regex classifier on these names
  // Simplest: just set source back to regex_classifier, the next regex run will update them
  // Better: trigger the full regex classifier which already handles this
  
  // Actually, just reset source to json_import so the regex classifier picks them up
  for (const item of toRestore) {
    const { error } = await supabase
      .from('ingredients')
      .update({ source: 'json_import' })
      .eq('id', item.id);
    if (!error) restored++;
  }

  console.log(`  Reset ${restored} items to json_import source.`);
  console.log(`\n=== AFTER FIX ===`);
  for (const src of ['regex_classifier', 'ollama_professional_enrichment', 'json_import']) {
    const { count } = await supabase
      .from('ingredients').select('*', { count: 'exact', head: true }).eq('source', src);
    console.log(`  ${src}: ${count}`);
  }

  console.log(`\n✅ Done. Run regex classifier next to re-classify these ${restored} items.`);
}

fix().catch(console.error);
