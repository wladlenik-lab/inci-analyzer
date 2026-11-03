/**
 * coverage-audit.ts — Category and hair coverage analysis
 */
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';
dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY!
);

async function main() {
  console.log("═══════════════════════════════════════════════════════");
  console.log("  CATEGORY & HAIR COVERAGE AUDIT");
  console.log("═══════════════════════════════════════════════════════\n");

  // ========================================
  // 1. HAIR: Check hair_functions coverage
  // ========================================
  console.log("=== 1. HAIR FUNCTIONS COVERAGE ===\n");

  // Count ingredients with hair_functions across ALL sources
  const { count: totalWithHair } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .not('hair_functions', 'eq', '{}');

  const { count: total } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true });

  console.log(`  Total ingredients: ${total}`);
  console.log(`  With hair_functions: ${totalWithHair} (${(Number(totalWithHair)/Number(total)*100).toFixed(1)}%)`);
  console.log(`  Without hair_functions: ${Number(total) - Number(totalWithHair)}`);

  // By source
  for (const src of ['regex_classifier', 'ollama_professional_enrichment', 'json_import', 'enriched', 'curated_hair']) {
    const { count: withHair } = await supabase
      .from('ingredients')
      .select('*', { count: 'exact', head: true })
      .eq('source', src)
      .not('hair_functions', 'eq', '{}');
    
    const { count: srcTotal } = await supabase
      .from('ingredients')
      .select('*', { count: 'exact', head: true })
      .eq('source', src);
    
    if (srcTotal) {
      console.log(`    ${src}: ${withHair || 0}/${srcTotal} have hair_functions (${((withHair||0)/srcTotal*100).toFixed(1)}%)`);
    }
  }

  // ========================================
  // 2. HAIR-SPECIFIC SAFETY FLAGS
  // ========================================
  console.log(`\n=== 2. HAIR SAFETY FLAGS COVERAGE ===\n`);

  for (const flag of ['sulfate_free', 'water_soluble', 'silicone_free', 'film_forming', 'dht_blocker', 'protein_sensitive', 'scalp_irritant']) {
    // Count where flag is explicitly set (not default)
    const { count: flagSet } = await supabase
      .from('ingredients')
      .select('*', { count: 'exact', head: true })
      .eq(flag, true);
    
    console.log(`  ${flag}=true: ${flagSet || 0} ingredients`);
  }

  // Hair porosity fit
  const { count: hasPorosityFit } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .not('hair_porosity_fit', 'is', null);
  
  const { count: hasHairTypeFit } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .not('hair_type_fit', 'is', null);

  console.log(`  hair_porosity_fit set: ${hasPorosityFit || 0}`);
  console.log(`  hair_type_fit set: ${hasHairTypeFit || 0}`);

  // ========================================
  // 3. KEY SKINCARE CATEGORIES COVERAGE
  // ========================================
  console.log(`\n=== 3. KEY ACTIVE INGREDIENTS BY CATEGORY ===\n`);

  // UV Filters (physical + chemical)
  const uvFilters = [
    // Physical (mineral)
    'zinc oxide', 'titanium dioxide',
    // Chemical
    'avobenzone', 'octinoxate', 'octisalate', 'homosalate', 'octocrylene',
    'oxybenzone', 'ecamsule', 'bemotrizinol', 'tinosorb s', 'tinosorb m',
    'mexoryl sx', 'mexoryl xl', 'uvinul a plus', 'uvinul t150',
    'diethylamino hydroxybenzoyl hexyl benzoate', 'ethylhexyl triazone',
    'bis-ethylhexyloxyphenol methoxyphenyl triazine',
    'methylene bis-benzotriazolyl tetramethylbutylphenol',
    'disodium phenyl dibenzimidazole tetrasulfonate',
    'drometrizole trisiloxane', 'polysilicone-15'
  ];

  console.log("  UV FILTERS:");
  for (const uv of uvFilters) {
    const { data } = await supabase
      .from('ingredients')
      .select('name, rating, category, uv_filter_generation')
      .ilike('name', `%${uv}%`)
      .limit(1);
    
    const found = data && data.length > 0 ? data[0] : null;
    const gen = found?.uv_filter_generation ? ` gen=${found.uv_filter_generation}` : '';
    const status = found ? `✅ ${found.rating}/${found.category}${gen}` : '❌ NOT FOUND';
    console.log(`    ${uv.padEnd(50)} ${status}`);
  }

  // AHA/BHA/PHA acids
  console.log("\n  EXFOLIANTS (AHA/BHA/PHA):");
  const exfoliants = [
    'glycolic acid', 'lactic acid', 'mandelic acid', 'citric acid',
    'salicylic acid', 'betaine salicylate',
    'gluconolactone', 'lactobionic acid',
    'malic acid', 'tartaric acid', 'azelaic acid',
    'polyhydroxy acid', 'lipohydroxy acid'
  ];
  for (const ex of exfoliants) {
    const { data } = await supabase
      .from('ingredients')
      .select('name, rating, category, description')
      .ilike('name', `%${ex}%`)
      .limit(1);
    const found = data && data.length > 0 ? data[0] : null;
    const desc = found?.description ? ` | ${found.description.substring(0, 40)}` : '';
    const status = found ? `✅ ${found.rating}/${found.category}${desc}` : '❌ NOT FOUND';
    console.log(`    ${ex.padEnd(30)} ${status}`);
  }

  // Anti-aging actives
  console.log("\n  ANTI-AGING / ACTIVES:");
  const antiAging = [
    'retinol', 'retinal', 'retinyl palmitate', 'tretinoin',
    'bakuchiol', 'peptide', 'copper peptide', 'matrixyl',
    'niacinamide', 'vitamin c', 'ascorbic acid', 'ascorbyl glucoside',
    'ethyl ascorbic acid', 'tetrahexyldecyl ascorbate',
    'adenosine', 'caffeine', 'resveratrol',
    'ceramide', 'squalane', 'hyaluronic acid', 'sodium hyaluronate',
    'panthenol', 'allantoin', 'centella asiatica', 'madecassoside',
    'ferulic acid', 'alpha arbutin', 'tranexamic acid',
    'kojic acid', 'licorice root', 'n-acetyl glucosamine'
  ];
  for (const aa of antiAging) {
    const { data } = await supabase
      .from('ingredients')
      .select('name, rating, category')
      .ilike('name', `%${aa}%`)
      .limit(1);
    const found = data && data.length > 0 ? data[0] : null;
    const status = found ? `✅ ${found.rating}/${found.category}` : '❌ NOT IN DB';
    console.log(`    ${aa.padEnd(35)} ${status}`);
  }

  // Moisturizers / Emollients
  console.log("\n  MOISTURIZERS / EMOLLIENTS:");
  const moisturizers = [
    'glycerin', 'butylene glycol', 'propylene glycol', 'pentylene glycol',
    'propanediol', 'urea', 'sodium pca', 'amino acids',
    'shea butter', 'cocoa butter', 'mango butter',
    'jojoba oil', 'argan oil', 'rosehip oil', 'marula oil',
    'squalane', 'dimethicone', 'cyclomethicone',
    'caprylic/capric triglyceride', 'cetearyl alcohol'
  ];
  let moistFound = 0;
  for (const m of moisturizers) {
    const { data } = await supabase
      .from('ingredients')
      .select('name, rating, category')
      .ilike('name', `%${m}%`)
      .limit(1);
    if (data && data.length > 0) moistFound++;
  }
  console.log(`    Found: ${moistFound}/${moisturizers.length} (${(moistFound/moisturizers.length*100).toFixed(0)}%)`);

  // Preservatives
  console.log("\n  PRESERVATIVES:");
  const preservatives = [
    'phenoxyethanol', 'ethylhexylglycerin', 'potassium sorbate',
    'sodium benzoate', 'benzyl alcohol', 'dehydroacetic acid',
    'benzoic acid', 'sorbic acid', 'chlorphenesin',
    'methylparaben', 'propylparaben', 'ethylparaben', 'butylparaben',
    'diazolidinyl urea', 'imidazolidinyl urea',
    'methylisothiazolinone', 'methylchloroisothiazolinone'
  ];
  let presFound = 0;
  for (const p of preservatives) {
    const { data } = await supabase
      .from('ingredients')
      .select('name')
      .ilike('name', `%${p}%`)
      .limit(1);
    if (data && data.length > 0) presFound++;
  }
  console.log(`    Found: ${presFound}/${preservatives.length} (${(presFound/preservatives.length*100).toFixed(0)}%)`);

  // ========================================
  // 4. SKIN_TYPE_FIT COVERAGE
  // ========================================
  console.log(`\n=== 4. SKIN_TYPE_FIT COVERAGE ===`);

  const { count: hasSkinTypeFit } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .not('skin_type_fit', 'is', null);

  console.log(`  Has skin_type_fit: ${hasSkinTypeFit || 0}/${total}`);

  // ========================================
  // 5. COMEDOGENIC COVERAGE
  // ========================================
  console.log(`\n=== 5. COMEDOGENIC COVERAGE ===`);

  const { count: hasComedo } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .not('comedogenic', 'is', null);

  console.log(`  Has comedogenic rating: ${hasComedo || 0}/${total}`);

  // ========================================
  // 6. CONCENTRATION DATA
  // ========================================
  console.log(`\n=== 6. CONCENTRATION DATA ===`);

  const { count: hasConc } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .not('typical_concentration', 'eq', '');

  const { count: hasMinMax } = await supabase
    .from('ingredients')
    .select('*', { count: 'exact', head: true })
    .not('min_effective_pct', 'is', null);

  console.log(`  Has typical_concentration: ${hasConc || 0}`);
  console.log(`  Has min_effective_pct: ${hasMinMax || 0}`);

  // ========================================
  // 7. SAFETY FLAGS SUMMARY
  // ========================================
  console.log(`\n=== 7. SAFETY FLAGS COVERAGE ===`);

  for (const flag of ['pregnancy_safe', 'fungal_acne_safe', 'endocrine_disruptor', 'carcinogen_flag', 'allergen_flag']) {
    const { count: flagTrue } = await supabase
      .from('ingredients')
      .select('*', { count: 'exact', head: true })
      .eq(flag, true);

    const { count: flagFalse } = await supabase
      .from('ingredients')
      .select('*', { count: 'exact', head: true })
      .eq(flag, false);

    console.log(`  ${flag}: true=${flagTrue || 0}, false=${flagFalse || 0} (explicitly set)`);
  }

  console.log(`\n═══════════════════════════════════════════════════════`);
  console.log(`  COVERAGE AUDIT COMPLETE`);
  console.log(`═══════════════════════════════════════════════════════`);
}

main().catch(console.error);
