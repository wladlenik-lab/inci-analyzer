/**
 * Tests for the «Мэтч» product-DB compile logic (pure functions, no I/O).
 */
import { describe, it, expect } from 'vitest';
import {
  canonizeObfTag,
  buildInciNameIndex,
  resolveInci,
  repairSplitNames,
  categorizeProduct,
  parseSpf,
  extractTraits,
  isFragranceFreeProduct,
  resolveCategoryCollisions,
  normalizeProductCategories,
  tierForBrand,
  classifyHairSubtype,
  isNonCareProduct,
  isDepilatoryProduct,
  deriveHeroActives,
  deriveEyeUse,
  enrichProduct,
  type CompactProduct,
  type MatchCategoryId,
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
    const r = resolveInci(['en:aqua', 'en:vitamin-b3', 'en:centella-asiatica-extract'], index);
    expect(r.matched).toEqual(['aqua', 'niacinamide', 'centella asiatica extract']);
    expect(r.total).toBe(3);
  });

  it('deduplicates aliases that resolve to the same canonical name', () => {
    const r = resolveInci(['en:niacinamide', 'en:nicotinamide'], index);
    expect(r.matched).toEqual(['niacinamide']);
    // Оба тега распознаны (resolvedRaw=2), хотя matched схлопнул их в один.
    expect(r.resolvedRaw).toBe(2);
    expect(r.total).toBe(2);
  });

  it('counts unmatched tags in total but not in matched', () => {
    const r = resolveInci(['en:aqua', 'en:some-obscure-polymer'], index);
    expect(r.matched).toEqual(['aqua']);
    expect(r.total).toBe(2);
    // Полнота = resolvedRaw/total = 1/2: один из двух токенов этикетки не распознан.
    expect(r.resolvedRaw).toBe(1);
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
    const idx = buildInciNameIndex([{ n: 'CAPRYLIC/CAPRIC TRIGLYCERIDE', a: [] as string[] }], []);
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
    expect(categorizeProduct('Blistex Lip Infusions Hydration SPF15', '', ['sunscreens'])).toEqual(
      [],
    );
    expect(categorizeProduct('Blistex Dudak Bakım Kremi', '', [])).toEqual([]);
  });

  it('routes hair products to the hair category, but excludes lash/brow', () => {
    expect(categorizeProduct('PhytoHair Growth Serum', '', [])).toEqual(['hair']);
    expect(categorizeProduct('Lash Serum Transparent', '', [])).toEqual([]);
    expect(categorizeProduct('Brow Gel Fixing', '', [])).toEqual([]);
  });

  it('does not treat cream soap bars as cream', () => {
    expect(
      categorizeProduct('Moisturising Rose & Lavender Cream Soap', '', ['facial-cleansers']),
    ).toEqual(['cleanser']);
  });

  it('excludes body/lip without a face signal; hair goes to hair', () => {
    expect(categorizeProduct('Body Lotion Intensive Care', '', [])).toEqual([]);
    expect(categorizeProduct('Lip Balm SPF 15', '', [])).toEqual([]);
    expect(categorizeProduct('Hair Mask Repair', '', [])).toEqual(['hair']);
  });

  it('keeps products with an explicit face signal', () => {
    expect(categorizeProduct('Face Mask Purifying', '', [])).toEqual(['mask']);
  });

  /**
   * Орган важнее формата. Замер 16.10.2026: 9 карточек из сырого OBF несли
   * `hair` вместе с лицевой полкой, и «увлажняющая сыворотка для сухой кожи»
   * выдавала кондиционер для волос с «100% совпадение».
   */
  it('не даёт волосяному средству лицевую полку, даже с лицевым сигналом', () => {
    expect(
      categorizeProduct('Elidor Brezilya Keratin Terapisi Serum Bakım Kremi', '', [
        'hair-care',
        'face-moisturizers',
      ]),
    ).toEqual(['hair']);
    // Волосы помечены тегом источника (так и было в OBF-карточке Redken), а
    // `serums` добавляет лицевую полку — её и должно снять правило органа.
    expect(
      categorizeProduct('Redken Acidic Bonding Concentrate Leave-In Treatment', '', [
        'hair-care',
        'serums',
      ]),
    ).toEqual(['hair']);
    // Французский «Shampooing» — тоже шампунь: раньше `\bshampoo\b` его не
    // видел, и карточка уезжала в лицевой `cream`/`cleanser`.
    expect(
      categorizeProduct('Le Petit Marseillais Shampooing crème nutrition miel', '', ['shampoos']),
    ).toEqual(['hair']);
    expect(categorizeProduct('Ducray Kelual DS Shampooing dermo-apaisant', '', [])).toEqual([
      'hair',
    ]);
    // Граница правила (существующий замысел): явный лицевой тег источника
    // сильнее имени — средство с двояким назначением не уходит в волосы.
    expect(categorizeProduct('CeraVe Shampooing nettoyant', '', ['face-cleansers'])).not.toContain(
      'hair',
    );
  });

  it('правило органа идемпотентно и не трогает лицевые карточки', () => {
    const hairCard = { n: 'Elseve Hydra Serum', c: ['serum', 'hair'] as MatchCategoryId[] };
    const once = normalizeProductCategories(hairCard);
    expect(once.c).toEqual(['hair']);
    // Второй прогон ничего не меняет (ссылка та же — дешёвый признак идемпотентности).
    expect(normalizeProductCategories(once)).toBe(once);
    const faceCard = { n: 'Hyaluronic Acid Serum', c: ['serum'] as MatchCategoryId[] };
    expect(normalizeProductCategories(faceCard)).toBe(faceCard);
    // Комбинированный лицевое+лицевое остаётся как есть.
    expect(
      normalizeProductCategories({ n: 'Serum-cream', c: ['serum', 'cream'] as MatchCategoryId[] })
        .c,
    ).toEqual(['serum', 'cream']);
  });

  it('returns empty for unrecognized names', () => {
    expect(categorizeProduct('Random Gadget X2000', '', [])).toEqual([]);
  });

  /**
   * Границы фильтра «не-уход» (замер 16.10.2026 по 1411 карточкам каталога).
   * Важны обе стороны: выкинуть предмет гигиены — правильно, выкинуть из-за
   * слова «dog» бренд уходовой косметики — молчаливая потеря товара.
   */
  describe('фильтр не-ухода', () => {
    const junk = [
      // Впитывающая прокладка: состав — целлюлоза, полипропилен, суперарбсорбент.
      { b: 'Poise', n: 'Fresh Protection Pads' },
      // Зубная косметика: ксилит, пиррофосфат, гидратированный кремнезём.
      { b: 'Angel Consulting', n: 'HismileTeeth Brightening V34 Colour Corrector Serum' },
      { b: 'lactacyd', n: 'Detergente Intimo Lactacyd' },
      { b: 'Esselunga', n: 'Detergente intimo camomilla' },
      { b: 'Neutromed', n: 'Detergente intimo uomo' },
      { b: 'Clymia', n: 'Miasense - Detergente Intimo' },
      { b: 'Elgyem', n: 'Gel lavandino intimo' },
    ];
    const kept = [
      // Бренд Bulldog с разрывом написания в OBF — это крем для лица после бритья.
      { b: 'Bull dog', n: 'Sensitive Aftershave Balm' },
      { b: 'Bulldog', n: 'Original Face Wash' },
      // «Kitten» в маркетинговом имени — человеческий очищающий гель (INCI лицевой).
      { b: 'I Dew Care', n: 'Namaste Kitten Clarifying Cannabis Sativa Hemp Seed Oil Cleanser' },
      { b: 'Darphin', n: 'Éclat Sublime Radiance Boosting Capsules With Pro-Vitamin C and E' },
      { b: 'The Ordinary', n: 'Niacinamide 10% + Zinc 1% Purifying Serum' },
    ];

    it('узнаёт предметы личной гигиены и зубную косметику', async () => {
      const m = await import('./productsCompile');
      for (const p of junk) {
        expect(m.isNonCareProduct(p), `${p.b} ${p.n}`).toBe(true);
      }
    });

    it('не трогает лицевые средства, похожие на чужие слова', async () => {
      const m = await import('./productsCompile');
      for (const p of kept) {
        expect(m.isNonCareProduct(p), `${p.b} ${p.n}`).toBe(false);
      }
    });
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
    expect(clean).toContain('no-essential-oils');
    const perfumed = extractTraits(['aqua', 'parfum'], base);
    expect(perfumed).not.toContain('no-fragrance');
    const allergen = extractTraits(['aqua', 'limonene'], base);
    expect(allergen).not.toContain('no-fragrance');
    // Parenthetical and floral/wood essential oils are caught; UV filter 4-methylbenzylidene camphor is NOT
    const eo = extractTraits(
      ['aqua', 'anthemis nobilis flower oil', 'lavandula angustifolia (lavender) oil'],
      base,
    );
    expect(eo).not.toContain('no-essential-oils');
    const uvCamphor = extractTraits(['aqua', '4-methylbenzylidene camphor'], base);
    expect(uvCamphor).toContain('no-essential-oils');
    expect(isFragranceFreeProduct({ ci: ['aqua', 'glycerin'], tr: clean })).toBe(true);
    expect(isFragranceFreeProduct({ ci: ['aqua', 'parfum'], tr: perfumed })).toBe(false);
    expect(isFragranceFreeProduct({ ci: ['aqua', 'anthemis nobilis flower oil'], tr: [] })).toBe(
      false,
    );
    expect(isFragranceFreeProduct({ ci: ['aqua', 'glycerin'], tr: [] })).toBe(true);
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
    const ctx = {
      comedogenicOf: (n: string) => (n === 'coconut oil' ? 4 : null),
      uvTypeOf: noUv as any,
    };
    expect(extractTraits(['aqua', 'coconut oil'], ctx)).toContain('comedo-risk');
    expect(extractTraits(['aqua', 'glycerin'], ctx)).not.toContain('comedo-risk');
  });

  it('flags fungal-acne-risk from Malassezia-feeding esters and triglycerides', () => {
    expect(extractTraits(['aqua', 'isopropyl myristate'], base)).toContain('fungal-acne-risk');
    expect(extractTraits(['aqua', 'caprylic/capric triglyceride'], base)).toContain(
      'fungal-acne-risk',
    );
    expect(extractTraits(['aqua', 'polysorbate 80'], base)).toContain('fungal-acne-risk');
    // ester suffix heuristic on a generic ester not in the list
    expect(extractTraits(['aqua', 'ethylhexyl isononanoate'], base)).not.toContain(
      'fungal-acne-risk',
    );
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
    expect(extractTraits(['aqua', 'galactomyces ferment filtrate'], base)).toContain(
      'vegan-friendly',
    );
    expect(extractTraits(['aqua', 'snail secretion filtrate'], base)).not.toContain(
      'vegan-friendly',
    );
    expect(extractTraits(['aqua', 'beeswax'], base)).not.toContain('vegan-friendly');
    expect(extractTraits(['aqua', 'hydrolyzed collagen'], base)).not.toContain('vegan-friendly');
    expect(extractTraits(['aqua', 'lanolin'], base)).not.toContain('vegan-friendly');
  });

  it('classifies UV filter composition', () => {
    const uvTypeOf = (n: string) =>
      n === 'zinc oxide' ? ('mineral' as const) : n === 'avobenzone' ? ('chemical' as const) : null;
    expect(
      extractTraits(['aqua', 'zinc oxide'], { comedogenicOf: noComedogenic, uvTypeOf }),
    ).toContain('mineral-filters');
    expect(
      extractTraits(['aqua', 'avobenzone'], { comedogenicOf: noComedogenic, uvTypeOf }),
    ).toContain('chemical-filters');
    expect(
      extractTraits(['aqua', 'zinc oxide', 'avobenzone'], {
        comedogenicOf: noComedogenic,
        uvTypeOf,
      }),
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

// ─── classifyHairSubtype ─────────────────────────────────────────────────────

describe('classifyHairSubtype', () => {
  it('tags dominant formats before generic scalp mentions', () => {
    expect(classifyHairSubtype('Head & Shoulders', 'Anti-Dandruff Shampoo')).toBe('shampoo');
    expect(classifyHairSubtype('Olaplex', 'No. 3 Hair Perfector Treatment Mask')).toBe('hair_mask');
    expect(classifyHairSubtype('Moroccanoil', 'Treatment Light Hair Oil')).toBe('hair_oil');
  });
  it('separates leave-in, styling spray and rinse-out conditioner', () => {
    expect(classifyHairSubtype("It's a 10", 'Leave-In Miracle Detangler')).toBe('leave_in');
    expect(classifyHairSubtype('Got2b', 'Hairspray Ultra Hold')).toBe('styling');
    expect(classifyHairSubtype('Virtue', 'Recovery Conditioner')).toBe('conditioner');
  });

  /**
   * Кириллические названия шага: без них карточка «Гель для волос» оставалась
   * без `hc`, а разбор запроса относил «гель» к styling — и жёсткий фильтр по
   * шагу молча выкидывал бы именно то средство, которое пользователь и просил.
   */
  it('recognises Cyrillic styling names, not only Latin ones', () => {
    expect(classifyHairSubtype('Natura Sibirica', 'Гель для волос укладочный')).toBe('styling');
    expect(classifyHairSubtype('Syoss', 'Лак сильной фиксации')).toBe('styling');
    expect(classifyHairSubtype('Schwarzkopf', 'Пенка для объёма волос')).toBe('styling');
    expect(classifyHairSubtype('Garnier', 'Мусс для стайлинга')).toBe('styling');
  });
  it('returns undefined for generic hair names with no step signal', () => {
    expect(classifyHairSubtype('SomeBrand', 'Hair Ritual No. 5')).toBeUndefined();
  });

  /**
   * Каталог мультиязычный (OBF): до этого правила знали в основном английский и
   * русский, и 105 из 325 волосных карточек оставались без шага — «маска для
   * волос» не могла отфильтроваться, а «Saç Kremi» не считался кондиционером.
   * Все примеры — реальные названия из каталога.
   */
  it('узнаёт шаг на турецком, польском, испанском, немецком и итальянском', () => {
    expect(classifyHairSubtype('Morfose', 'Nemlendirici Bakım Saç Kremi')).toBe('conditioner');
    expect(classifyHairSubtype('Hyp Me', 'Hyaluron Nemlendirici Saç Maskesi 50 ml')).toBe(
      'hair_mask',
    );
    expect(classifyHairSubtype('Isana', 'Saç Bakım Kürü Argan Yağı 25 ml')).toBe('hair_mask');
    expect(classifyHairSubtype('Ultrex', 'Champú anticaspa')).toBe('shampoo');
    expect(classifyHairSubtype('Bioélixire', 'Odżywka do włosów zniszczonych')).toBe('conditioner');
    expect(classifyHairSubtype('Farmona', 'Szampon wzmocnienie')).toBe('shampoo');
    expect(classifyHairSubtype('Garnier', 'Acondicionador Hair Food Aguacate')).toBe('conditioner');
    expect(classifyHairSubtype('Omia', 'Balsamo per capelli colorati')).toBe('conditioner');
  });

  it('«Saç Maskarası» — тушь для волос, а не маска: граница слова обязательна', () => {
    expect(classifyHairSubtype('Hyp Me', 'Bebek Saç Maskarası 7 ml')).not.toBe('hair_mask');
  });

  it('приоритет формата сохраняется: «Argan Oil Shampoo» — шампунь, а не масло', () => {
    expect(classifyHairSubtype('kitsch', 'Argan Oil Shampoo')).toBe('shampoo');
  });

  /**
   * Замер 15.10.2026 на живых ответах: «Saç Bakım Kremi» (турецкий «крем-уход»,
   * то есть кондиционер) не распознавался, потому что правило требовало смежности
   * `saç kremi`; из-за этого «бальзам для волос» отвечал 31 карточкой вместо 45,
   * а «несмываемый крем» — тремя вместо семи. Все примеры — реальные названия.
   */
  it('видит шаг, когда между словами стоит турецкое «bakım»', () => {
    expect(classifyHairSubtype('Elidor', 'Biberiye Dökülme Karşıtı Saç Bakım Kremi')).toBe(
      'conditioner',
    );
    expect(
      classifyHairSubtype('Urban Care', 'Hibiscus & Shea Bukle Belirginleştirici Saç Bakım Kremi'),
    ).toBe('conditioner');
    expect(classifyHairSubtype('Urban Care', 'No:6 Bond Plex Saç Bakım Yağı 100 ml')).toBe(
      'hair_oil',
    );
    // «Durulanmayan» (не смываемый) сильнее слова «крем»: это несмывашка.
    expect(classifyHairSubtype('Elidor', "7'si 1 Arada Durulanmayan Bakım Kremi")).toBe('leave_in');
    // Французское написание с двумя «n» (Redken, Shea Moisture).
    expect(classifyHairSubtype('Redken 5th Avenue NYC', 'conditionner')).toBe('conditioner');
  });

  it('видит укладку по-турецки и по-итальянски (желе, пенка, мусс)', () => {
    expect(classifyHairSubtype('Urban Care', 'Style Guide Elastic Curl Saç Jölesi')).toBe(
      'styling',
    );
    expect(classifyHairSubtype('Bali Curls', 'Buckle Belirginleştirici Jöle')).toBe('styling');
    expect(classifyHairSubtype('milk_shake', 'Chantilly Saç Köpüğü 150 ml')).toBe('styling');
    expect(classifyHairSubtype('Bilba', 'Spuma per capelli ricci')).toBe('styling');
  });

  it('«crema para peinar» — испанская несмывашка для расчёсывания', () => {
    expect(classifyHairSubtype('Pantene', 'Crema para peinar (fuerza y reconstrucción)')).toBe(
      'leave_in',
    );
  });
});

/**
 * Отсев не-ухода: слово «крем» в названии есть, а средство — для депиляции.
 * Замер 15.10.2026: «Veet Tüy Dökücü Krem Sprey» сидел на полке `cream` и
 * попадал в ответ на «крем» (225 карточек), а «Bielenda Hair Removal Cream» —
 * на полке `hair` в ответе «крем для волос». Это тот же класс обмана, что и
 * декоративка в подборе сыворотки, и лечится тем же механизмом.
 */
describe('isNonCareProduct · депиляция и парфюм', () => {
  it('не показывает крем для депиляции как уход за кожей или за волосами', () => {
    expect(isDepilatoryProduct({ n: 'Veet Tüy Dökücü Krem Sprey 150 ml' })).toBe(true);
    expect(isNonCareProduct({ b: 'Veet', n: 'Tüy Dökücü Krem Sprey' })).toBe(true);
    expect(isNonCareProduct({ b: 'Bielenda', n: 'Hair Removal Cream' })).toBe(true);
    expect(isNonCareProduct({ b: 'Depileve', n: 'Wax Strips for Legs' })).toBe(false);
  });

  it('парфюм «для тела и волос» остаётся парфюмом, а «Hair Perfume» — уходом для волос', () => {
    expect(isNonCareProduct({ b: 'Calvin Klein', n: 'Cotton Musk Hair & Body Perfume Mist' })).toBe(
      true,
    );
    // Осознанное исключение (см. CARE_FORMAT_RE): несмываемый аромат-уход для
    // волос — средство ухода, и раньше, и теперь остаётся в подборе.
    expect(isNonCareProduct({ b: 'DZL', n: 'Hair Perfume' })).toBe(false);
  });

  it('не трогает курастные карточки и средства с защитой цвета', () => {
    expect(isNonCareProduct({ b: 'Garnier', n: 'Fructis Color Shield Shampoo' })).toBe(false);
    expect(
      isNonCareProduct({ b: 'Lab', n: 'Hair Removal Cream', face: { category: 'serum' } }),
    ).toBe(false);
  });
});

// ─── deriveHeroActives ───────────────────────────────────────────────────────

describe('deriveHeroActives', () => {
  it('keeps label order, skips water, caps at the limit', () => {
    const hero = deriveHeroActives(
      ['aqua', 'niacinamide', 'glycerin', 'panthenol', 'ceramide np'],
      2,
    );
    expect(hero).toEqual(['niacinamide', 'panthenol']);
  });
  it('returns [] when no known actives are present', () => {
    expect(deriveHeroActives(['aqua', 'glycerin', 'xanthan gum'])).toEqual([]);
  });
});

// ─── deriveEyeUse (intended-use «вокруг глаз») ────────────────────────

describe('deriveEyeUse', () => {
  it('detects eye-area products across languages', () => {
    expect(deriveEyeUse('Hyaluron Eye Cream')).toBe(true);
    expect(deriveEyeUse('Contour des Yeux Gel')).toBe(true);
    expect(deriveEyeUse('Augencreme Hyaluron')).toBe(true);
    expect(deriveEyeUse('Крем для кожи вокруг глаз')).toBe(true);
    expect(deriveEyeUse('Eye Lid Balm')).toBe(true);
  });
  it('does not flag ordinary face products', () => {
    expect(deriveEyeUse('Daily Moisturizer')).toBe(false);
    expect(deriveEyeUse('Niacinamide Serum')).toBe(false);
  });
  it('does not mistake eyelash/brow for eye-area (no word boundary)', () => {
    expect(deriveEyeUse('Eyelash Growth Serum')).toBe(false);
    expect(deriveEyeUse('Eyebrow Pomade')).toBe(false);
  });
});

// ─── enrichProduct (idempotent derived fields) ───────────────────────────────

describe('enrichProduct', () => {
  const base: CompactProduct = {
    i: 'obf:x',
    b: 'Virtue',
    n: 'Recovery Conditioner',
    c: ['hair'],
    ci: ['water', 'keratin', 'panthenol'],
    tr: ['no-sls'],
    t: 1,
    img: '',
    q: 60,
    pop: 40,
    src: 'obf',
  };

  it('derives hair sub-type and hero actives', () => {
    const e = enrichProduct(base);
    expect(e.hc).toBe('conditioner');
    expect(e.hero).toEqual(['keratin', 'panthenol']);
  });

  it('is idempotent', () => {
    const once = enrichProduct(base);
    const twice = enrichProduct(once);
    expect(twice).toEqual(once);
  });

  it('never sets hc on non-hair products', () => {
    const serum = { ...base, c: ['serum'] as CompactProduct['c'], n: 'Niacinamide Serum' };
    expect(enrichProduct(serum).hc).toBeUndefined();
  });

  it('derives the eye intended-use flag and stays idempotent', () => {
    const eyeCream: CompactProduct = { ...base, c: ['cream'], n: 'Retinol Eye Cream' };
    const once = enrichProduct(eyeCream);
    expect(once.eye).toBe(1);
    expect(enrichProduct(once)).toEqual(once);
    // Обычный крем не получает флаг (не выдумываем назначение).
    expect(enrichProduct({ ...base, c: ['cream'], n: 'Daily Moisturizer' }).eye).toBeUndefined();
  });
});

// ─── repairSplitNames: обрывки названий из тегов OBF ────────────────────────

describe('repairSplitNames', () => {
  const cosing = [
    { n: 'STYRENE/ACRYLATES COPOLYMER', a: [] as string[] },
    { n: 'STYRENE', a: [] as string[] },
    { n: 'ACRYLATES COPOLYMER', a: [] as string[] },
    { n: 'BUTYROSPERMUM PARKII BUTTER', a: ['Shea Butter'] },
    { n: 'BUTTER', a: [] as string[] },
    { n: 'AQUA', a: ['Water'] },
    { n: 'GLYCERIN', a: [] as string[] },
  ];
  const index = buildInciNameIndex(cosing, []);

  it('склеивает разрезанный слэшем сополимер обратно', () => {
    expect(repairSplitNames(['styrene', 'acrylates copolymer'], index)).toEqual([
      'styrene/acrylates copolymer',
    ]);
  });

  it('не склеивает соседей, которых в COSING нет как пару', () => {
    expect(repairSplitNames(['aqua', 'glycerin'], index)).toEqual(['aqua', 'glycerin']);
  });

  it('убирает хвост-форму, но не само название', () => {
    expect(repairSplitNames(['butyrospermum parkii butter', 'butter', 'aqua'], index)).toEqual([
      'butyrospermum parkii butter',
      'aqua',
    ]);
  });

  it('одиночное слово-форму без полного названия рядом не трогает', () => {
    expect(repairSplitNames(['aqua', 'butter'], index)).toEqual(['aqua', 'butter']);
  });

  it('resolveInci отдаёт склеенный состав, не меняя полноту этикетки', () => {
    const r = resolveInci(['en:styrene', 'en:acrylates-copolymer', 'en:water'], index);
    expect(r.matched).toEqual(['styrene/acrylates copolymer', 'aqua']);
    // Полнота считается по тегам этикетки: склейка не должна её занижать.
    expect(r.total).toBe(3);
    expect(r.resolvedRaw).toBe(3);
  });
});

// ─── resolveCategoryCollisions — «шаг vs текстура» ───────────────────────────

/**
 * Категории ставятся по названию, а производитель пишет в него и формат, и
 * текстуру. Пока Match был четырьмя режимами, это было незаметно; в сценарии
 * «сначала тип средства» карточка «cream-to-foam cleanser» в выдаче «Крем» —
 * уже обещание, которое не выполнено. Названия ниже — из живого каталога.
 */
describe('resolveCategoryCollisions', () => {
  it('смываемое средство задаёт шаг против leave-on слова-текстуры', () => {
    expect(
      resolveCategoryCollisions(['cleanser', 'cream'], 'Hydrating cream-to-foam cleanser'),
    ).toEqual(['cleanser']);
    expect(
      resolveCategoryCollisions(
        ['cleanser', 'cream'],
        'Travel Size Greek Yoghurt Foaming Cream Cleanser',
      ),
    ).toEqual(['cleanser']);
    expect(resolveCategoryCollisions(['cleanser', 'serum'], 'Cleansing serum wash')).toEqual([
      'cleanser',
    ]);
  });

  it('«увлажняющий» не делает из тоника и маски крем', () => {
    expect(resolveCategoryCollisions(['cream', 'toner'], 'Nemlendirici Sprey Tonik')).toEqual([
      'toner',
    ]);
    expect(
      resolveCategoryCollisions(
        ['cream', 'mask'],
        'Ferahlatici Dengeleyici Nemlendirici Yuz Maskesi',
      ),
    ).toEqual(['mask']);
  });

  it('названное комбо остаётся двумя шагами', () => {
    expect(resolveCategoryCollisions(['cleanser', 'toner'], '2 in 1 Cleanser + Toner')).toEqual([
      'cleanser',
      'toner',
    ]);
    expect(
      resolveCategoryCollisions(['mask', 'serum'], 'Anti-Aging No Rinse 2in1 Face Serum + Mask'),
    ).toEqual(['mask', 'serum']);
    expect(
      resolveCategoryCollisions(['cleanser', 'mask'], 'Limpiador, exfoliante y mascarilla'),
    ).toEqual(['cleanser', 'mask']);
  });

  it('турецкий союз «ve» склеивает типы кожи, а не шаги ухода', () => {
    // Ложное срабатывание первой версии правила: «и» внутри «Kuru ve Hassas
    // Ciltler» (= «для сухой и чувствительной кожи») спасало крем в очищении.
    expect(
      resolveCategoryCollisions(
        ['cleanser', 'cream'],
        'Celenes By Sweden Youth Nemlendirici Cloudberry Yüz Yıkama Jeli Kuru ve Hassas Ciltler',
      ),
    ).toEqual(['cleanser']);
  });

  it('SPF не трогает: дневной крем с SPF — действительно и крем, и защита', () => {
    expect(resolveCategoryCollisions(['spf', 'cream'], 'Day Cream SPF20 Yuz Kremi')).toEqual([
      'spf',
      'cream',
    ]);
    expect(resolveCategoryCollisions(['cleanser', 'cream', 'spf'], 'Cleansing cream SPF')).toEqual([
      'cleanser',
      'spf',
    ]);
  });

  it('cream+serum не судим: это два равноправных leave-on слоя', () => {
    expect(resolveCategoryCollisions(['cream', 'serum'], 'Retinal Shot Booster krem')).toEqual([
      'cream',
      'serum',
    ]);
  });

  it('идемпотентно и без лишних копий объекта', () => {
    const once = resolveCategoryCollisions(['cleanser', 'cream'], 'Foaming Cream Cleanser');
    expect(resolveCategoryCollisions(once, 'Foaming Cream Cleanser')).toEqual(once);
    const clean = { n: 'Just A Cream', c: ['cream'] as MatchCategoryId[] };
    expect(normalizeProductCategories(clean)).toBe(clean);
    const dirty = { n: 'Foaming Cream Cleanser', c: ['cleanser', 'cream'] as MatchCategoryId[] };
    expect(normalizeProductCategories(dirty)).not.toBe(dirty);
    expect(normalizeProductCategories(dirty).c).toEqual(['cleanser']);
  });

  it('buildInciNameIndex ловит и половину составного COSING-имени (тот же закон, что в рантайм-индексе)', () => {
    const compound = '2-Aminopyridin-3-ol; 2-Amino-3-Hydroxypyridine';
    const idx = buildInciNameIndex([{ n: compound, a: [] }], []);
    expect(idx.get('2-aminopyridin-3-ol')).toBe(compound.toLowerCase());
    expect(idx.get('2-amino-3-hydroxypyridine')).toBe(compound.toLowerCase());
    // мусорные половины (описания, условия, разорванные скобки) в индекс не попадают
    const junk = buildInciNameIndex(
      [{ n: 'Myroxylon balsamum var. pereirae; extracts and distillates', a: [] }],
      [],
    );
    expect(junk.has('extracts and distillates')).toBe(false);
  });

  it('categorizeProduct применяет то же правило на выходе', () => {
    expect(categorizeProduct('Hydrating Cream to Foam Cleanser', '', [])).toEqual(['cleanser']);
  });

  it('выделяет эксфолианты в отдельную категорию exfoliant без захвата масок, пэдов, тоников и умывалок', () => {
    expect(categorizeProduct('DIVE IN Peeling Gel', '', ['face-masks'])).toEqual(['exfoliant']);
    expect(categorizeProduct('Low pH Goodnight Soft Peeling Gel', '', [])).toEqual(['exfoliant']);
    expect(categorizeProduct('AHA 30% + BHA 2% Peeling Solution', '', [])).toEqual(['exfoliant']);
    expect(categorizeProduct('Пилинг-скатка Renew glow skin peeling THE U', '', [])).toEqual([
      'exfoliant',
    ]);
    expect(categorizeProduct('Purifying Enzyme Powder Peeling', '', [])).toEqual(['exfoliant']);
    expect(
      categorizeProduct(
        '0.6% Azelaic Acid + 0.6% Malic Acid Fruit Enzyme Powder Exfoliator & Peeling',
        '',
        ['face-cleansers'],
      ),
    ).toEqual(['exfoliant']);
    expect(categorizeProduct("Gommage visage Booster d'éclat", '', [])).toEqual(['exfoliant']);

    // Негативные защиты: смежные форматы не попадают в exfoliant
    expect(categorizeProduct('Blackhead Peel-Off Nose Mask', '', [])).toEqual(['mask']);
    expect(categorizeProduct('AHA Peeling Tuchmaske', '', [])).toEqual(['mask']);
    expect(categorizeProduct('Mask micro-peeling', '', [])).toEqual(['mask']);
    expect(categorizeProduct('Anti Pickel Peeling Cleanser AHA/PHA/BHA', '', [])).toEqual([
      'cleanser',
    ]);
    expect(categorizeProduct('Revitalift 5% Pure Glycolic Acid Peeling Toner', '', [])).toEqual([
      'toner',
    ]);
    expect(categorizeProduct('Heartleaf BHA Peeling Pad', '', [])).toEqual(['pads']);
    expect(categorizeProduct('Tägliches Wasch-Peeling', '', [])).toEqual(['cleanser']);
    expect(categorizeProduct('Kopfhautpflege Peeling Tiefenreinigung', '', [])).toEqual(['hair']);
  });

  it('ловит немецкие составные слова Haar*, однословные Tonerpads/патчи и не пускает листовые/глиняные маски в cleanser', () => {
    expect(categorizeProduct('Sun Repair Haarmaske', '', [])).toEqual(['hair']);
    expect(categorizeProduct('Haarkur Feuchtigkeit', '', [])).toEqual(['hair']);
    expect(categorizeProduct('Haarserum Anti-Frizz Glatt & Glossy', '', [])).toEqual(['hair']);
    expect(categorizeProduct('Haarbalsam Winter Protect', '', [])).toEqual(['hair']);
    expect(categorizeProduct('Haarentfärbungscreme', '', [])).toEqual(['hair']);
    expect(isNonCareProduct({ b: 'Balea', n: 'Haarentfärbungscreme' })).toBe(true);

    expect(
      categorizeProduct('Balea Tonerpads Pore Refining, korean skincare', '', ['face-cleansers']),
    ).toEqual(['pads']);
    expect(categorizeProduct('DIVE IN Hydra-Glow Eye Patch', '', [])).toEqual(['pads']);
    expect(categorizeProduct('Lifting-Patches Face Stripes Elastic', '', [])).toEqual(['pads']);

    expect(resolveCategoryCollisions(['mask', 'cleanser'], 'Deep cleansing sheet mask')).toEqual([
      'mask',
    ]);
    expect(resolveCategoryCollisions(['mask', 'cleanser'], 'The Clean Beauty Clay Mask')).toEqual([
      'mask',
    ]);
  });
});
