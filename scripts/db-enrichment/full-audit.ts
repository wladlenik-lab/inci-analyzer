/**
 * full-audit.ts — Comprehensive audit of ALL enriched ingredients (Regex + LLM)
 */
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';
dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY!
);

const VALID_CATS = ['active','emollient','surfactant','uv_filter','antioxidant','soothing','humectant','peptide','botanical','preservative','emulsifier','fragrance','silicone','other'];
const VALID_RATINGS = ['good','warning','bad'];
const VALID_FUNCTIONS = ['hydration','barrier_repair','antioxidant','soothing','brightening','exfoliation','anti_aging','sebum_control','uv_protection','anti_acne','pore_care','anti_inflammatory','cleansing','foaming','emollient','film_forming','occlusive','perfuming','preservative','thickener','ph_adjuster','chelating','solvent','emulsifying','penetration_enhancer','astringent','cell_renewal','collagen_boost','absorbent','colorant'];

async function auditSource(sourceName: string, description: string) {
  console.log(`\n${'='.repeat(70)}`);
  console.log(`  AUDIT: ${description}`);
  console.log(`${'='.repeat(70)}`);

  // Count
  const { count } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .eq('source', sourceName);
  
  console.log(`\n  Total count: ${count || 0}`);

  if (!count || count === 0) {
    console.log("  No data found.");
    return { count: 0, stats: {} };
  }

  // Get sample for quality check
  const { data: sample } = await supabase
    .from('ingredients')
    .select('*')
    .eq('source', sourceName)
    .limit(200);

  if (!sample) return { count: count || 0, stats: {} };

  // Analyze
  let issues = 0;
  const problems: string[] = [];
  const categoryDist: Record<string, number> = {};
  const ratingDist: Record<string, number> = {};
  let emptyDesc = 0;
  let emptyFuncs = 0;
  let emptyHairFuncs = 0;
  let noConflicts = 0;
  let noSynergies = 0;
  let noConcentration = 0;
  let noAliases = 0;
  let invalidCat = 0;
  let invalidRating = 0;
  let invalidFuncs = 0;
  let comedogenicRangeIssue = 0;
  let stfIssues = 0;

  for (const item of sample) {
    // Category distribution
    categoryDist[item.category] = (categoryDist[item.category] || 0) + 1;
    ratingDist[item.rating] = (ratingDist[item.rating] || 0) + 1;

    // Validation
    if (!VALID_CATS.includes(item.category)) invalidCat++;
    if (!VALID_RATINGS.includes(item.rating)) invalidRating++;
    if (!item.description || item.description.trim() === '') emptyDesc++;
    if (!item.functions || item.functions.length === 0) emptyFuncs++;
    if (!item.hair_functions || item.hair_functions.length === 0) emptyHairFuncs++;
    if (!item.conflicts || item.conflicts.length === 0) noConflicts++;
    if (!item.synergies || item.synergies.length === 0) noSynergies++;
    if (!item.typical_concentration || item.typical_concentration.trim() === '') noConcentration++;
    if (!item.aliases || item.aliases.length === 0) noAliases++;
    
    // Check comedogenic range
    if (item.comedogenic !== null && (item.comedogenic < 0 || item.comedogenic > 5)) comedogenicRangeIssue++;
    
    // Check skin_type_fit
    if (item.skin_type_fit) {
      const stf = item.skin_type_fit;
      for (const k of ['oily','dry','sensitive','acne']) {
        if (typeof stf[k] !== 'number' || stf[k] < -1 || stf[k] > 1) {
          stfIssues++;
          break;
        }
      }
    }

    // Invalid functions
    if (item.functions) {
      for (const f of item.functions) {
        if (!VALID_FUNCTIONS.includes(f)) {
          invalidFuncs++;
          break;
        }
      }
    }
  }

  const total = sample.length;
  const ok = total - issues;
  
  console.log(`\n  ┌─────────────────────────────────────────────────────────┐`);
  console.log(`  │ Sample size: ${total}        Issues found: ${total - ok}        OK: ${ok} (${Math.round(ok/total*100)}%) │`);
  console.log(`  ├─────────────────────────────────────────────────────────┤`);
  console.log(`  │ Empty description:       ${String(emptyDesc).padStart(4)} (${Math.round(emptyDesc/total*100)}%)                            │`);
  console.log(`  │ Empty face functions:    ${String(emptyFuncs).padStart(4)} (${Math.round(emptyFuncs/total*100)}%)                            │`);
  console.log(`  │ Empty hair functions:    ${String(emptyHairFuncs).padStart(4)} (${Math.round(emptyHairFuncs/total*100)}%)                            │`);
  console.log(`  │ Missing conflicts:       ${String(noConflicts).padStart(4)} (${Math.round(noConflicts/total*100)}%)                            │`);
  console.log(`  │ Missing synergies:       ${String(noSynergies).padStart(4)} (${Math.round(noSynergies/total*100)}%)                            │`);
  console.log(`  │ Missing concentration:   ${String(noConcentration).padStart(4)} (${Math.round(noConcentration/total*100)}%)                            │`);
  console.log(`  │ Missing aliases:         ${String(noAliases).padStart(4)} (${Math.round(noAliases/total*100)}%)                            │`);
  console.log(`  │ Invalid category:        ${String(invalidCat).padStart(4)}                                      │`);
  console.log(`  │ Invalid rating:          ${String(invalidRating).padStart(4)}                                      │`);
  console.log(`  │ Invalid functions:       ${String(invalidFuncs).padStart(4)}                                      │`);
  console.log(`  │ Comedogenic out of range:${String(comedogenicRangeIssue).padStart(4)}                                      │`);
  console.log(`  │ Skin type fit issues:    ${String(stfIssues).padStart(4)}                                      │`);
  console.log(`  └─────────────────────────────────────────────────────────┘`);

  // Category distribution
  console.log(`\n  CATEGORY DISTRIBUTION:`);
  const sortedCats = Object.entries(categoryDist).sort((a,b) => b[1] - a[1]);
  sortedCats.forEach(([cat, n]) => {
    const bar = '█'.repeat(Math.round(n / total * 40));
    console.log(`    ${cat.padEnd(18)} ${String(n).padStart(4)} ${bar}`);
  });

  // Rating distribution
  console.log(`\n  RATING DISTRIBUTION:`);
  Object.entries(ratingDist).sort((a,b) => b[1] - a[1]).forEach(([r,n]) => {
    console.log(`    ${r.padEnd(10)} ${n} (${Math.round(n/total*100)}%)`);
  });

  // Show a few examples
  console.log(`\n  SAMPLE ENTRIES:`);
  sample.slice(0, 8).forEach((item, i) => {
    const desc = (item.description || '').substring(0, 50);
    console.log(`    ${i+1}. ${(item.name||'').substring(0,45).padEnd(47)} ${item.category}/${item.rating} | f:${(item.functions||[]).length} hf:${(item.hair_functions||[]).length} | ${desc}`);
  });

  return {
    count: count || 0,
    stats: { total, ok, issues: total - ok, categoryDist, ratingDist, emptyDesc, emptyFuncs, emptyHairFuncs }
  };
}

async function main() {
  console.log("═══════════════════════════════════════════════════════════════");
  console.log("  INCI Analyzer — FULL DATABASE AUDIT");
  console.log("═══════════════════════════════════════════════════════════════");

  // Overall count by source
  const { data: allSources } = await supabase
    .from('ingredients')
    .select('source')
    .not('source', 'is', null);

  const sourceDist: Record<string, number> = {};
  if (allSources) {
    allSources.forEach((r: any) => {
      sourceDist[r.source] = (sourceDist[r.source] || 0) + 1;
    });
  }

  // Also get total without source
  const { count: totalCount } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true });

  const { count: noDesc } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .or('description.is.null,description.eq.""');

  const { count: tier1Count } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .eq('tier', 1);

  console.log("\n═══════════ OVERALL STATS ═══════════");
  console.log(`  Total ingredients:     ${totalCount}`);
  console.log(`  Tier 1 (Golden):       ${tier1Count}`);
  console.log(`  Without description:   ${noDesc}`);
  console.log(`\n  SOURCE DISTRIBUTION:`);
  Object.entries(sourceDist).sort((a,b) => b[1] - a[1]).forEach(([src, n]) => {
    console.log(`    ${src.padEnd(40)} ${n}`);
  });

  // Audit each source
  const sourcesToAudit = [
    { src: 'regex_classifier', desc: 'Regex Classifier' },
    { src: 'ollama_professional_enrichment', desc: 'LLM Professional Enrichment' },
    { src: 'json_import', desc: 'JSON Import (Unenriched)' },
  ];

  for (const s of sourcesToAudit) {
    await auditSource(s.src, s.desc);
  }

  // Special: check OCR garbage remaining in json_import
  console.log(`\n${'='.repeat(70)}`);
  console.log(`  OCR GARBAGE CHECK (json_import)`);
  console.log(`${'='.repeat(70)}`);

  const { data: garbage } = await supabase
    .from('ingredients')
    .select('name')
    .eq('source', 'json_import')
    .limit(500);

  if (garbage) {
    const garbageItems = garbage.filter(g => {
      const cleaned = (g.name||'').replace(/[^a-zA-Zа-яА-Я0-9\s]/g, '').trim();
      return cleaned.length < 3;
    });
    const partialGarbage = garbage.filter(g => {
      const cleaned = (g.name||'').replace(/[^a-zA-Zа-яА-Я]/g, '').trim();
      const alphaRatio = cleaned.length / Math.max((g.name||'').replace(/[\s]/g, '').length, 1);
      return alphaRatio < 0.3 && cleaned.length < 5;
    });

    console.log(`  In first 500 json_import:`);
    console.log(`    Pure garbage (<3 chars):  ${garbageItems.length}  (${(garbageItems.length/500*100).toFixed(1)}%)`);
    console.log(`    Mostly symbols:           ${partialGarbage.length}  (${(partialGarbage.length/500*100).toFixed(1)}%)`);
    
    if (garbageItems.length > 0) {
      console.log(`  Examples: ${garbageItems.slice(0,5).map(g => `"${g.name}"`).join(', ')}`);
    }
  }

  console.log(`\n═══════════════════════════════════════════════════════════════`);
  console.log(`  AUDIT COMPLETE`);
  console.log(`═══════════════════════════════════════════════════════════════`);
}

main().catch(console.error);
