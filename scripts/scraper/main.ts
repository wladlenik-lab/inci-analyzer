/**
 * Ingredient scraper orchestrator.
 *
 * Usage:
 *   npx tsx scripts/scraper/main.ts [--enrich]
 *
 * Prerequisites:
 *   - Download CosIng Excel to data/cosing-database.xlsx (optional)
 *   - Node.js with fetch support
 */

import fs from 'fs';
import { scrapeObf } from './sources/obf.js';
import { downloadAndParseCosing } from './sources/cosing-download.js';
import { scrapeWikidata } from './sources/wikidata.js';
import { scrapePubchemBulk } from './sources/pubchem-bulk.js';
import { scrapeWikipediaCosmetic } from './sources/wikipedia-cosmetic.js';
import { generateInciFamilies } from './sources/inci-generator.js';
import { deduplicate } from './dedup.js';
import { writeJson } from './output.js';
import { enrichIngredients } from './enricher.js';
import type { RawIngredient } from './sources/obf.js';

const OUTPUT_PATH = 'data/ingredients-scraped.json';
const ENRICHED_PATH = 'data/ingredients-enriched.json';

function cachePath(step: string) { return `data/.cache-${step}.json`; }
function loadCache(step: string): RawIngredient[] | null {
  const p = cachePath(step);
  if (fs.existsSync(p)) {
    try { return JSON.parse(fs.readFileSync(p, 'utf-8')); } catch { return null; }
  }
  return null;
}
function saveCache(step: string, data: RawIngredient[]) {
  fs.writeFileSync(cachePath(step), JSON.stringify(data), 'utf-8');
}

const OBF_COUNTRIES = ['world', 'fr', 'de', 'es', 'it', 'uk', 'us', 'jp', 'kr', 'br', 'ru', 'pl', 'nl', 'ca', 'au', 'mx', 'tr', 'se', 'dk', 'fi', 'no', 'be', 'at', 'ch', 'ie', 'pt', 'gr', 'cz', 'hu', 'ro', 'bg', 'hr', 'si', 'sk', 'lt', 'lv', 'ee', 'ua', 'vn', 'th', 'id', 'my', 'ph', 'sg', 'tw', 'hk', 'cn', 'in', 'ae', 'sa', 'qa', 'kw', 'om', 'eg', 'tn', 'dz', 'ma', 'ng', 'cm', 'ke', 'tz', 'za', 'gh', 'ci'];

async function main() {
  const shouldEnrich = true;

  console.log('=== INCI Ingredient Scraper (Target: 100K+) ===\n');

  // 1. Scrape Open Beauty Facts from multiple countries
  const allObf: RawIngredient[] = [];
  for (const country of OBF_COUNTRIES) {
    const cacheKey = `obf-${country}`;
    let ingredients = loadCache(cacheKey);
    if (!ingredients) {
      const maxProducts = country === 'world' ? 150000 : ['fr', 'de', 'es', 'it', 'uk', 'us', 'jp', 'kr', 'br'].includes(country) ? 80000 : 30000;
      console.log(`Step 1/${OBF_COUNTRIES.length}: Scraping OBF ${country} (max ${maxProducts})...`);
      ingredients = await scrapeObf({ maxProducts, pageSize: 100, country });
      saveCache(cacheKey, ingredients);
    } else {
      console.log(`Step 1/${OBF_COUNTRIES.length}: Using cached OBF-${country} (${ingredients.length})`);
    }
    allObf.push(...ingredients);
  }
  console.log(`  -> ${allObf.length} total from OBF multi-country\n`);

  // 2. Scrape Wikidata
  let wikidataIngredients = loadCache('wikidata');
  if (!wikidataIngredients) {
    console.log('Step 2: Scraping Wikidata...');
    wikidataIngredients = await scrapeWikidata();
    saveCache('wikidata', wikidataIngredients);
  }
  console.log(`  -> ${wikidataIngredients.length} from Wikidata\n`);

  // 3. Bulk-fetch PubChem
  let pubchemBulkIngredients = loadCache('pubchem-bulk');
  if (!pubchemBulkIngredients) {
    console.log('Step 3: Fetching PubChem bulk...');
    pubchemBulkIngredients = await scrapePubchemBulk(50000);
    saveCache('pubchem-bulk', pubchemBulkIngredients);
  }
  console.log(`  -> ${pubchemBulkIngredients.length} from PubChem bulk\n`);

  // 4. CosIng (if available)
  let cosingIngredients = loadCache('cosing');
  if (!cosingIngredients) {
    console.log('Step 4: Downloading CosIng...');
    cosingIngredients = await downloadAndParseCosing();
    saveCache('cosing', cosingIngredients);
  }
  console.log(`  -> ${cosingIngredients.length} from CosIng\n`);

  // 5. Wikipedia
  let wikiIngredients = loadCache('wikipedia');
  if (!wikiIngredients) {
    console.log('Step 5: Scraping Wikipedia...');
    wikiIngredients = await scrapeWikipediaCosmetic();
    saveCache('wikipedia', wikiIngredients);
  }
  console.log(`  -> ${wikiIngredients.length} from Wikipedia\n`);

  // 6. Generate INCI families
  console.log('Step 6: Generating INCI families...');
  const generatedIngredients = generateInciFamilies();
  console.log(`  -> ${generatedIngredients.length} generated\n`);

  // 7. Combine and deduplicate
  console.log('Step 7: Deduplicating all sources...');
  const combined = deduplicate([...allObf, ...wikidataIngredients, ...pubchemBulkIngredients, ...cosingIngredients, ...wikiIngredients, ...generatedIngredients]);
  console.log(`  -> ${combined.length} unique after dedup\n`);

  // 7. Write raw output
  writeJson(combined, OUTPUT_PATH);

  // 8. Automatic enrichment (fast, local rules)
  if (shouldEnrich) {
    console.log('Step 8: Running automatic enrichment...');
    const fullyEnriched = await enrichIngredients(combined);
    writeJson(fullyEnriched, ENRICHED_PATH);
    console.log(`\nWritten ${fullyEnriched.length} enriched ingredients to ${ENRICHED_PATH}`);
  }

  console.log('\n=== Done ===');
  console.log(`Final unique ingredients: ${combined.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
