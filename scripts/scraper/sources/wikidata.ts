/**
 * Wikidata SPARQL scraper for cosmetic / skincare chemicals.
 * Uses paginated simple queries to avoid timeouts.
 */

import { RateLimiter } from '../rate-limiter.js';
import { normalizeName } from '../normalizer.js';
import type { RawIngredient } from './obf.js';

const WIKIDATA_API = 'https://query.wikidata.org/sparql';
const PAGE_SIZE = 5000;
const MAX_PAGES = 10; // ~50K total

function buildQuery(offset: number, limit: number): string {
  return `SELECT ?item ?itemLabel WHERE {
    ?item wdt:P31 wd:Q11173 .
    ?item rdfs:label ?itemLabel .
    FILTER(LANG(?itemLabel) = "en")
  }
  ORDER BY ?item
  LIMIT ${limit} OFFSET ${offset}`;
}

export async function scrapeWikidata(): Promise<RawIngredient[]> {
  const limiter = new RateLimiter(300, 800);
  const seen = new Set<string>();
  const ingredients: RawIngredient[] = [];

  for (let page = 0; page < MAX_PAGES; page++) {
    const offset = page * PAGE_SIZE;
    const query = buildQuery(offset, PAGE_SIZE);
    const url = `${WIKIDATA_API}?query=${encodeURIComponent(query)}&format=json`;

    console.log(`[Wikidata] Page ${page + 1}/${MAX_PAGES} (offset ${offset})...`);

    try {
      const res = await limiter.fetch(url, {
        headers: {
          'User-Agent': 'inci-analyzer-scraper/1.0 (contact@example.com)',
          'Accept': 'application/sparql-results+json',
        },
      });
      if (!res.ok) {
        console.warn(`[Wikidata] HTTP ${res.status} on page ${page + 1}`);
        if (res.status === 429 || res.status === 503) {
          console.log('[Wikidata] Rate limited, waiting 5s...');
          await new Promise(r => setTimeout(r, 5000));
        }
        continue;
      }

      const data = await res.json();
      const bindings = data.results?.bindings || [];
      console.log(`[Wikidata] Page ${page + 1}: ${bindings.length} rows`);

      if (!bindings.length) {
        console.log('[Wikidata] No more results.');
        break;
      }

      for (const row of bindings) {
        const label = row.itemLabel?.value || '';
        if (!label || label.startsWith('Q') || label.length > 200) continue;
        const key = normalizeName(label);
        if (!key || seen.has(key)) continue;
        seen.add(key);

        const aliases: string[] = [];
        if (row.cas?.value) aliases.push(row.cas.value);
        if (row.pubchem?.value) aliases.push(`CID:${row.pubchem.value}`);
        if (row.inchikey?.value) aliases.push(row.inchikey.value);

        ingredients.push({
          source: 'wikidata',
          name: key,
          displayName: label,
          aliases: aliases.slice(0, 10),
          description: '',
          functions: [],
          category: 'other',
          pregnancySafe: null,
          comedogenic: null,
          conflicts: [],
          synergies: [],
        });
      }
    } catch (err) {
      console.warn(`[Wikidata] Error on page ${page + 1}:`, (err as Error).message);
    }
  }

  console.log(`[Wikidata] Total unique: ${ingredients.length}`);
  return ingredients;
}
