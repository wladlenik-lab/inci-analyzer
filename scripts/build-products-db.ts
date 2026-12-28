/**
 * build-products-db.ts — compile the «Мэтч» product database.
 *
 * Inputs:
 *   data/obf-products-raw.json   (from download-obf-products.ts)
 *   data/products-seed.json      (curated Korean hits / catalog gaps)
 *   data/brand-tiers.json        (curated brand → budget tier)
 *   src/data/cosing-compiled.json        (INCI name index, comedogenic)
 *   src/data/ingredient-knowledge.json   (knowledge overlay keys, comedogenic)
 *   src/data/uvRegistry.ts               (UV filter type lookup)
 *
 * Quality gates (plan Step 0):
 *   OBF products: >=8 canonical INCI matched, has image, has brand.
 *   Seed products: >=1 canonical INCI (curated, may be single-ingredient).
 *
 * Output: src/data/products-compiled.json  (compact entries, lazy chunk)
 *
 * Run: npx tsx scripts/build-products-db.ts
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildInciNameIndex,
  canonizeObfTag,
  categorizeProduct,
  extractTraits,
  parseSpf,
  resolveInci,
  tierForBrand,
  retailersForBrand,
  computeQuality,
  computePopularity,
  enrichProduct,
  type BudgetTier,
  type CompactProduct,
  type MatchCategoryId,
  type RawProductRecord,
  type SeedProduct,
  type TraitContext,
} from '../src/services/match/productsCompile';
import { findUvFilter } from '../src/data/uvRegistry';
import { compileCuratedCatalog, resolveCatalogSources } from '../src/services/match/curatedCatalog';
import type { CuratedCatalog } from '../src/services/match/faceTypes';

export {};

interface CompactCosingEntry {
  n: string;
  a?: string[];
  d?: number | null;
}

function loadJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf-8')) as T;
}

/** Lowercase lookup key for an INCI-ish string ("Aqua (Water)" → "aqua (water)"). */
function inciKey(s: string): string {
  return s.replace(/\s+/g, ' ').trim().toLowerCase();
}

interface BrandFixFile {
  fixes: Array<{ id: string; brand: string; why: string }>;
  accepted: Array<{ id: string; brand: string; why: string }>;
  titleFixes?: Record<string, string>;
}

const OBF_DUPE_EXCLUDE_IDS = new Set([
  'obf:0772618075007',
  'obf:4005808801039',
  'obf:5025970022574',
  'obf:7509552844214',
]);

const MIXED_TITLE_TOKEN_RULES: Array<[RegExp, string]> = [
  [/\bHairlar\b/gi, 'Hair'],
  [/\bOillar\b/gi, 'Oils'],
  [/\bOils[ıi]z\b/gi, 'Oil-Free'],
  [/\bSaç Boyası\b/gi, 'Hair Dye'],
  [/\bTüy Dökücü\b/gi, 'Hair Removal'],
  [/\bYatıştırıcı\b/gi, 'Soothing'],
  [/\bCanlandırıcı\b/gi, 'Revitalizing'],
  [/\bArındırıcı\b/gi, 'Purifying'],
  [/\bNemlendirici\b/gi, 'Moisturizing'],
  [/\bTemizleyici\b/gi, 'Cleanser'],
  [/\bKöpüğü\b/gi, 'Foam'],
  [/\bŞampuan\b/gi, 'Shampoo'],
  [/\bGüneş\b/gi, 'Sun'],
  [/\bBakım\b/gi, 'Care'],
  [/\bKarşıtı\b/gi, 'Anti-'],
  [/\bKarşı\b/gi, 'Against'],
  [/\bSaç\b/gi, 'Hair'],
  [/\bAcondicionador\b/gi, 'Conditioner'],
  [/\bChamp[uú]\b/gi, 'Shampoo'],
  [/\bHidrataci[oó]n\b/gi, 'Hydration'],
];

function normalizeProductTitle(
  id: string,
  name: string,
  titleFixes?: Record<string, string>,
): string {
  const override = titleFixes?.[id];
  let out = (override ?? name).replace(/\s+/g, ' ').replace(/"$/g, '').trim();
  if (!override) {
    for (const [re, rep] of MIXED_TITLE_TOKEN_RULES) {
      out = out.replace(re, rep);
    }
    out = out.replace(/\s+/g, ' ').trim();
  }
  return out;
}

/** OBF brands field sometimes holds legal entity names — map to display names. */
const BRAND_ALIAS: Record<string, string> = {
  "l'oreal norge as": "L'Oréal Paris",
  "l'oreal norge": "L'Oréal Paris",
  "l'oreal": "L'Oréal Paris",
  "l'oréal": "L'Oréal Paris",
  'l oréal': "L'Oréal Paris",
  loreal: "L'Oréal Paris",
  'loreal paris': "L'Oréal Paris",
  "l'oreal paris": "L'Oréal Paris",
};

function normalizeBrand(raw: string): string {
  const first = raw.split(',')[0].trim();
  return BRAND_ALIAS[first.toLowerCase()] ?? first;
}

/** Fuzzy dedupe key: primary brand + name without punctuation/size suffixes. */
function dedupeKey(brand: string, name: string): string {
  const b = brand.toLowerCase().split(',')[0].trim().replace(/[^a-z0-9а-яё]+/gi, '');
  const n = name
    .toLowerCase()
    .replace(/\b\d+\s?(ml|fl\.?\s?oz|oz)\b/g, '')
    .replace(/[^a-z0-9а-яё]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${b}|${n}`;
}

/** Downscale OBF previews to keep the PWA light (400px → 200px thumbnails). */
function thumb(url: string): string {
  return url.replace(/\.\d+\.jpg$/, '.200.jpg');
}

const nameNorm = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, ' ').replace(/\s+/g, ' ').trim();

/** Index raw harvest by brand so image-less seeds can borrow a real photo. */
function buildBorrowIndex(raw: any[]): Map<string, Array<{ n: string; img: string }>> {
  const byBrand = new Map<string, Array<{ n: string; img: string }>>();
  for (const p of raw) {
    if (!p.image_url || !p.brands) continue;
    const b = p.brands.split(',')[0].trim().toLowerCase();
    const arr = byBrand.get(b) ?? [];
    arr.push({ n: nameNorm(p.product_name ?? p.generic_name ?? ''), img: p.image_url });
    byBrand.set(b, arr);
  }
  return byBrand;
}

function borrowImage(
  byBrand: Map<string, Array<{ n: string; img: string }>>,
  brand: string,
  name: string,
): string {
  const list = byBrand.get(brand.toLowerCase()) ?? [];
  const target = nameNorm(name);
  const tTokens = new Set(target.split(' ').filter((w) => w.length > 2));
  let best: { n: string; img: string } | null = null;
  let bestScore = 0;
  for (const cand of list) {
    const cTokens = cand.n.split(' ').filter((w) => w.length > 2);
    let score = 0;
    for (const t of cTokens) if (tTokens.has(t)) score++;
    if (cand.n.includes(target) || target.includes(cand.n)) score += 3;
    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }
  return best && bestScore >= 2 ? thumb(best.img) : '';
}

async function main() {
  // ── Load inputs ────────────────────────────────────────────────────────────
  const raw = loadJson<{ products: RawProductRecord[] }>(
    join('data', 'obf-products-raw.json'),
  ).products;

  // Защита от тихой потери каталога. Сырой дамп OBF НЕ коммитится
  // (data/obf-products-raw.json в .gitignore), а харвест умеет «успешно»
  // отработать в пустую: так было, когда v1-эндпоинт обрывал соединение на
  // page_size=100 и каждый запрос молча возвращал null. Сборка на таком дампе
  // оставила бы только seed-карточки, то есть стёрла бы ~1.3k карточек OBF.
  // Порог взят от фактического размера каталога в git, а не с потолка.
  const MIN_INCI_RICH_RAW = 1000;
  const inciRich = raw.filter((p) => (p.ingredients_tags?.length ?? 0) >= 8).length;
  if (inciRich < MIN_INCI_RICH_RAW) {
    throw new Error(
      `Сырой дамп OBF неполный: товаров=${raw.length}, с ≥8 тегами INCI=${inciRich} ` +
        `(нужно не меньше ${MIN_INCI_RICH_RAW}). Сборка на таком дампе стёрла бы почти весь ` +
        `каталог. Сначала перезапустите npx tsx scripts/download-obf-products.ts и убедитесь, ` +
        `что в его логе нет «fetch failed» и «+0» на каждой странице.`,
    );
  }
  console.log(
    `raw dump: products=${raw.length} inciRich=${inciRich} (порог ${MIN_INCI_RICH_RAW})`,
  );
  const seedFile = loadJson<{ products: SeedProduct[] }>(join('data', 'products-seed.json'));
  const brandFixes = loadJson<BrandFixFile>(join('data', 'brand-fixes.json'));
  const brandFixById = new Map(brandFixes.fixes.map((f) => [f.id, f.brand]));
  const tierTableRaw = loadJson<Record<string, BudgetTier | string>>(
    join('data', 'brand-tiers.json'),
  );
  const tiers: Record<string, BudgetTier> = {};
  for (const [k, v] of Object.entries(tierTableRaw)) {
    if (k.startsWith('_') || typeof v !== 'number') continue;
    tiers[k] = v as BudgetTier;
  }
  const retailers = loadJson<Record<string, string[]>>(join('data', 'retailers.json'));
  const cosing = loadJson<CompactCosingEntry[]>(join('src', 'data', 'cosing-compiled.json'));
  const knowledge = loadJson<
    Record<string, { comedogenic?: number; pregnancySafe?: boolean; bestFor?: string[] }>
  >(join('src', 'data', 'ingredient-knowledge.json'));

  // ── INCI name index + trait context ────────────────────────────────────────
  // High-frequency OBF names that are not INCI spellings (QA-driven).
  const EXTRA_ALIASES: Array<[string, string]> = [
    ['fragrance', 'parfum'],
    ['vitamin e', 'tocopherol'],
  ];
  const index = buildInciNameIndex(
    cosing.map((e) => ({ n: e.n, a: e.a })),
    Object.keys(knowledge),
    EXTRA_ALIASES,
  );

  const comedogenicMap = new Map<string, number>();
  for (const e of cosing) {
    if (typeof e.d === 'number') comedogenicMap.set(e.n.toLowerCase(), e.d);
  }
  for (const [key, k] of Object.entries(knowledge)) {
    if (typeof k.comedogenic === 'number' && !comedogenicMap.has(key)) {
      comedogenicMap.set(key, k.comedogenic);
    }
  }

  // canonical INCI name → knowledge info (pregnancy safety + concern tags).
  // Knowledge keys resolve through the same index, so "vitamin c" reaches the
  // "ascorbic acid" canonical when COSING lists it as an alias.
  interface KnowledgeInfo {
    pregnancyUnsafe: boolean;
    bestFor: string[];
  }
  const knowledgeByCanonical = new Map<string, KnowledgeInfo>();
  for (const [key, entry] of Object.entries(knowledge)) {
    const k = key.toLowerCase().trim();
    const info: KnowledgeInfo = {
      pregnancyUnsafe: entry.pregnancySafe === false,
      bestFor: Array.isArray(entry.bestFor) ? entry.bestFor : [],
    };
    const canonical = index.get(k) ?? k;
    const merge = (target: string) => {
      const prev = knowledgeByCanonical.get(target);
      if (!prev) {
        knowledgeByCanonical.set(target, info);
      } else {
        if (info.pregnancyUnsafe) prev.pregnancyUnsafe = true;
        for (const b of info.bestFor) if (!prev.bestFor.includes(b)) prev.bestFor.push(b);
      }
    };
    merge(canonical);
    if (canonical !== k) merge(k); // friendly names not resolvable to COSING
  }

  const ctx: TraitContext = {
    comedogenicOf: (name) => comedogenicMap.get(name) ?? null,
    uvTypeOf: (name) => findUvFilter(name)?.type ?? null,
  };

  // ── Compile OBF products ───────────────────────────────────────────────────
  const knowledgeFields = (inci: string[]): { p?: 1; cf?: string[] } => {
    let pregnancyUnsafe = false;
    const cfSet = new Set<string>();
    for (const n of inci) {
      const info = knowledgeByCanonical.get(n);
      if (!info) continue;
      if (info.pregnancyUnsafe) pregnancyUnsafe = true;
      for (const b of info.bestFor) cfSet.add(b);
    }
    const out: { p?: 1; cf?: string[] } = {};
    if (pregnancyUnsafe) out.p = 1;
    if (cfSet.size > 0) out.cf = [...cfSet];
    return out;
  };

  const compiled = new Map<string, CompactProduct>();
  const borrowIdx = buildBorrowIndex(raw as any[]);
  const stats = {
    raw: raw.length,
    noName: 0,
    outOfScope: 0,
    fewInci: 0,
    noImage: 0,
    noBrand: 0,
    keptObf: 0,
    keptSeed: 0,
    dupesDropped: 0,
  };

  for (const p of raw) {
    const id = `obf:${p.code}`;
    if (OBF_DUPE_EXCLUDE_IDS.has(id)) continue;
    const rawName = (p.product_name ?? p.generic_name ?? '').replace(/\s+/g, ' ').trim();
    if (!rawName) {
      stats.noName++;
      continue;
    }
    const name = normalizeProductTitle(id, rawName, brandFixes.titleFixes);
    const cats = categorizeProduct(name, p.generic_name ?? '', p.categories_tags_en ?? []);
    if (cats.length === 0) {
      stats.outOfScope++;
      continue;
    }
    const { matched, total, resolvedRaw } = resolveInci(p.ingredients_tags ?? [], index);
    if (matched.length < 8) {
      stats.fewInci++;
      continue;
    }
    if (!p.image_url) {
      stats.noImage++;
      continue;
    }
    const rawBrand = (p.brands ?? '').trim();
    if (!rawBrand) {
      stats.noBrand++;
      continue;
    }
    const brand = brandFixById.get(id) ?? normalizeBrand(rawBrand);

    const entry: CompactProduct = {
      i: id,
      b: brand,
      n: name,
      c: cats,
      ci: matched,
      tr: extractTraits(matched, ctx),
      t: tierForBrand(brand, tiers),
      img: thumb(p.image_url),
      ...knowledgeFields(matched),
      src: 'obf',
    };
    const rt = retailersForBrand(brand, retailers);
    if (rt.length > 0) entry.rt = rt;
    const tier = tierForBrand(brand, tiers);
    entry.q = computeQuality(entry.tr, entry.ci);
    entry.pop = computePopularity(entry.rt, tier, false);
    // Полнота состава: доля распознанных тегов этикетки (провенанс для честного
    // «состав может быть неполным» при переводе каталог → косметичка).
    if (total > 0) entry.cmp = Math.round((resolvedRaw / total) * 100) / 100;
    if (cats.includes('spf')) {
      const spf = parseSpf(`${p.product_name ?? ''} ${p.generic_name ?? ''}`);
      if (spf) entry.spf = spf;
    }

    const key = dedupeKey(entry.b, entry.n);
    const existing = compiled.get(key);
    if (existing) {
      // Keep the richer record: more INCI wins; image already guaranteed.
      if (entry.ci.length > existing.ci.length) compiled.set(key, entry);
      stats.dupesDropped++;
    } else {
      compiled.set(key, entry);
    }
  }
  stats.keptObf = compiled.size;

  // ── Compile seed products ──────────────────────────────────────────────────
  for (const s of seedFile.products) {
    const tags = s.inci.map((name) => `en:${name.toLowerCase().replace(/\s+/g, '-')}`);
    const { matched, total, resolvedRaw } = resolveInci(tags, index);
    // Fall back to raw lowercase for names the index doesn't know (curated anyway).
    const ci = matched.length > 0 ? matched : s.inci.map(inciKey);
    if (ci.length === 0) continue;

    const entry: CompactProduct = {
      i: `seed:${s.id}`,
      b: s.brand,
      n: s.name,
      c: s.categories,
      ci,
      tr: extractTraits(ci, ctx),
      t: s.tier ?? tierForBrand(s.brand, tiers),
      img: s.img || borrowImage(borrowIdx, s.brand, s.name),
      ...knowledgeFields(ci),
      src: 'seed',
    };
    const srt = retailersForBrand(s.brand, retailers);
    if (srt.length > 0) entry.rt = srt;
    const stier = s.tier ?? tierForBrand(s.brand, tiers);
    entry.q = computeQuality(entry.tr, entry.ci);
    entry.pop = computePopularity(entry.rt, stier, true);
    if (total > 0) entry.cmp = Math.round((resolvedRaw / total) * 100) / 100;
    if (s.categories.includes('spf')) {
      entry.spf = s.spf ?? parseSpf(s.name);
    }

    const key = dedupeKey(entry.b, entry.n);
    const existing = compiled.get(key);
    if (existing) {
      // Seed wins on equal-or-better: curated INCI order is label-accurate.
      if (!existing.img && entry.img) compiled.set(key, entry);
      else if (entry.ci.length >= existing.ci.length) compiled.set(key, entry);
      stats.dupesDropped++;
    } else {
      compiled.set(key, entry);
      stats.keptSeed++;
    }
  }

  // ── Output ─────────────────────────────────────────────────────────────────
  const products = [...compiled.values()].map(enrichProduct).sort((a, b) => {
    // Image-bearing and INCI-rich first — helps QA and any "top-N" sampling.
    const score = (p: CompactProduct) => (p.img ? 1000 : 0) + p.ci.length;
    return score(b) - score(a);
  });

  const perCategory: Record<string, number> = {};
  const perTier: Record<string, number> = { '0': 0, '1': 0, '2': 0, '3': 0 };
  let withImage = 0;
  for (const p of products) {
    for (const c of p.c) perCategory[c] = (perCategory[c] ?? 0) + 1;
    perTier[String(p.t)]++;
    if (p.img) withImage++;
  }

  const target = join('src', 'data', 'products-compiled.json');
  writeFileSync(target, JSON.stringify(products));
  const curated = resolveCatalogSources(loadJson(join('data', 'match-curated-products.json'))) as CuratedCatalog;
  writeFileSync(join('src', 'data', 'match-curated-compiled.json'), `${JSON.stringify(compileCuratedCatalog(curated, buildInciNameIndex(cosing, [], [['fragrance', 'parfum']])))}\n`);

  const sizeKb = Math.round(JSON.stringify(products).length / 1024);
  console.log('\n=== build-products-db report ===');
  console.log('stats:', stats);
  console.log('total products:', products.length);
  console.log('per category:', perCategory);
  console.log('per tier:', perTier);
  console.log('with image:', withImage);
  console.log(`output: ${target} (${sizeKb} KB)`);
}

main().catch((e) => {
  console.error('❌ build failed:', e);
  process.exit(1);
});
