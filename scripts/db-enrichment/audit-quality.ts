import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl!, supabaseKey!);

async function auditLatest() {
  console.log("--- Quality Audit: Latest AI Enriched Ingredients ---");
  
  const { data, error } = await supabase
    .from('ingredients')
    .select('*')
    .eq('source', 'ollama_professional_enrichment')
    .order('updated_at', { ascending: false })
    .limit(10);

  if (error) {
    console.error("Audit failed:", error.message);
    return;
  }

  if (!data || data.length === 0) {
    console.log("No ingredients found with 'ollama_professional_enrichment' source yet.");
    return;
  }

  data.forEach((ing, index) => {
    console.log(`\n[${index + 1}] ${ing.name.toUpperCase()}`);
    console.log(`- Rating: ${ing.rating} | Category: ${ing.category}`);
    console.log(`- Description: ${ing.description}`);
    console.log(`- Face Functions: ${JSON.stringify(ing.functions)}`);
    console.log(`- Hair Functions: ${JSON.stringify(ing.hair_functions)}`);
    console.log(`- Skin Match: ${JSON.stringify(ing.skin_type_fit)}`);
    console.log(`- Sulfate Free: ${ing.sulfate_free} | Silicone Free: ${ing.silicone_free} | Water Soluble: ${ing.water_soluble}`);
    console.log(`- Aliases: ${JSON.stringify(ing.aliases)}`);
  });
}

auditLatest();
