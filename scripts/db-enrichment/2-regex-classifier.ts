import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing ENV variables: VITE_SUPABASE_URL and (SUPABASE_SERVICE_KEY or VITE_SUPABASE_ANON_KEY)");
  process.exit(1);
}

if (!process.env.SUPABASE_SERVICE_KEY) {
  console.warn("⚠️ Using ANON_KEY. This might fail if RLS is enabled.");
}

const supabase = createClient(supabaseUrl, supabaseKey);

const RULES = [
  {
    pattern: /(Extract|Water|Juice|Leaf|Root|Seed|Flower)/i,
    updates: { category: 'botanical', rating: 'good', pregnancy_safe: true, functions: ['soothing', 'antioxidant'] }
  },
  {
    pattern: /(-cone|-siloxane|-conol)$/i,
    updates: { category: 'silicone', rating: 'warning', functions: ['emollient', 'film_forming'] }
  },
  {
    pattern: /Paraben$/i,
    updates: { category: 'preservative', rating: 'bad', pregnancy_safe: false }
  },
  {
    pattern: /^PEG-|^PPG-/i,
    updates: { category: 'emulsifier', rating: 'warning' }
  },
  {
    pattern: /(Fragrance|Parfum|Limonene|Linalool|Citronellol|Geraniol)/i,
    updates: { category: 'fragrance', rating: 'warning', functions: ['perfuming'] }
  }
];

async function runRegexClassifier() {
  console.log("Fetching unclassified ingredients...");
  
  // Get all unknown or tier 3 ingredients
  const { data: ingredients, error } = await supabase
    .from('ingredients')
    .select('id, name')
    .eq('tier', 3);

  if (error) {
    console.error("Error fetching ingredients:", error);
    return;
  }

  console.log(`Found ${ingredients.length} unclassified ingredients.`);
  let updatedCount = 0;

  for (const ingredient of ingredients) {
    let matched = false;
    for (const rule of RULES) {
      if (rule.pattern.test(ingredient.name)) {
        // Upgrade to Tier 2
        const updates = { ...rule.updates, tier: 2 };
        
        const { error: updateError } = await supabase
          .from('ingredients')
          .update(updates)
          .eq('id', ingredient.id);
          
        if (updateError) {
          console.error(`Error updating ${ingredient.name}:`, updateError);
        } else {
          updatedCount++;
        }
        matched = true;
        break; // stop at first match
      }
    }
  }

  console.log(`✅ Classified ${updatedCount} ingredients automatically via Regex.`);
}

runRegexClassifier();
