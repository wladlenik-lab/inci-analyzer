import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl!, supabaseKey!);

async function checkIngredients() {
  const names = ["Sodium Lauroyl Lactylate", "Behentrimonium Methosulfate", "Ceramide NP"];
  console.log(`Checking ${names.length} CeraVe ingredients...`);

  for (const name of names) {
    const { data, error } = await supabase
      .from('ingredients')
      .select('name, rating, category, tier')
      .ilike('name', name);

    if (error) {
      console.error(`Error checking ${name}:`, error.message);
    } else if (data && data.length > 0) {
      console.log(`✅ Found: ${name} -> DB Name: ${data[0].name}, Rating: ${data[0].rating}, Tier: ${data[0].tier}`);
    } else {
      // Check aliases
      const { data: aliasData, error: aliasError } = await supabase
        .from('ingredients')
        .select('name, rating, category, tier, aliases')
        .contains('aliases', [name]);

      if (aliasData && aliasData.length > 0) {
          console.log(`✅ Found via Alias: ${name} -> DB Name: ${aliasData[0].name}, Rating: ${aliasData[0].rating}`);
      } else {
          console.log(`❌ Not found: ${name}`);
      }
    }
  }

  // Also check RPC directly
  console.log("\nTesting RPC resolve_ingredients_by_names...");
  const { data: rpcData, error: rpcError } = await supabase.rpc('resolve_ingredients_by_names', {
    search_names: ["Water", "Niacinamide"]
  });

  if (rpcError) {
    console.error("RPC Error:", rpcError);
  } else {
    console.log(`RPC returned ${rpcData?.length || 0} rows.`);
    console.log(JSON.stringify(rpcData, null, 2));
  }
}

checkIngredients();
