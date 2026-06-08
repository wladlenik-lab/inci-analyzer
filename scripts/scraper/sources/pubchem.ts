/**
 * PubChem (NCBI) enrichment.
 * Looks up synonyms and basic properties for an ingredient name.
 */

import { RateLimiter } from '../rate-limiter.js';
import { normalizeName } from '../normalizer.js';
import type { RawIngredient } from './obf.js';

export async function enrichWithPubchem(
  ingredients: RawIngredient[],
  options: { maxEnrich?: number } = {}
): Promise<RawIngredient[]> {
  const { maxEnrich = 20000 } = options;
  const limiter = new RateLimiter(300, 400); // PubChem is stricter
  const enriched: RawIngredient[] = [];

  for (let i = 0; i < Math.min(ingredients.length, maxEnrich); i++) {
    const ing = ingredients[i];
    if (i % 100 === 0) {
      console.log(`[PubChem] Enriching ${i + 1}/${Math.min(ingredients.length, maxEnrich)}...`);
    }

    const displayName = encodeURIComponent(ing.displayName);
    const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${displayName}/synonyms/JSON`;

    try {
      const res = await limiter.fetch(url);
      if (!res.ok) {
        enriched.push(ing);
        continue;
      }

      const data = await res.json();
      const info = data?.InformationList?.Information?.[0];
      if (!info) {
        enriched.push(ing);
        continue;
      }

      const synonyms: string[] = info.Synonym || [];
      const cleanedSynonyms = synonyms
        .map((s: string) => s.trim())
        .filter((s: string) => s.length > 1 && s.length < 120)
        .filter((s: string) => normalizeName(s) !== ing.name);

      enriched.push({
        ...ing,
        aliases: [...new Set([...ing.aliases, ...cleanedSynonyms])].slice(0, 20),
        notes: ing.notes || '',
      });
    } catch (err) {
      enriched.push(ing);
    }
  }

  console.log(`[PubChem] Enriched ${enriched.length} ingredients.`);
  return enriched;
}
