/**
 * PubChem Classification API.
 * Fetches compound classification trees (e.g. "Cosmetics", "Pharmaceuticals")
 * to auto-assign categories to ingredients.
 */

import { RateLimiter } from '../rate-limiter.js';
import type { RawIngredient } from './obf.js';

const PUBCHEM_REST = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';

// PubChem Source IDs for useful classifications
const CLASSIFICATION_SOURCES = [
  { sourceId: 2, name: 'MeSH' },        // Medical Subject Headings
  { sourceId: 3, name: 'ChEBI' },       // Chemical Entities of Biological Interest
  { sourceId: 11, name: 'KEGG' },       // Kyoto Encyclopedia of Genes and Genomes
  { sourceId: 22, name: 'DrugBank' },   // DrugBank
  { sourceId: 26, name: 'HMDB' },       // Human Metabolome Database
];

export async function classifyWithPubchem(
  ingredients: RawIngredient[],
  options: { maxClassify?: number } = {}
): Promise<RawIngredient[]> {
  const { maxClassify = 10000 } = options;
  const limiter = new RateLimiter(200, 400);
  const classified: RawIngredient[] = [];

  for (let i = 0; i < Math.min(ingredients.length, maxClassify); i++) {
    const ing = ingredients[i];
    if (i % 500 === 0) {
      console.log(`[PubChem-Class] ${i + 1}/${Math.min(ingredients.length, maxClassify)}...`);
    }

    // Try to find CID from aliases
    const cidAlias = ing.aliases.find(a => a.startsWith('CID:'));
    const cid = cidAlias ? cidAlias.replace('CID:', '') : null;

    if (!cid) {
      classified.push(ing);
      continue;
    }

    try {
      const url = `${PUBCHEM_REST}/compound/cid/${cid}/classification/JSON?classification_type=simple`;
      const res = await limiter.fetch(url);
      if (!res.ok) {
        classified.push(ing);
        continue;
      }

      const data = await res.json();
      const hierarchies = data?.Hierarchy?.Hierarchy || [];
      const functions: string[] = [];

      for (const h of hierarchies) {
        const nodeName = h.Node?.NodeName || '';
        const nodeDesc = h.Node?.NodeDescription || '';
        if (nodeName) functions.push(nodeName.toLowerCase());
        if (nodeDesc) functions.push(nodeDesc.toLowerCase());
      }

      classified.push({
        ...ing,
        functions: [...new Set([...(ing.functions || []), ...functions])].slice(0, 15),
      });
    } catch {
      classified.push(ing);
    }
  }

  console.log(`[PubChem-Class] Classified ${classified.length} ingredients.`);
  return classified;
}
