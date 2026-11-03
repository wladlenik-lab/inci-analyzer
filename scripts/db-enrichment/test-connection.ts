import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const s = createClient(
  process.env.VITE_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY!
);

async function test() {
  console.log("Testing Supabase connection...");
  
  // Test 1: Simple count
  const { count, error } = await s.from('ingredients').select('id', { count: 'exact', head: true }).eq('tier', 2);
  console.log("Test 1 (count):", count, "error:", error?.message);

  // Test 2: Small select
  const { data: small, error: e2 } = await s.from('ingredients').select('id, name, source').eq('tier', 2).limit(5);
  console.log("Test 2 (5 rows):", small?.length, "error:", e2?.message);
  if (small) console.log("  Sample:", small[0]);

  // Test 3: Range query (first 10)
  const { data: range, error: e3 } = await s.from('ingredients').select('id, name, tier, source').eq('tier', 2).range(0, 9);
  console.log("Test 3 (range 0-9):", range?.length, "error:", e3?.message);

  // Test 4: Larger range (1000)
  console.log("Test 4: Fetching 1000 rows...");
  const { data: big, error: e4 } = await s.from('ingredients').select('id, name, tier, source').eq('tier', 2).range(0, 999);
  console.log("  Got:", big?.length, "error:", e4?.message);
}

test().catch(console.error);
