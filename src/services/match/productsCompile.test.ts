/**
 * Tests for the «Мэтч» product-DB compile logic (pure functions, no I/O).
 */
import { describe, it, expect } from 'vitest';
import {
  canonizeObfTag,
  buildInciNameIndex,
  resolveInci,
  categorizeProduct,
  parseSpf,
  extractTraits,
  tierForBrand,
} from './productsCompile';

// ─── canonizeObfTag ──────────────────────────────────────────────────────────

describe('canonizeObfTag', () => {
  it('strips en: prefix and converts hyphens to spaces', () => {
    expect(canonizeObfTag('en:niacinamide')).toBe('niacinamide');
    expect(canonizeObfTag('en:citric-acid')).toBe('citric acid');
    expect(canonizeObfTag('en:ci-77891')).toBe('ci 77891');
  });

  it('rejects non-English and junk tags', () => {
    expect(canonizeObfTag('fr:aqua')).toBeNull();
    expect(canonizeObfTag('en:x')).toBeNull();
    expect(canonizeObfTag('en:')).toBeNull();
  });
});

// ─── name index + resolveInci ────────────────────────────────────────────────

describe('resolveInci', () => {
  const cosing = [
    { n: 'NIACINAMIDE', a: ['Vitamin B3', 'Nicotinamide'] },
    { n: 'AQUA', a: ['Water'] },
  ];
  const index = buildInciNameIndex(cosing, ['centella asiatica extract']);

  it('matches via COSING name, alias and knowledge key', () => {
    const r = resolveInci(
      ['en:aqua', 'en:vitamin-b3', 'en:centella-asiatica-extract'],
      index,
    );
    expect(r.matched).toEqual(['aqua', 'niacinamide', 'centella asiatica extract']);
    expect(r.total).toBe(3);
  });

  it('deduplicates aliases that resolve to the same canonical name', () => {
    const r = resolveInci(['en:niacinamide', 'en:nicotinamide'], index);
    expect(r.matched).toEqual(['niacinamide']);
  });

  it('counts unmatched tags in total but not in matched', () => {
    const r = resolveInci(['en:aqua', 'en:some-obscure-polymer'], index);
    expect(r.matched).toEqual(['aqua']);
    expect(r.total).toBe(2);
  });

  it('matches parenthetical COSING names via paren-free alias', () => {
    const withParens = [
      { n: 'ORYZA SATIVA (RICE) BRAN WATER', a: [] as string[] },
      { n: 'AQUA', a: ['Water'] },
    ];
    const idx = buildInciNameIndex(withParens, []);
    const r = resolveInci(['en:oryza-sativa-bran-water', 'en:water'], idx);
    expect(r.matched).toEqual(['oryza sativa (rice) bran water', 'aqua']);
  });

  it('matches hyphen/dot variants and curated aliases', () => {
    const entries = [
      { n: 'PEG-40 HYDROGENATED CASTOR OIL', a: [] as string[] },
      { n: 'ALCOHOL DENAT.', a: [] as string[] },
      { n: 'PARFUM', a: [] as string[] },
      { n: 'TOCOPHEROL', a: [] as string[] },
    ];
    const idx = buildInciNameIndex(
      entries,
      [],
      [
        ['fragrance', 'parfum'],
        ['vitamin e', 'tocopherol'],
      ],
    );
    const r = resolveInci(
      ['en:peg-40-hydrogenated-castor-oil', 'en:alcohol-denat', 'en:fragrance', 'en:vitamin-e'],
      idx,
    );
    expect(r.matched).toEqual([
      'peg-40 hydrogenated castor oil',
      'alcohol denat.',
      'parfum',
      'tocopherol',
    ]);
  });

  it('matches slash-blend tail aliases', () => {
    const idx = buildInciNameIndex(
      [{ n: 'CAPRYLIC/CAPRIC TRIGLYCERIDE', a: [] as string[] }],
      [],
    );
    expect(resolveInci(['en:capric-triglyceride'], idx).matched).toEqual([
      'caprylic/capric triglyceride',
    ]);
  });
});

// ─── categorizeProduct ───────────────────────────────────────────────────────

describe('categorizeProduct', () => {
  it('SPF wins over cream when both signals present', () => {
    expect(categorizeProduct('Sun Protect Face Cream SPF 50', '', [])).toEqual(['spf', 'cream']);
  });

  it('detects serum and toner', () => {
    expect(categorizeProduct('Niacinamide 10% Serum', '', [])).toEqual(['serum']);
    expect(categorizeProduct('Rice Water Toner', '', [])).toEqual(['toner']);
  });

  it('falls back to OBF category tags', () => {
    expect(categorizeProduct('Effaclar Duo+', '', ['face-creams'])).toEqual(['cream']);
  });

  it('maps singular/legacy OBF sun tags to spf', () => {
    expect(categorizeProduct('Sun dance', '', ['suncare', 'in-sun-protections'])).toEqual(['spf']);
    expect(categorizeProduct('Reginald Helios', '', ['sunscreen'])).toEqual(['spf']);
    // body-only sunscreen stays out of scope even with the tag
    expect(categorizeProduct('Sundance Body Milk', '', ['suncare'])).toEqual([]);
  });

  it('matches OBF category tags case-insensitively (raw tags keep casing)', () => {
    expect(categorizeProduct('Hydrating Tonic', '', ['Toner'])).toEqual(['toner']);
    expect(categorizeProduct('Rose Flower Water', '', ['Face-Toners'])).toEqual(['toner']);
  });

  it('hard-excludes lip products even with a sun tag face-signal', () => {
    expect(categorizeProduct('Blistex Lip Infusions Hydration SPF15', '', ['sunscreens'])).toEqual([]);
    expect(categorizeProduct('Blistex Dudak Bakım Kremi', '', [])).toEqual([]);
  });

  it('routes hair products to the hair category, but excludes lash/brow', () => {
    expect(categorizeProduct('PhytoHair Growth Serum', '', [])).toEqual(['hair']);
    expect(categorizeProduct('Lash Serum Transparent', '', [])).toEqual([]);
    expect(categorizeProduct('Brow Gel Fixing', '', [])).toEqual([]);
  });

  it('does not treat cream soap bars as cream', () => {
    expect(categorizeProduct('Moisturising Rose & Lavender Cream Soap', '', ['facial-cleansers'])).toEqual([
      'cleanser',
    ]);
  });

  it('excludes body/lip without a face signal; hair goes to hair', () => {
    expect(categorizeProduct('Body Lotion Intensive Care', '', [])).toEqual([]);
    expect(categorizeProduct('Lip Balm SPF 15', '', [])).toEqual([]);
    expect(categorizeProduct('Hair Mask Repair', '', [])).toEqual(['hair']);
  });

  it('keeps products with an explicit face signal', () => {
    expect(categorizeProduct('Face Mask Purifying', '', [])).toEqual(['mask']);
  });

  it('returns empty for unrecognized names', () => {
    expect(categorizeProduct('Random Gadget X2000', '', [])).toEqual([]);
  });

  it('handles French/Spanish/Turkish product-type words', () => {
    expect(categorizeProduct('Sérum Acide Hyaluronique + Panthenol', '', [])).toEqual(['serum']);
    expect(categorizeProduct('Sérum facial reparador', '', [])).toEqual(['serum']);
    expect(categorizeProduct('Süper Aydınlatıcı Gece Serumu', '', [])).toEqual(['serum']);
    expect(categorizeProduct('Pond’s Crema S', '', [])).toEqual(['cream']);
    expect(categorizeProduct('Nemlendirici Yüz Kremi', '', [])).toEqual(['cream']);
    expect(categorizeProduct('Güneş Koruyucu Krem SPF 30', '', [])).toEqual(['spf', 'cream']);
    expect(categorizeProduct('Mascarilla facial de arcilla', '', [])).toEqual(['mask']);
    expect(categorizeProduct('Yüz Temizleyici Jel', '', [])).toEqual(['cleanser']);
    expect(categorizeProduct('Espuma limpiadora facial', '', [])).toEqual(['cleanser']);
  });

  it('handles German compound product-type words', () => {
    expect(categorizeProduct('Balea Tagescreme mit LSF 15', '', [])).toEqual(['spf', 'cream']);
    expect(categorizeProduct('Nivea Nachtcreme Q10', '', [])).toEqual(['cream']);
    expect(categorizeProduct('Gesichtsmaske mit Tonerde', '', [])).toEqual(['mask']);
    expect(categorizeProduct('Reinigungsgel für das Gesicht', '', [])).toEqual(['cleanser']);
    expect(categorizeProduct('Augencreme Hyaluron', '', [])).toEqual(['cream']);
  });

  it('handles Polish product-type words', () => {
    expect(categorizeProduct('Ziaja krem do twarzy', '', [])).toEqual(['cream']);
    expect(categorizeProduct('Maseczka oczyszczająca', '', [])).toEqual(['mask']);
    expect(categorizeProduct('Tonik do twarzy', '', [])).toEqual(['toner']);
  });

  it('excludes multilingual body/lip; routes hair to hair', () => {
    expect(categorizeProduct('Vücut Kremi Yoğun Bakım', '', [])).toEqual([]);
    expect(categorizeProduct('Bitkisel Saç Yağı Argan', '', [])).toEqual(['hair']);
    expect(categorizeProduct('Besleyici Dudak Kremi', '', [])).toEqual([]);
    expect(categorizeProduct('Şampuan Onarıcı', '', [])).toEqual(['hair']);
    expect(categorizeProduct('Hair Therapy Peptide Serum', '', [])).toEqual(['hair']);
  });
});

// ─── parseSpf ────────────────────────────────────────────────────────────────

describe('parseSpf', () => {
  it('parses common formats', () => {
    expect(parseSpf('Sun Cream SPF50+')).toBe(50);
    expect(parseSpf('Protect SPF 30 Face')).toBe(30);
    expect(parseSpf('spf 15 lotion')).toBe(15);
  });
  it('rejects absent or implausible values', () => {
    expect(parseSpf('Plain cream')).toBeUndefined();
    expect(parseSpf('SPF 500 mega')).toBeUndefined();
  });
});

// ─── extractTraits ───────────────────────────────────────────────────────────

describe('extractTraits', () => {
  const noComedogenic = () => null;
  const noUv = () => null;
  const base = { comedogenicOf: noComedogenic, uvTypeOf: noUv as any };

  it('flags fragrance-free only when no parfum and no EU allergens', () => {
    const clean = extractTraits(['aqua', 'glycerin'], base);
    expect(clean).toContain('no-fragrance');
    const perfumed = extractTraits(['aqua', 'parfum'], base);
    expect(perfumed).not.toContain('no-fragrance');
    const allergen = extractTraits(['aqua', 'limonene'], base);
    expect(allergen).not.toContain('no-fragrance');
  });

  it('does not flag fatty alcohols as drying alcohol', () => {
    const t = extractTraits(['aqua', 'cetyl alcohol', 'cetearyl alcohol'], base);
    expect(t).toContain('no-alcohol');
    const withDenat = extractTraits(['aqua', 'alcohol denat.'], base);
    expect(withDenat).not.toContain('no-alcohol');
  });

  it('detects silicones via list and suffix heuristic', () => {
    expect(extractTraits(['aqua', 'dimethicone'], base)).not.toContain('no-silicones');
    expect(extractTraits(['aqua', 'cyclopentasiloxane'], base)).not.toContain('no-silicones');
    expect(extractTraits(['aqua', 'bis-diglyceryl polyacyladipate-2'], base)).toContain(
      'no-silicones',
    );
  });

  it('flags comedo-risk from knowledge comedogenic >= 3', () => {
    const ctx = { comedogenicOf: (n: string) => (n === 'coconut oil' ? 4 : null), uvTypeOf: noUv as any };
    expect(extractTraits(['aqua', 'coconut oil'], ctx)).toContain('comedo-risk');
    expect(extractTraits(['aqua', 'glycerin'], ctx)).not.toContain('comedo-risk');
  });

  it('flags fungal-acne-risk from Malassezia-feeding esters and triglycerides', () => {
    expect(extractTraits(['aqua', 'isopropyl myristate'], base)).toContain('fungal-acne-risk');
    expect(extractTraits(['aqua', 'caprylic/capric triglyceride'], base)).toContain('fungal-acne-risk');
    expect(extractTraits(['aqua', 'polysorbate 80'], base)).toContain('fungal-acne-risk');
    // ester suffix heuristic on a generic ester not in the list
    expect(extractTraits(['aqua', 'ethylhexyl isononanoate'], base)).not.toContain('fungal-acne-risk');
    expect(extractTraits(['aqua', 'cetyl palmitate'], base)).toContain('fungal-acne-risk');
    // metal soaps are not triggers
    expect(extractTraits(['aqua', 'sodium stearate'], base)).not.toContain('fungal-acne-risk');
    // clean hydrating formula
    expect(extractTraits(['aqua', 'glycerin', 'sodium hyaluronate'], base)).not.toContain(
      'fungal-acne-risk',
    );
  });

  it('flags vegan-friendly when no animal-derived markers present', () => {
    expect(extractTraits(['aqua', 'glycerin', 'niacinamide'], base)).toContain('vegan-friendly');
    // ferments are microbial, not animal — still vegan
    expect(extractTraits(['aqua', 'galactomyces ferment filtrate'], base)).toContain('vegan-friendly');
    expect(extractTraits(['aqua', 'snail secretion filtrate'], base)).not.toContain('vegan-friendly');
    expect(extractTraits(['aqua', 'beeswax'], base)).not.toContain('vegan-friendly');
    expect(extractTraits(['aqua', 'hydrolyzed collagen'], base)).not.toContain('vegan-friendly');
    expect(extractTraits(['aqua', 'lanolin'], base)).not.toContain('vegan-friendly');
  });

  it('classifies UV filter composition', () => {
    const uvTypeOf = (n: string) =>
      n === 'zinc oxide' ? ('mineral' as const) : n === 'avobenzone' ? ('chemical' as const) : null;
    expect(extractTraits(['aqua', 'zinc oxide'], { comedogenicOf: noComedogenic, uvTypeOf })).toContain(
      'mineral-filters',
    );
    expect(extractTraits(['aqua', 'avobenzone'], { comedogenicOf: noComedogenic, uvTypeOf })).toContain(
      'chemical-filters',
    );
    expect(
      extractTraits(['aqua', 'zinc oxide', 'avobenzone'], { comedogenicOf: noComedogenic, uvTypeOf }),
    ).toContain('mixed-filters');
  });
});

// ─── tierForBrand ────────────────────────────────────────────────────────────

describe('tierForBrand', () => {
  const tiers = { nivea: 0, cerave: 1, "paula's choice": 2, 'la mer': 3 } as const;

  it('matches exact and comma-separated brands', () => {
    expect(tierForBrand('Nivea', tiers)).toBe(0);
    expect(tierForBrand('Nivea, Nivea Sun', tiers)).toBe(0);
    expect(tierForBrand("Paula's Choice", tiers)).toBe(2);
  });

  it('defaults unknown brands to mid (1)', () => {
    expect(tierForBrand('Obscure Indie Brand', tiers)).toBe(1);
  });
});
