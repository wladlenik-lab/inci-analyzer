/**
 * Deduplicate and merge ingredients from multiple sources.
 * Priority: CosIng > OBF > PubChem
 */

import type { RawIngredient } from './sources/obf.js';
import { normalizeName } from './normalizer.js';

export function deduplicate(ingredients: RawIngredient[]): RawIngredient[] {
  const map = new Map<string, RawIngredient>();

  for (const ing of ingredients) {
    const key = normalizeName(ing.name);
    if (!key) continue;

    const existing = map.get(key);
    if (!existing) {
      map.set(key, ing);
      continue;
    }

    // Merge with priority
    const merged = mergeIngredients(existing, ing);
    map.set(key, merged);
  }

  return Array.from(map.values());
}

function mergePriority(a: RawIngredient, b: RawIngredient): RawIngredient {
  // CosIng (1) > OBF (2) > Wikidata (3) > PubChem bulk (4) > Wikipedia (5) > generated (6) > PubChem (7)
  const rank = (src: string) => {
    if (src === 'cosing') return 1;
    if (src === 'obf') return 2;
    if (src === 'wikidata') return 3;
    if (src === 'pubchem-bulk') return 4;
    if (src === 'wikipedia') return 5;
    if (src === 'generated') return 6;
    return 7;
  };
  return rank(a.source) <= rank(b.source) ? a : b;
}

function mergeIngredients(base: RawIngredient, incoming: RawIngredient): RawIngredient {
  const winner = mergePriority(base, incoming);
  const loser = winner === base ? incoming : base;

  // Merge aliases
  const allAliases = new Set<string>([...winner.aliases, ...loser.aliases]);
  allAliases.delete(normalizeName(winner.displayName));

  // Merge functions
  const allFunctions = new Set<string>([
    ...(winner.functions || []),
    ...(loser.functions || []),
  ]);

  return {
    source: winner.source,
    name: winner.name,
    displayName: winner.displayName,
    aliases: Array.from(allAliases).slice(0, 30),
    description: winner.description || loser.description || '',
    functions: Array.from(allFunctions).slice(0, 20),
    category: winner.category || loser.category || 'other',
    pregnancySafe: winner.pregnancySafe ?? loser.pregnancySafe ?? null,
    comedogenic: winner.comedogenic ?? loser.comedogenic ?? null,
    conflicts: [...new Set([...(winner.conflicts || []), ...(loser.conflicts || [])])],
    synergies: [...new Set([...(winner.synergies || []), ...(loser.synergies || [])])],
    typicalConcentration: winner.typicalConcentration || loser.typicalConcentration || '',
    notes: winner.notes || loser.notes || '',
  };
}
