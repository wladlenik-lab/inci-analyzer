/**
 * PubChem bulk ingredient source.
 * Downloads large lists of cosmetic-relevant CIDs and converts to ingredient records.
 */

import { RateLimiter } from '../rate-limiter.js';
import { normalizeName } from '../normalizer.js';
import type { RawIngredient } from './obf.js';

const PUBCHEM_REST = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
const CID_BATCH_SIZE = 1000;

// PubChem classifications for cosmetics/skincare-related compounds
const COSMETIC_MESH_TERMS = [
  'skin care', 'sunscreen', 'moisturizer', 'surfactant', 'emollient',
  'preservative', 'antioxidant', 'fragrance', 'hair conditioner', 'cleanser',
  'cosmetic', 'topical', 'dermatologic', 'toiletries', 'soap', 'shampoo',
];

interface PubChemName {
  cid: number;
  name: string;
  synonyms: string[];
}

export async function scrapePubchemBulk(maxCids = 30000): Promise<RawIngredient[]> {
  const limiter = new RateLimiter(300, 400);
  const seen = new Set<string>();
  const ingredients: RawIngredient[] = [];

  // Step 1: Search for cosmetic-related compounds via MESH terms
  console.log('[PubChem-Bulk] Searching cosmetic compounds...');
  let allCids: number[] = [];

  for (const term of COSMETIC_MESH_TERMS) {
    try {
      const url = `${PUBCHEM_REST}/compound/name/${encodeURIComponent(term)}/cids/JSON?cids_type=all`;
      const res = await limiter.fetch(url);
      if (!res.ok) continue;
      const data = await res.json();
      const cids = data?.IdentifierList?.CID || [];
      if (cids.length) {
        allCids.push(...cids);
        console.log(`  [PubChem-Bulk] "${term}" -> ${cids.length} CIDs`);
      }
    } catch (err) {
      // skip
    }
  }

  // Deduplicate and limit
  allCids = [...new Set(allCids)].slice(0, maxCids);
  console.log(`[PubChem-Bulk] Total unique CIDs to fetch: ${allCids.length}`);

  // Step 2: Batch-fetch names/synonyms for CIDs
  for (let i = 0; i < allCids.length; i += CID_BATCH_SIZE) {
    const batch = allCids.slice(i, i + CID_BATCH_SIZE);
    const batchNum = Math.floor(i / CID_BATCH_SIZE) + 1;
    const totalBatches = Math.ceil(allCids.length / CID_BATCH_SIZE);
    console.log(`[PubChem-Bulk] Fetching names batch ${batchNum}/${totalBatches} (${batch.length} CIDs)...`);

    try {
      const cidsParam = batch.join(',');
      const url = `${PUBCHEM_REST}/compound/cid/${cidsParam}/synonyms/JSON`;
      const res = await limiter.fetch(url);
      if (!res.ok) continue;

      const data = await res.json();
      const infos = data?.InformationList?.Information || [];

      for (const info of infos) {
        const cid = info.CID;
        const synonyms: string[] = info.Synonym || [];
        if (!synonyms.length) continue;

        // Use longest synonym as display name (usually the full chemical name)
        const displayName = synonyms
          .filter((s: string) => s.length > 2 && s.length < 200)
          .sort((a: string, b: string) => b.length - a.length)[0] || synonyms[0];

        const key = normalizeName(displayName);
        if (!key || seen.has(key)) continue;
        seen.add(key);

        const aliasSet = new Set<string>();
        for (const s of synonyms.slice(0, 15)) {
          const sNorm = normalizeName(s);
          if (sNorm && sNorm !== key && s.length < 120) aliasSet.add(s);
        }
        aliasSet.add(`CID:${cid}`);

        ingredients.push({
          source: 'pubchem-bulk',
          name: key,
          displayName: displayName,
          aliases: Array.from(aliasSet).slice(0, 20),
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
      console.warn(`[PubChem-Bulk] Batch ${batchNum} error:`, (err as Error).message);
    }
  }

  console.log(`[PubChem-Bulk] Done. Unique ingredients: ${ingredients.length}`);
  return ingredients;
}
