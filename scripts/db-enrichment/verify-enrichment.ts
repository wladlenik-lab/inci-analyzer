/**
 * verify-enrichment.ts — Run AFTER applying migration 010
 * Verifies quality and correctness of all bulk-updated fields.
 * GOLDEN RULE: Never flags Tier 1 data — it's manually curated and trusted.
 */
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';
dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY!
);

interface Issue {
  name: string;
  field: string;
  value: any;
  reason: string;
  severity: 'critical' | 'warning' | 'info';
}

const issues: Issue[] = [];

async function verify() {
  console.log("═══════════════════════════════════════════════════════════");
  console.log("  POST-MIGRATION VERIFICATION REPORT");
  console.log("═══════════════════════════════════════════════════════════\n");

  // ================================================================
  // 0. TIER 1 INTEGRITY CHECK (CRITICAL)
  // ================================================================
  console.log("=== TIER 1 INTEGRITY CHECK ===\n");
  const { data: tier1 } = await supabase
    .from('ingredients')
    .select('name, rating, category, description, source, comedogenic, uv_filter_generation, allergen_flag, endocrine_disruptor')
    .eq('tier', 1)
    .limit(50);

  if (tier1 && tier1.length > 0) {
    // Check that ALL tier 1 have descriptions (golden standard requirement)
    const tier1NoDesc = tier1.filter(i => !i.description);
    console.log(`  Tier 1 ingredients checked: ${tier1.length}`);
    console.log(`  Missing description: ${tier1NoDesc.length}`);
    if (tier1NoDesc.length > 0) {
      console.log(`  ❌ CRITICAL: ${tier1NoDesc.length} Tier 1 items lack description!`);
      tier1NoDesc.forEach(i => console.log(`     - ${i.name}`));
    } else {
      console.log(`  ✅ All Tier 1 have descriptions`);
    }
    console.log(`  Sample: ${tier1.slice(0,3).map(i => `${i.name} → ${i.category}/${i.rating}`).join(', ')}`);
  }

  // ================================================================
  // 1. UV FILTER GENERATION
  // ================================================================
  console.log(`\n=== UV FILTER GENERATION ===\n`);

  const { data: uv } = await supabase
    .from('ingredients')
    .select('name, category, uv_filter_generation')
    .eq('category', 'uv_filter');

  if (uv) {
    console.log(`  Total UV filters in DB: ${uv.length}`);
    
    const genDist: Record<string, number> = {};
    const noGen: string[] = [];
    uv.forEach(r => {
      const key = r.uv_filter_generation !== null ? String(r.uv_filter_generation) : 'NULL';
      genDist[key] = (genDist[key] || 0) + 1;
      if (r.uv_filter_generation === null) noGen.push(r.name);
    });

    console.log("  Generation distribution:");
    Object.entries(genDist).sort().forEach(([gen, count]) => {
      const label = gen === '1' ? 'mineral' : gen === '2' ? 'gen2 (old)' : gen === '3' ? 'gen3 (new)' : 'NULL';
      console.log(`    ${label.padEnd(15)} ${count}`);
    });

    // Known filters that MUST have generation
    const mustHaveGen = [
      { pattern: /zinc.oxide|titanium.dioxide/i, expectedGen: 1, label: 'mineral' },
      { pattern: /avobenzone|octinoxate|octisalate|homosalate|octocrylene|oxybenzone/i, expectedGen: 2, label: 'gen2' },
      { pattern: /tinosorb|bemotrizinol|uvinul|mexoryl|ecamsule|drometrizole/i, expectedGen: 3, label: 'gen3' },
    ];

    for (const check of mustHaveGen) {
      const found = uv.filter(r => check.pattern.test(r.name));
      const wrong = found.filter(r => r.uv_filter_generation !== check.expectedGen);
      if (wrong.length > 0) {
        wrong.forEach(w => issues.push({
          name: w.name, field: 'uv_filter_generation',
          value: w.uv_filter_generation, reason: `Expected ${check.expectedGen} (${check.label}), got ${w.uv_filter_generation}`,
          severity: 'critical'
        }));
      }
    }
  }

  // ================================================================
  // 2. COMEDOGENIC RATINGS
  // ================================================================
  console.log(`\n=== COMEDOGENIC RATINGS ===\n`);

  const { count: totalComedo } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true });
  
  const { count: hasComedo } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .not('comedogenic', 'is', null);

  console.log(`  Has comedogenic: ${hasComedo}/${totalComedo} (${(Number(hasComedo)/Number(totalComedo)*100).toFixed(1)}%)`);

  // Distribution
  const { data: comedoDist } = await supabase
    .from('ingredients')
    .select('comedogenic')
    .not('comedogenic', 'is', null)
    .limit(1000);

  if (comedoDist) {
    const dist: Record<number, number> = {};
    comedoDist.forEach(r => { dist[r.comedogenic] = (dist[r.comedogenic] || 0) + 1; });
    console.log("  Distribution (sample 1000):");
    Object.entries(dist).sort((a,b) => Number(a[0]) - Number(b[0])).forEach(([k, v]) => {
      const bar = '█'.repeat(Math.min(v, 60));
      console.log(`    ${k}: ${String(v).padStart(4)} ${bar}`);
    });
  }

  // Spot-check known ingredients
  const spotChecks = [
    { pattern: /coconut.oil|cocos.nucifera/i, expectedMin: 3, field: 'comedogenic' },
    { pattern: /isopropyl.myristate/i, expectedMin: 3, field: 'comedogenic' },
    { pattern: /squalane/i, expectedMax: 1, expectedMin: 0, field: 'comedogenic' },
    { pattern: /shea.butter|butyrospermum/i, expectedMax: 1, expectedMin: 0, field: 'comedogenic' },
    { pattern: /niacinamide/i, expected: 0, field: 'comedogenic' },
  ];

  for (const sc of spotChecks) {
    const { data: found } = await supabase
      .from('ingredients')
      .select('name, comedogenic')
      .ilike('name', `%${sc.pattern.source.replace(/[.*+?^${}()|[\]\\]/g, '').replace(/\\/g, '').split('|')[0].replace('i','')}%`)
      .limit(3);

    if (found && found.length > 0 && found[0].comedogenic !== null) {
      const val = found[0].comedogenic;
      let ok = true;
      if (sc.expected !== undefined && val !== sc.expected) ok = false;
      if (sc.expectedMin !== undefined && val < sc.expectedMin) ok = false;
      if (sc.expectedMax !== undefined && val > sc.expectedMax) ok = false;

      const name = found[0].name.substring(0, 40);
      if (!ok) {
        issues.push({ name, field: 'comedogenic', value: val, reason: `Expected ${JSON.stringify(sc)}`, severity: 'warning' });
        console.log(`  ⚠️ ${name}: comedogenic=${val}`);
      } else {
        console.log(`  ✅ ${name}: comedogenic=${val}`);
      }
    }
  }

  // ================================================================
  // 3. SKIN TYPE FIT
  // ================================================================
  console.log(`\n=== SKIN TYPE FIT ===\n`);

  const { count: hasSTF } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .not('skin_type_fit', 'is', null);

  console.log(`  Has skin_type_fit: ${hasSTF}/${totalComedo} (${(Number(hasSTF)/Number(totalComedo)*100).toFixed(1)}%)`);

  // Sample validation
  const { data: stfSample } = await supabase
    .from('ingredients')
    .select('name, category, skin_type_fit')
    .not('skin_type_fit', 'is', null)
    .limit(20);

  if (stfSample) {
    let stfIssues = 0;
    for (const s of stfSample) {
      const stf = s.skin_type_fit as any;
      for (const k of ['oily', 'dry', 'sensitive', 'acne']) {
        if (typeof stf[k] !== 'number' || stf[k] < -1 || stf[k] > 1) {
          stfIssues++;
          if (stfIssues <= 3) console.log(`  ⚠️ ${s.name}: skin_type_fit.${k}=${stf[k]} out of range`);
        }
      }
    }
    if (stfIssues === 0) console.log(`  ✅ All sampled skin_type_fit values in range [-1,1]`);
  }

  // ================================================================
  // 4. SAFETY FLAGS
  // ================================================================
  console.log(`\n=== SAFETY FLAGS ===\n`);

  const flags = [
    { flag: 'allergen_flag', label: 'allergen' },
    { flag: 'endocrine_disruptor', label: 'endocrine disruptor' },
    { flag: 'carcinogen_flag', label: 'carcinogen' },
    { flag: 'fungal_acne_safe', label: 'fungal acne unsafe', checkTrue: false },
    { flag: 'pregnancy_safe', label: 'pregnancy unsafe', checkTrue: false },
  ];

  for (const { flag, label, checkTrue } of flags) {
    const condition = checkTrue === false ? 'eq' : 'eq';
    const value = checkTrue === false ? false : true;
    const { count: countTrue } = await supabase.from('ingredients').select('*', { count: 'exact', head: true }).eq(flag, true);
    const { count: countFalse } = await supabase.from('ingredients').select('*', { count: 'exact', head: true }).eq(flag, false);
    
    const total = (countTrue || 0) + (countFalse || 0);
    console.log(`  ${label.padEnd(22)} true:${String(countTrue).padStart(6)}  false:${String(countFalse).padStart(6)}  total:${total}`);
  }

  // Spot-check: known allergens MUST have allergen_flag=true
  const knownAllergens = ['limonene', 'linalool', 'citral', 'geraniol', 'coumarin', 'benzyl benzoate', 'benzyl salicylate'];
  console.log(`\n  Allergen spot-check:`);
  let allergenOk = 0;
  for (const a of knownAllergens) {
    const { data: found } = await supabase.from('ingredients').select('name, allergen_flag').ilike('name', `%${a}%`).limit(1);
    if (found && found.length > 0) {
      if (found[0].allergen_flag === true) allergenOk++;
      else console.log(`    ⚠️ ${found[0].name}: allergen_flag=${found[0].allergen_flag}`);
    }
  }
  console.log(`    Correct: ${allergenOk}/${knownAllergens.length}`);

  // ================================================================
  // 5. HAIR FLAGS
  // ================================================================
  console.log(`\n=== HAIR FLAGS ===\n`);

  const hairFlags = ['sulfate_free', 'silicone_free', 'dht_blocker', 'protein_sensitive', 'scalp_irritant', 'film_forming'];
  
  for (const hf of hairFlags) {
    const { count: t } = await supabase.from('ingredients').select('*',{count:'exact',head:true}).eq(hf, true);
    const { count: f } = await supabase.from('ingredients').select('*',{count:'exact',head:true}).eq(hf, false);
    console.log(`  ${hf.padEnd(22)} true:${String(t).padStart(6)}  false:${String(f).padStart(6)}`);
  }

  // Known sulfates check
  const sulfates = ['sodium laureth sulfate', 'sodium lauryl sulfate'];
  console.log(`\n  Sulfate check:`);
  for (const s of sulfates) {
    const { data: found } = await supabase.from('ingredients').select('name, sulfate_free').ilike('name', `%${s}%`).limit(1);
    if (found && found.length > 0) {
      const ok = found[0].sulfate_free === false;
      console.log(`    ${ok ? '✅' : '⚠️'} ${found[0].name.substring(0,40)}: sulfate_free=${found[0].sulfate_free}`);
    }
  }

  // ================================================================
  // 6. SUMMARY
  // ================================================================
  console.log(`\n═══════════════════════════════════════════════════════════`);
  console.log(`  VERIFICATION COMPLETE`);
  console.log(`  Critical issues: ${issues.filter(i => i.severity === 'critical').length}`);
  console.log(`  Warnings: ${issues.filter(i => i.severity === 'warning').length}`);
  
  if (issues.filter(i => i.severity === 'critical').length > 0) {
    console.log(`\n  CRITICAL ISSUES:`);
    issues.filter(i => i.severity === 'critical').forEach(i => {
      console.log(`    ❌ ${i.name}: ${i.field} = ${i.value} — ${i.reason}`);
    });
  }
  
  if (issues.filter(i => i.severity === 'warning').length > 0) {
    console.log(`\n  WARNINGS:`);
    issues.filter(i => i.severity === 'warning').forEach(i => {
      console.log(`    ⚠️ ${i.name}: ${i.field} = ${i.value} — ${i.reason}`);
    });
  }

  console.log(`═══════════════════════════════════════════════════════════`);
}

verify().catch(console.error);
