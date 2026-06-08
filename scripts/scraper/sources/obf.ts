/**
 * Open Beauty Facts scraper.
 * Fetches product pages and extracts unique INCI ingredients.
 */

import { RateLimiter } from '../rate-limiter.js';
import { cleanInciList, normalizeName } from '../normalizer.js';

const OBF_API = 'https://world.openbeautyfacts.org/api/v2/search';

export interface RawIngredient {
  source: string;
  name: string; // normalized key
  displayName: string; // original name from source
  aliases: string[];
  description?: string;
  functions?: string[];
  category?: string;
  rating?: number | null;
  pregnancySafe?: boolean | null;
  comedogenic?: number | null;
  conflicts?: string[];
  synergies?: string[];
  typicalConcentration?: string;
  notes?: string;
  // Advanced metadata (Tier 1 curated)
  skinTypeFit?: { oily: number; dry: number; sensitive: number; acne: number } | null;
  uvFilterGeneration?: number | null;
  minEffectivePct?: number | null;
  maxSafePct?: number | null;
  fungalAcneSafe?: boolean | null;
  endocrineDisruptor?: boolean | null;
  carcinogenFlag?: boolean | null;
  allergenFlag?: boolean | null;
  tier?: number;
  verified?: boolean;
}

export async function scrapeObf(options: {
  maxProducts?: number;
  pageSize?: number;
  country?: string;
} = {}): Promise<RawIngredient[]> {
  const { maxProducts = 50000, pageSize = 100, country = 'world' } = options;
  const limiter = new RateLimiter(200, 300);
  const uniqueNames = new Map<string, RawIngredient>();

  const baseUrl = country === 'world'
    ? OBF_API
    : `https://${country}.openbeautyfacts.org/api/v2/search`;

  let page = 1;
  let fetched = 0;

  while (fetched < maxProducts) {
    const url = `${baseUrl}?fields=product_name,ingredients_text&page_size=${pageSize}&page=${page}&sort_by=popularity_key`;
    console.log(`[OBF-${country}] Fetching page ${page}...`);

    const res = await limiter.fetch(url);
    if (!res.ok) {
      console.error(`[OBF-${country}] HTTP ${res.status} on page ${page}`);
      break;
    }

    const data = await res.json();
    const products = data.products || [];
    if (!products.length) {
      console.log(`[OBF-${country}] No more products.`);
      break;
    }

    for (const product of products) {
      const raw = product.ingredients_text;
      if (!raw) continue;
      const names = cleanInciList(raw);
      for (const name of names) {
        const key = normalizeName(name);
        if (!key) continue;
        if (!uniqueNames.has(key)) {
          uniqueNames.set(key, {
            source: 'obf',
            name: key,
            displayName: name,
            aliases: [],
            description: '',
            functions: [],
            category: 'other',
          });
        }
      }
    }

    fetched += products.length;
    page++;
    console.log(`[OBF-${country}] Total unique so far: ${uniqueNames.size}`);
  }

  console.log(`[OBF-${country}] Done. Unique ingredients: ${uniqueNames.size}`);
  return Array.from(uniqueNames.values());
}
