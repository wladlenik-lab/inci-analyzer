/**
 * Wikipedia cosmetic ingredient scraper.
 * Scrapes "List of cosmetic ingredients" and related pages.
 */

import { RateLimiter } from '../rate-limiter.js';
import { normalizeName } from '../normalizer.js';
import type { RawIngredient } from './obf.js';

const WIKIPEDIA_API = 'https://en.wikipedia.org/w/api.php';

const PAGES = [
  'List of cosmetic ingredients',
  'Cosmetic ingredient',
  'Skin care',
  'Sunscreen',
  'Surfactant',
  'Emollient',
  'Humectant',
  'Preservative',
  'Antioxidant',
  'Exfoliant',
  'Peptide',
  'Retinoid',
  'Alpha hydroxy acid',
  'Beta hydroxy acid',
  'Silicone',
  'Essential oil',
  'Plant extract',
  'Collagen',
  'Keratin',
  'Hyaluronic acid',
  'Niacinamide',
  'Vitamin C in skin care',
  'Vitamin E',
  'Zinc oxide',
  'Titanium dioxide',
  'Avobenzone',
  'Oxybenzone',
  'Octinoxate',
  'Paraben',
  'Formaldehyde releaser',
  'Sulfate',
  'Coconut oil',
  'Jojoba oil',
  'Argan oil',
  'Shea butter',
  'Beeswax',
  'Lanolin',
  'Squalane',
  'Glycerin',
  'Propylene glycol',
  'Urea',
  'Allantoin',
  'Bisabolol',
  'Centella asiatica',
  'Aloe vera',
  'Green tea extract',
  'Resveratrol',
  'Coenzyme Q10',
  'Ferulic acid',
  'Salicylic acid',
  'Glycolic acid',
  'Lactic acid',
  'Mandelic acid',
  'Azelaic acid',
  'Kojic acid',
  'Arbutin',
  'Tranexamic acid',
  'Hydroquinone',
  'Benzoyl peroxide',
  'Tea tree oil',
  'Sulfur',
  'Calamine',
  'Zinc pyrithione',
  'Ketoconazole',
  'Minoxidil',
  'Finasteride',
  'Biotin',
  'Panthenol',
  'Caffeine',
  'Adenosine',
  'Bakuchiol',
  'Matrixyl',
  'Copper peptide',
  'Stem cell extract',
  'Growth factor',
  'Stem cell',
];

export async function scrapeWikipediaCosmetic(): Promise<RawIngredient[]> {
  const limiter = new RateLimiter(300, 600);
  const seen = new Set<string>();
  const ingredients: RawIngredient[] = [];

  for (const pageTitle of PAGES) {
    const url = `${WIKIPEDIA_API}?action=parse&page=${encodeURIComponent(pageTitle)}&prop=links&pllimit=500&format=json&origin=*`;

    try {
      const res = await limiter.fetch(url, {
        headers: { 'User-Agent': 'inci-analyzer-scraper/1.0' },
      });
      if (!res.ok) continue;

      const data = await res.json();
      const links = data.parse?.links || [];

      for (const link of links) {
        const title = link['*'] || '';
        if (!title || title.includes(':') || title.includes('List of')) continue;

        const key = normalizeName(title);
        if (!key || seen.has(key)) continue;
        seen.add(key);

        ingredients.push({
          source: 'wikipedia',
          name: key,
          displayName: title,
          aliases: [],
          description: '',
          functions: [],
          category: 'other',
          pregnancySafe: null,
          comedogenic: null,
          conflicts: [],
          synergies: [],
        });
      }
    } catch {
      // skip
    }
  }

  console.log(`[Wikipedia] Total unique: ${ingredients.length}`);
  return ingredients;
}
