import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

// Ollama Configuration
const OLLAMA_BASE_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const OLLAMA_GENERATE_URL = `${OLLAMA_BASE_URL}/api/generate`;
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3.1:latest';

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing ENV variables: VITE_SUPABASE_URL and (SUPABASE_SERVICE_KEY or VITE_SUPABASE_ANON_KEY)");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

const BATCH_SIZE = 20;

/**
 * Retry helper for Supabase operations
 */
async function retryOperation<T>(operation: () => Promise<T>, maxRetries = 3): Promise<T> {
  let lastError;
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await operation();
    } catch (e) {
      lastError = e;
      console.warn(`Operation failed, retrying (${i + 1}/${maxRetries})...`);
      await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1)));
    }
  }
  throw lastError;
}

async function processLLMBatch() {
  console.log("\n--- Starting New Batch ---");
  
  // 1. First priority: Unknown ingredients from user scans
  let targetIngredients: string[] = [];
  let isFromUnknownTable = false;

  try {
    const { data: unknowns, error: unknownError } = await supabase
      .from('unknown_ingredients')
      .select('id, name, occurrences')
      .order('occurrences', { ascending: false })
      .limit(BATCH_SIZE);

    if (!unknownError && unknowns && unknowns.length > 0) {
      targetIngredients = unknowns.map(u => u.name);
      isFromUnknownTable = true;
      console.log(`Found ${targetIngredients.length} ingredients in unknown_ingredients table.`);
    } else {
      // 2. Second priority: Existing Tier 2 ingredients for Professional Upgrade
      console.log("Fetching Tier 2 ingredients for Professional Upgrade...");
      const { data: tier2, error: tier2Error } = await supabase
        .from('ingredients')
        .select('name')
        .eq('tier', 2)
        .or('description.eq."",description.is.null,source.eq.ollama_mass_enrichment,source.eq.json_import')
        .limit(BATCH_SIZE);

      if (tier2Error) throw tier2Error;
      if (!tier2 || tier2.length === 0) {
        console.log("No ingredients found for enrichment.");
        return false;
      }
      targetIngredients = tier2.map(i => i.name);
      isFromUnknownTable = false;
      console.log(`Found ${targetIngredients.length} Tier 2 ingredients to upgrade.`);
    }
  } catch (e) {
    console.error("Failed to fetch target ingredients:", e);
    return true; // Try again next loop
  }

  console.log(`Processing via Ollama (${OLLAMA_MODEL})...`);
  
  // ... (prompt generation remains the same)
  const prompt = `
You are an expert cosmetic chemist. I will provide a list of ${targetIngredients.length} INCI ingredient names.
Classify each ingredient and return a JSON object with an "ingredients" key containing an array of objects.

STRICT RULES FOR FIELDS:
1. "category": Must be one of: active, emollient, surfactant, uv_filter, antioxidant, soothing, humectant, peptide, botanical, preservative, emulsifier, fragrance, silicone, other.
2. "rating": Must be one of: good, warning, bad.
3. "functions": Use ONLY these keys for face care: hydration, barrier_repair, antioxidant, soothing, brightening, exfoliation, anti_aging, sebum_control, uv_protection, anti_acne, pore_care, anti_inflammatory.
4. "hair_functions": Use these for hair care: cleansing, conditioning, smoothing, strengthening, dandruff_control, scalp_soothing, uv_filter, film_forming, volume.
5. "hair_flags": { "sulfate_free": boolean, "water_soluble": boolean, "silicone_free": boolean }.
6. "aliases": Array of common synonyms (e.g. ["Vitamin B5"] for Panthenol).
7. "description": One concise sentence in Russian.

SCHEMA PER OBJECT:
{
  "name": "Original name",
  "rating": "good" | "warning" | "bad",
  "category": "enum",
  "functions": ["face_keys"],
  "hair_functions": ["hair_keys"],
  "hair_flags": { "sulfate_free": true, "water_soluble": true, "silicone_free": true },
  "pregnancy_safe": boolean,
  "comedogenic": 0-5,
  "aliases": ["synonyms"],
  "description": "Описание на русском"
}

Ingredients to process:
${JSON.stringify(targetIngredients)}
  `;

  try {
    const response = await fetch(OLLAMA_GENERATE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        prompt: prompt,
        stream: false,
        format: "json",
        options: { temperature: 0.1 }
      })
    });

    if (!response.ok) throw new Error(`Ollama responded with status: ${response.status}`);

    const data = await response.json();
    const resultContent = data.response;
    
    let parsedData;
    try {
        parsedData = JSON.parse(resultContent);
    } catch (parseError) {
        console.error("Failed to parse JSON from Ollama. Skipping batch.");
        return true;
    }

    const results = parsedData.ingredients || (Array.isArray(parsedData) ? parsedData : Object.values(parsedData).find(v => Array.isArray(v)));

    if (!Array.isArray(results)) {
        console.error("Result is not an array.");
        return true;
    }

    console.log(`Received ${results.length} classifications. Updating DB...`);

    let insertedCount = 0;
    for (const res of results) {
      try {
        await retryOperation(async () => {
          const { error: insertError } = await supabase.from('ingredients').upsert({
            name: res.name,
            rating: res.rating || 'unknown',
            category: res.category || 'other',
            functions: res.functions || [],
            hair_functions: res.hair_functions || [],
            pregnancy_safe: res.pregnancy_safe ?? true,
            comedogenic: res.comedogenic || 0,
            description: res.description || '',
            aliases: res.aliases || [],
            sulfate_free: res.hair_flags?.sulfate_free ?? true,
            water_soluble: res.hair_flags?.water_soluble ?? true,
            silicone_free: res.hair_flags?.silicone_free ?? (res.category !== 'silicone'),
            tier: 2,
            verified: false,
            source: 'ollama_professional_enrichment',
            updated_at: new Date().toISOString()
          }, { onConflict: 'name' });

          if (insertError) throw insertError;

          if (isFromUnknownTable) {
            const { error: delError } = await supabase.from('unknown_ingredients').delete().eq('name', res.name);
            if (delError) console.warn(`Could not delete ${res.name} from unknowns:`, delError.message);
          }
        });
        insertedCount++;
      } catch (err) {
        console.error(`❌ Permanent failure for ${res.name}:`, err);
      }
    }

    console.log(`✅ Successfully processed ${insertedCount}/${targetIngredients.length} ingredients.`);
    return true; 
  } catch (e) {
    console.error("Batch processing failed:", e);
    return true; // Keep trying next batch
  }
}

async function runLoop() {
  let continueLoop = true;
  let batchCount = 0;
  
  while (continueLoop) {
    batchCount++;
    console.log(`\n=== Batch #${batchCount} ===`);
    continueLoop = await processLLMBatch();
    
    if (continueLoop) {
      console.log("Waiting 2 seconds before next batch...");
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  
  console.log("\n--- Enrichment Process Finished ---");
}

runLoop().catch(console.error);
