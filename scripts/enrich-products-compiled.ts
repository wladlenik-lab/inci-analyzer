/**
 * enrich-products-compiled.ts — offline post-process of «Мэтч» product DB.
 *
 * WHY: data/obf-products-raw.json (the builder's raw input) is not committed,
 * so we cannot re-run build-products-db.ts to add the new derived fields. This
 * script reads the *compiled* JSON (which already carries ordered `ci`, `b`,
 * `n`, `c`) and recomputes the pure, offline-only fields via the SAME
 * `enrichProduct` used by the builder — so re-running it (or a future real
 * rebuild) yields identical output. Idempotent by construction.
 *
 * Adds: hc (hair sub-type), hero (top-positioned actives), dem + demSrc
 * (востребованность по сверяемым факторам), firstSeen (дата появления у нас —
 * только у новых карточек).
 * Repairs: обрывки INCI-имён в `ci` (см. repairSplitNames) и поле бренда там,
 * где сама запись называет марку (data/brand-fixes.json).
 * Collapses: дубли одного и того же средства (см. collapseDuplicates), отчёт —
 * data/match-dedup-report.json.
 *
 * Run: npx tsx scripts/enrich-products-compiled.ts
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyDemand,
  buildInciNameIndex,
  collapseDuplicates,
  DEMAND_QUALITY_FLOOR,
  enrichProduct,
  extractTraits,
  normalizeIngredientList,
  normalizeProductCategories,
  repairSplitNames,
  stampFirstSeen,
  type CompactProduct,
  type TraitContext,
} from '../src/services/match/productsCompile';
import { cleanProductTitle, realBrand } from '../src/services/match/productTitle';
import { findUvFilter } from '../src/data/uvRegistry';
import { analyzeProductLocally } from '../src/services/localAnalysisService';
import { matchProductType } from '../src/services/match/routineBuilder';
import type { UserProfile } from '../src/types';

export {};

const NEUTRAL_PROFILE: UserProfile = {
  skinType: 'normal',
  sensitivity: 'low',
  concerns: [],
  allergies: [],
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'light',
};

/**
 * Compute catalog `q` (0..100) using the exact same local analyzer pipeline that
 * runs when a user opens a card («Разобрать»). Guarantees Math.round(q / 10)
 * matches the analyzer's 0..10 overallScore so catalog badges never contradict
 * full INCI analysis (e.g. a 7/10 cleanser showing a red INCI 41 badge).
 */
async function computeAnalyzerAlignedQuality(p: CompactProduct): Promise<number> {
  const rawInci = (p.face?.rawInci?.length ? p.face.rawInci : p.ci).join(', ');
  if (!rawInci) return 0;
  const mappedType = matchProductType(p);
  const res = await analyzeProductLocally(rawInci, mappedType, mappedType, NEUTRAL_PROFILE, p.n);
  let score100 = res.overallScore * 10;
  if (Array.isArray(res.scoreParts) && res.scoreParts.length > 0) {
    const preRounding = res.scoreParts
      .filter((r) => r.id !== 'rounding')
      .reduce((sum, r) => sum + Math.round(r.points * 10), 0);
    const clamped = Math.max(0, Math.min(100, preRounding));
    if (Math.round(clamped / 10) === res.overallScore) {
      score100 = clamped;
    }
  }
  return score100;
}

/** data/brand-fixes.json: ручные правки бренда, заголовков и принятые наблюдения. */
interface BrandFixFile {
  fixes: Array<{ id: string; brand: string; why: string }>;
  accepted: Array<{ id: string; brand: string; why: string }>;
  titleFixes?: Record<string, string>;
}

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
  brand: string,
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
  return cleanProductTitle(out, brand);
}

/** Те же алиасы, что в build-products-db.ts: расхождение дало бы разный результат
 *  у этого скрипта и у будущей пересборки каталога. */
const EXTRA_ALIASES: Array<[string, string]> = [
  ['fragrance', 'parfum'],
  ['vitamin e', 'tocopherol'],
];

/**
 * Targeted post-repair for non-adjacent or tail-dropped OBF split tokens:
 *  1) Bare `styrene` (never a standalone cosmetic ingredient): rejoin with a
 *     non-adjacent `acrylates copolymer` (or `vp copolymer`) into the verified
 *     CosIng copolymer name, or replace an orphaned `styrene` token whose
 *     `/acrylates copolymer` tail was dropped by OBF.
 *  2) Stray bare `phenol` emitted when OBF splits the IUPAC name of an
 *     authorized UV filter already present in the same list (e.g.
 *     `...oxy)phenol) / bemotrizinol` in Cosmica Kids Active Sun Spray SPF30).
 */
function repairBrokenObfTokens(names: string[], index: Map<string, string>): string[] {
  const base = repairSplitNames(names, index);
  const hasStyrene = base.some((n) => n.toLowerCase() === 'styrene');
  const hasPhenol = base.some((n) => n.toLowerCase() === 'phenol');
  if (!hasStyrene && !hasPhenol) return base;

  const canonicalStyreneAcrylates =
    index.get('styrene/acrylates copolymer') ?? 'styrene/acrylates copolymer';
  const canonicalStyreneVp = index.get('styrene/vp copolymer') ?? 'styrene/vp copolymer';

  let out = [...base];
  if (hasStyrene) {
    const lower = out.map((n) => n.toLowerCase());
    const alreadyHasCopolymer = lower.some((n) => /styrene\/(?:acrylates|vp)\s+copolymer/.test(n));
    const acrylatesIdx = lower.indexOf('acrylates copolymer');
    const vpIdx = lower.indexOf('vp copolymer');

    if (alreadyHasCopolymer) {
      out = out.filter((n) => n.toLowerCase() !== 'styrene');
    } else if (acrylatesIdx >= 0) {
      out[acrylatesIdx] = canonicalStyreneAcrylates;
      out = out.filter((n) => n.toLowerCase() !== 'styrene');
    } else if (vpIdx >= 0) {
      out[vpIdx] = canonicalStyreneVp;
      out = out.filter((n) => n.toLowerCase() !== 'styrene');
    } else {
      out = out.map((n) => (n.toLowerCase() === 'styrene' ? canonicalStyreneAcrylates : n));
    }
  }

  if (hasPhenol) {
    const hasPhenolIupacFilter = out.some(
      (n) =>
        n.toLowerCase() !== 'phenol' &&
        /(?:oxy\)phenol|bemotrizinol|ethylhexyloxyphenol|tetramethylbutylphenol)/i.test(n),
    );
    if (hasPhenolIupacFilter) {
      out = out.filter((n) => n.toLowerCase() !== 'phenol');
    }
  }

  return out;
}

async function main() {
  const target = join('src', 'data', 'products-compiled.json');
  const products = JSON.parse(readFileSync(target, 'utf-8')) as CompactProduct[];
  const photoSnapshot = new Map(
    products.map((p) => [p.i, { img: p.img, imgs: p.imgs ? [...p.imgs] : undefined }]),
  );
  // ── Починка имён ──────────────────────────────────────────────────────────
  // OBF отдаёт «Styrene/Acrylates Copolymer» двумя тегами, а полное название
  // масла — парой «butyrospermum parkii butter» + «butter». В составе карточки
  // это выглядело как отдельные «ингредиенты» (стирол, сливочное масло) и
  // сдвигало позиции для оценки концентраций. Склеиваем/убираем только то, что
  // подтверждает индекс COSING, — ничего не выдумываем.
  const cosing = JSON.parse(
    readFileSync(join('src', 'data', 'cosing-compiled.json'), 'utf-8'),
  ) as Array<{ n: string; a?: string[] }>;
  const knowledge = JSON.parse(
    readFileSync(join('src', 'data', 'ingredient-knowledge.json'), 'utf-8'),
  ) as Record<string, { comedogenic?: number | null }>;
  const knowledgeByLower = new Map<string, { comedogenic?: number | null }>(
    Object.entries(knowledge).map(([k, v]) => [k.toLowerCase(), v]),
  );
  const traitCtx: TraitContext = {
    comedogenicOf: (name) => knowledgeByLower.get(name.toLowerCase())?.comedogenic ?? null,
    uvTypeOf: (name) => {
      const f = findUvFilter(name);
      if (!f) return null;
      return f.type === 'mineral' ? 'mineral' : 'chemical';
    },
  };
  const index = buildInciNameIndex(cosing, Object.keys(knowledge), EXTRA_ALIASES);

  let repairedCards = 0;
  let removedTokens = 0;
  const withRepair = products.map((p) => {
    const cleaned = normalizeProductCategories(normalizeIngredientList(p));
    const ci = repairBrokenObfTokens(cleaned.ci, index);
    if (ci.length === p.ci.length && ci.every((n, i) => n === p.ci[i]) && cleaned.c === p.c) {
      return p;
    }
    if (ci.length !== cleaned.ci.length) {
      repairedCards++;
      removedTokens += cleaned.ci.length - ci.length;
    }
    return { ...cleaned, ci };
  });

  const enriched = withRepair.map(enrichProduct);

  // ── Бренд ──────────────────────────────────────────────────────────────────
  // OBF кладёт в поле бренда то название товара, то целое предложение
  // («Lacto Calamine is sold by Piramal Pharma Ltd.», «Serum aktywne do twarzy
  // C.B3»). Для человека это марка в подписи карточки, а поиск по марке такую
  // карточку не находит. Правится ТОЛЬКО то, что утверждает сама запись: список
  // с основанием — data/brand-fixes.json. Автоматической нормализации здесь нет
  // намеренно (решение проекта: не выдумывать бренд из текста наугад).
  const brandFixes = JSON.parse(
    readFileSync(join('data', 'brand-fixes.json'), 'utf-8'),
  ) as BrandFixFile;
  const fixById = new Map(brandFixes.fixes.map((f) => [f.id, f]));
  let brandsFixed = 0;
  let titlesFixed = 0;
  const withBrands = enriched.map((p) => {
    const fix = fixById.get(p.i);
    const nextBrand = fix ? fix.brand : realBrand(p.b, p.n);
    const nextName = normalizeProductTitle(p.i, p.n, nextBrand, brandFixes.titleFixes);
    if (nextBrand !== p.b) brandsFixed++;
    if (nextName !== p.n) titlesFixed++;
    if (nextBrand === p.b && nextName === p.n) return p;
    return { ...p, b: nextBrand, n: nextName };
  });
  // Правка бренда или названия меняет и всё, что из них выведено (класс цены,
  // страна, теги, подтип волос, SPF), поэтому изменённые карточки проходят
  // enrichProduct ещё раз.
  const reEnriched = withBrands.map((p, idx) =>
    p !== enriched[idx] ? enrichProduct(normalizeProductCategories(p)) : p,
  );

  // ── Дубли ─────────────────────────────────────────────────────────────────
  // Одна банка под двумя штрихкодами и в двух написаниях выглядит как два
  // разных средства, а в выдаче — как «мы больше ничего не нашли». Оставленную
  // карточку выбирает duplicateWorth, поэтому в отчёт попадает и id, и name.
  const curatedIds = new Set<string>(
    (
      JSON.parse(
        readFileSync(join('src', 'data', 'match-curated-compiled.json'), 'utf-8'),
      ) as CompactProduct[]
    ).map((p) => p.i),
  );
  const dedup = collapseDuplicates(reEnriched, curatedIds);

  // ── Новизна ───────────────────────────────────────────────────────────────
  // Дата ставится только тому, чего в предыдущем файле не было. Прежним
  // карточкам «сегодня» писать нельзя: сортировка «по новизне» стала бы
  // трюком, а не информацией.
  const previousIds = new Set(products.map((p) => p.i));
  const stamped = stampFirstSeen(
    dedup.products,
    previousIds,
    new Date().toISOString().slice(0, 10),
  );

  // ── Трейты (tr) + оценка формулы (q) ─────────────────────────────────────
  // Пересчитываем `tr` из актуального extractTraits (с расширенным списком
  // эфирных масел и скобочных форм) и синхронизируем `q` (0..100) с боевым
  // анализатором (analyzeProductLocally), чтобы бейдж INCI на карточке
  // совпадал с вердиктом при нажатии «Разобрать».
  let traitsUpdated = 0;
  let scoresUpdated = 0;
  const rescored: CompactProduct[] = [];
  for (const p of stamped.products) {
    const nextTr = extractTraits(p.ci, traitCtx);
    const trChanged =
      nextTr.length !== (p.tr?.length ?? 0) || nextTr.some((v, idx) => v !== p.tr?.[idx]);
    if (trChanged) traitsUpdated++;

    const nextQ = await computeAnalyzerAlignedQuality(p);
    if (nextQ !== p.q) scoresUpdated++;

    rescored.push({ ...p, tr: nextTr, q: nextQ });
  }

  // ── Востребованность ─────────────────────────────────────────────────────
  const observedPath = join('data', 'product-engagement-scores.json');
  const observed = existsSync(observedPath)
    ? (JSON.parse(readFileSync(observedPath, 'utf-8')) as Record<string, { score: number }>)
    : undefined;
  const final = applyDemand(rescored, DEMAND_QUALITY_FLOOR, observed);

  const hcCounts: Record<string, number> = {};
  let withHero = 0;
  const demHist = new Map<number, number>();
  for (const p of final) {
    if (p.hc) hcCounts[p.hc] = (hcCounts[p.hc] ?? 0) + 1;
    if (p.hero && p.hero.length > 0) withHero++;
    const bucket = Math.floor((p.dem ?? 0) / 10) * 10;
    demHist.set(bucket, (demHist.get(bucket) ?? 0) + 1);
  }
  // Гейт честности: если два значения `dem` держат больше 40% каталога,
  // сортировка по востребованности снова стала «по id» — ровно та болезнь,
  // из-за которой пользователь видел один и тот же список.
  const dominant = [...demHist.entries()].sort((a, b) => b[1] - a[1])[0];
  const share = dominant ? dominant[1] / final.length : 0;

  // Фото дубля уходит вместе с дублем, только если у оставшейся карточки есть своё.
  const gone = new Set(dedup.collapsed.map(({ dropped }) => dropped));
  const survivors = new Map(final.map((p) => [p.i, p]));
  for (const { kept, dropped } of dedup.collapsed) {
    if (photoSnapshot.get(dropped)?.img && !survivors.get(kept)?.img) {
      throw new Error(`Дубль ${dropped} с фото уступил карточке ${kept} без фото`);
    }
  }
  const expected = products.filter((p) => !gone.has(p.i));
  const imgBefore = expected.filter((p) => Boolean(p.img)).length;
  const imgsBefore = expected.filter((p) => Boolean(p.imgs && p.imgs.length > 0)).length;
  const totalImgsBefore = expected.reduce((sum, p) => sum + (p.imgs?.length ?? 0), 0);

  const imgAfter = final.filter((p) => Boolean(p.img)).length;
  const imgsAfter = final.filter((p) => Boolean(p.imgs && p.imgs.length > 0)).length;
  const totalImgsAfter = final.reduce((sum, p) => sum + (p.imgs?.length ?? 0), 0);
  if (imgAfter !== imgBefore || imgsAfter !== imgsBefore || totalImgsAfter !== totalImgsBefore) {
    throw new Error(
      `Studio photo count mismatch! before=(img:${imgBefore}, imgs:${imgsBefore}, total:${totalImgsBefore}) after=(img:${imgAfter}, imgs:${imgsAfter}, total:${totalImgsAfter})`,
    );
  }
  for (const p of final) {
    const prev = photoSnapshot.get(p.i);
    if (prev && (prev.img !== p.img || JSON.stringify(prev.imgs) !== JSON.stringify(p.imgs))) {
      throw new Error(`Studio photo URL changed for ${p.i}!`);
    }
  }

  writeFileSync(target, JSON.stringify(final));
  if (dedup.collapsed.length > 0) {
    writeFileSync(
      join('data', 'match-dedup-report.json'),
      `${JSON.stringify({ generatedBy: 'scripts/enrich-products-compiled.ts', collapsed: dedup.collapsed }, null, 2)}\n`,
    );
    // Ссылки и сохранённые средства со старым кодом продолжают открываться.
    const aliasPath = join('src', 'data', 'product-aliases.json');
    const aliases: Record<string, string> = existsSync(aliasPath)
      ? JSON.parse(readFileSync(aliasPath, 'utf-8'))
      : {};
    for (const { kept, dropped } of dedup.collapsed) {
      aliases[dropped] = kept;
      for (const old of Object.keys(aliases)) if (aliases[old] === dropped) aliases[old] = kept;
    }
    writeFileSync(aliasPath, `${JSON.stringify(aliases, null, 1)}\n`);
  }

  const sizeKb = Math.round(JSON.stringify(final).length / 1024);
  console.log('=== enrich-products-compiled report ===');
  console.log(`total products: ${final.length} (before dedup ${products.length})`);
  console.log(
    `studio photos preserved: img=${imgAfter}/${imgBefore}, imgsCards=${imgsAfter}/${imgsBefore}, totalImgs=${totalImgsAfter}/${totalImgsBefore}`,
  );
  console.log(`INCI names repaired: cards=${repairedCards} removedTokens=${removedTokens}`);
  console.log(`traits recomputed: updated=${traitsUpdated}/${final.length}`);
  console.log(`analyzer-aligned q recomputed: updated=${scoresUpdated}/${final.length}`);
  console.log(`duplicates collapsed: ${dedup.collapsed.length}`);
  console.log(`brands fixed from data/brand-fixes.json: ${brandsFixed}`);
  console.log(`titles normalized/translated: ${titlesFixed}`);
  console.log(`firstSeen stamped for new cards: ${stamped.added}`);
  console.log('hair sub-types:', JSON.stringify(hcCounts));
  console.log('products with hero actives:', withHero);
  console.log(
    `demand buckets: ${JSON.stringify(Object.fromEntries([...demHist].sort((a, b) => a[0] - b[0])))} `,
  );
  console.log(
    `demand dominant bucket ${dominant?.[0] ?? '-'} holds ${(share * 100).toFixed(1)}% ${share > 0.4 ? '— FAIL: сортировка по востребованности вырождается' : ''}`,
  );
  console.log(`output: ${target} (${sizeKb} KB)`);
  if (share > 0.4) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
