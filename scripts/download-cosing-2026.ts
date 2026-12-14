// Download all ingredients from COSING Search API (2026 version)
// API has 10,000 result limit, so we search by letter groups

const API_URL = 'https://api.tech.ec.europa.eu/search-api/prod/rest/search';
const API_KEY = '285a77fd-1257-4271-8507-f0c6b2961203';
const PAGE_SIZE = 200;
const OUTPUT_FILE = 'c:/projects/inci-analyzer/data/cosing-2026-full.json';

import fs from 'fs';

interface CosingIngredient {
  inciName: string;
  casNumber: string;
  ecNumber: string;
  chemicalName: string;
  chemicalDescription: string;
  functions: string[];
  restriction: string;
  annexNo: string;
  maxConcentration: string;
  productTypes: string[];
  classificationInfo: string;
  itemType: string;
  substanceId: string;
}

function parseResult(result: any): CosingIngredient {
  const meta = result.metadata || {};
  const first = (arr: any[]) => arr?.[0] || '';
  
  return {
    inciName: first(meta.inciName) || first(meta.nameOfCommonIngredientsGlossary) || '',
    casNumber: first(meta.casNo) || '',
    ecNumber: first(meta.ecNo) || '',
    chemicalName: first(meta.chemicalName) || '',
    chemicalDescription: first(meta.chemicalDescription) || '',
    functions: meta.functionName || [],
    restriction: first(meta.otherRestrictions) || first(meta.cosmeticRestriction) || '',
    annexNo: first(meta.annexNo) || '',
    maxConcentration: first(meta.maximumConcentration) || '',
    productTypes: meta.productTypeBodyParts || [],
    classificationInfo: first(meta.classificationInformation) || '',
    itemType: first(meta.itemType) || '',
    substanceId: first(meta.substanceId) || '',
  };
}

async function fetchPage(searchText: string, pageNum: number): Promise<{ results: any[]; totalResults: number }> {
  const url = `${API_URL}?apiKey=${API_KEY}&text=${encodeURIComponent(searchText)}&pageSize=${PAGE_SIZE}&pageNumber=${pageNum}`;
  
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}: ${await resp.text()}`);
  }
  
  const data = await resp.json();
  return {
    results: data.results || [],
    totalResults: data.totalResults || 0,
  };
}

async function fetchAllForQuery(searchText: string): Promise<CosingIngredient[]> {
  const items: CosingIngredient[] = [];
  
  // Get first page
  const first = await fetchPage(searchText, 1);
  const totalResults = first.totalResults;
  const totalPages = Math.min(Math.ceil(totalResults / PAGE_SIZE), 50); // API limits to 10,000
  
  items.push(...first.results.map(parseResult));
  
  // Get remaining pages
  for (let page = 2; page <= totalPages; page++) {
    try {
      const data = await fetchPage(searchText, page);
      items.push(...data.results.map(parseResult));
      await new Promise(r => setTimeout(r, 50));
    } catch (err) {
      console.error(`  Error on page ${page}: ${err}`);
      break;
    }
  }
  
  return items;
}

async function main() {
  console.log('Downloading COSING 2026 database...');
  console.log('Strategy: search by letter groups to bypass 10k limit\n');
  
  // Search by first letter to distribute results under 10k limit
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('');
  const allIngredients: CosingIngredient[] = [];
  const seenNames = new Set<string>();
  
  for (const letter of letters) {
    const query = `${letter}*`;
    const first = await fetchPage(query, 1);
    const total = first.totalResults;
    
    if (total === 0) continue;
    
    console.log(`  Letter ${letter}: ${total} results`);
    
    // If under 10k, fetch all
    if (total <= 10000) {
      const items = await fetchAllForQuery(query);
      for (const item of items) {
        if (item.inciName && !seenNames.has(item.inciName)) {
          seenNames.add(item.inciName);
          allIngredients.push(item);
        }
      }
    } else {
      // Need to split further - by 2-letter prefix
      for (const letter2 of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')) {
        const query2 = `${letter}${letter2}*`;
        const first2 = await fetchPage(query2, 1);
        if (first2.totalResults === 0) continue;
        
        const items = await fetchAllForQuery(query2);
        for (const item of items) {
          if (item.inciName && !seenNames.has(item.inciName)) {
            seenNames.add(item.inciName);
            allIngredients.push(item);
          }
        }
        
        if (first2.totalResults > 10000) {
          console.log(`    WARNING: ${query2} still has ${first2.totalResults} results`);
        }
      }
    }
    
    console.log(`  Progress: ${allIngredients.length} unique ingredients so far`);
  }
  
  // Save to file
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(allIngredients, null, 2));
  console.log(`\nDone! Saved ${allIngredients.length} ingredients to ${OUTPUT_FILE}`);
  
  // Stats
  const withCAS = allIngredients.filter(i => i.casNumber && i.casNumber !== '-').length;
  const withFunction = allIngredients.filter(i => i.functions.length > 0).length;
  const withRestriction = allIngredients.filter(i => i.restriction).length;
  const withAnnex = allIngredients.filter(i => i.annexNo).length;
  const substances = allIngredients.filter(i => i.itemType === 'substance').length;
  const ingredients = allIngredients.filter(i => i.itemType === 'ingredient').length;
  
  // Function distribution
  const funcCounts: Record<string, number> = {};
  for (const item of allIngredients) {
    for (const f of item.functions) {
      funcCounts[f] = (funcCounts[f] || 0) + 1;
    }
  }
  const topFuncs = Object.entries(funcCounts).sort((a, b) => b[1] - a[1]).slice(0, 15);
  
  console.log(`\n=== STATS ===`);
  console.log(`Total: ${allIngredients.length}`);
  console.log(`With CAS: ${withCAS} (${Math.round(withCAS/allIngredients.length*100)}%)`);
  console.log(`With functions: ${withFunction} (${Math.round(withFunction/allIngredients.length*100)}%)`);
  console.log(`With restriction: ${withRestriction}`);
  console.log(`With annex: ${withAnnex}`);
  console.log(`Substances: ${substances}`);
  console.log(`Ingredients: ${ingredients}`);
  
  console.log(`\n=== TOP FUNCTIONS ===`);
  for (const [fn, cnt] of topFuncs) {
    console.log(`  ${cnt.toString().padStart(6)}  ${fn}`);
  }
  
  // Check trendy ingredients
  const trendy = ['retinol', 'niacinamide', 'pdrn', 'spicule', 'peptide', 'ceramide', 'hyaluronic'];
  console.log(`\n=== TRENDY CHECK ===`);
  for (const t of trendy) {
    const found = allIngredients.filter(i => i.inciName.toLowerCase().includes(t));
    console.log(`  ${t}: ${found.length} found`);
  }
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
