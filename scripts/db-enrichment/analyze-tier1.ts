import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl!, supabaseKey!);

async function analyzeTier1() {
  console.log("--- Tier 1 Deep Dive Analysis ---");
  
  // 1. Get total Tier 1
  const { count: t1Count } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .eq('tier', 1);

  console.log(`Current Tier 1 count: ${t1Count}`);

  // 2. Look for ingredients that have verified=true but tier != 1
  const { data: verifiedNotT1, error: e1 } = await supabase
    .from('ingredients')
    .select('name, tier, source, verified')
    .eq('verified', true)
    .neq('tier', 1);

  if (verifiedNotT1 && verifiedNotT1.length > 0) {
    console.log(`Found ${verifiedNotT1.length} verified ingredients that are NOT Tier 1:`);
    verifiedNotT1.slice(0, 10).forEach(i => console.log(`- ${i.name} (Tier: ${i.tier}, Source: ${i.source})`));
  }

  // 3. Look for ingredients with detailed info (conflicts/synergies) but tier != 1
  const { data: detailedNotT1, error: e2 } = await supabase
    .from('ingredients')
    .select('name, tier, source')
    .neq('tier', 1)
    .not('conflicts', 'is', null);

  if (detailedNotT1 && detailedNotT1.length > 0) {
    const realDetailed = detailedNotT1.filter(i => (i as any).conflicts && (i as any).conflicts.length > 0);
    if (realDetailed.length > 0) {
        console.log(`\nFound ${realDetailed.length} ingredients with CONFLICTS that are NOT Tier 1:`);
        realDetailed.slice(0, 10).forEach(i => console.log(`- ${i.name} (Tier: ${i.tier})`));
    }
  }

  // 4. Check if some Tier 1 ingredients became aliases
  const { data: aliasCount, error: e3 } = await supabase
    .from('ingredients')
    .select('aliases')
    .eq('tier', 1);
  
  const totalAliasesForT1 = aliasCount?.reduce((acc, curr) => acc + (curr.aliases?.length || 0), 0) || 0;
  console.log(`\nTier 1 ingredients cover an additional ${totalAliasesForT1} synonyms via Aliases.`);
}

analyzeTier1();
