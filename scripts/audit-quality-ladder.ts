/**
 * «Тест на паршивость»: берёт РЕАЛЬНЫЕ средства каждой категории в трёх
 * уровнях качества и проверяет, ловит ли анализатор разницу в ту же сторону.
 *
 * Почему так, а не «на глаз»:
 *  • составы не выдумываются — они берутся из каталога (1411 реальных карточек
 *    Open Beauty Facts + курированная семка), то есть это настоящие этикетки;
 *  • уровни качества назначает НЕ автор теста, а `computeQuality` —traits-оценка
 *    формулы (отдушка/спирт/комедогенность/риск по EU-реестрам), независимая от
 *    скорингового движка разбора. Верхний, средний и нижний процентили берутся
 *    механически: ничего не «подбирается под результат»;
 *  • мусорные и не-косметические строки каталога отфильтровываются теми же
 *    функциями, которые использует сам «Мэтч» (isNonCareProduct,
 *    isDecorativeCosmetic, isHairDyeProduct, isFragranceProduct), — заодно это
 *    проверка, что эти фильтры не протекают.
 *
 * Считается ли нарушение порядка: если разрыв меньше MIN_GAP баллов, это
 * «неразличимо», а не «наоборот»; нам интересен именно ОБРАТНЫЙ порядок —
 * плохое средство получило балл выше хорошего.
 *
 * Запуск: npx tsx scripts/audit-quality-ladder.ts
 */
import { readFileSync } from 'node:fs';
import { analyzeProductWithRouter } from '../src/services/ProductAnalyzerRouter';
import type { Subcategory, UserProfile } from '../src/types';
import {
  computeQuality,
  isDecorativeCosmetic,
  isFragranceProduct,
  isHairDyeProduct,
  isNonCareProduct,
  type CompactProduct,
  type HairSubCategory,
} from '../src/services/match/productsCompile';

const profile = {
  skinType: 'combination',
  concerns: [],
  pregnancy: false,
  strictMode: false,
  sensitivity: 'medium',
  language: 'ru',
  hairType: 'wavy',
  curlType: '2b',
  scalpType: 'normal',
  hairThickness: 'medium',
  colorTreated: false,
  hairConcerns: [],
} as unknown as UserProfile;

const HAIR_SUB_TO_TYPE: Record<HairSubCategory, string> = {
  shampoo: 'shampoo',
  conditioner: 'conditioner',
  hair_mask: 'hair_mask',
  hair_oil: 'hair_oil',
  hair_serum: 'hair_serum',
  leave_in: 'leave_in',
  scalp: 'scalp_care',
  styling: 'styling',
};

/** Категория каталога → тип анализатора (для лицевых — она же). */
const FACE_CATEGORIES = ['cream', 'serum', 'toner', 'cleanser', 'mask', 'spf', 'pads'];
const MIN_INCI = 6;
/**
 * Разрыв меньше этих баллов считается «неразличимо», а не ошибкой порядка.
 * Шкала overallScore — 0…10, поэтому порог должен быть в её масштабе: шестёрка
 * на десятке недостижима, и первая версия аудита рапортовала «нарушений нет»,
 * хотя лучший и худший продукт в creams отличались на 3 балла в обратную
 * сторону. Один балл — это 10% шкалы, ровно то «едва различимо», что видно глаз.
 */
const MIN_GAP = 1;

interface Row {
  key: string;
  brand: string;
  name: string;
  categoryId: string;
  typeId: string;
  inci: string[];
  quality: number;
}

const catalog = JSON.parse(
  readFileSync('src/data/products-compiled.json', 'utf8'),
) as CompactProduct[];

const rows: Row[] = [];
const dropped = { nonCare: 0, decorative: 0, dye: 0, fragrance: 0, short: 0 };

for (const p of catalog) {
  const probe = { b: p.b, n: p.n, c: p.c, ci: p.ci };
  if (isNonCareProduct(probe as never)) {
    dropped.nonCare++;
    continue;
  }
  if (isDecorativeCosmetic(probe as never)) {
    dropped.decorative++;
    continue;
  }
  if (isHairDyeProduct(probe as never)) {
    dropped.dye++;
    continue;
  }
  if (isFragranceProduct(probe as never)) {
    dropped.fragrance++;
    continue;
  }
  if (!p.ci || p.ci.length < MIN_INCI) {
    dropped.short++;
    continue;
  }

  const isHair = p.c.includes('hair');
  if (!isHair && !FACE_CATEGORIES.includes(p.c[0])) continue;

  const typeId = isHair ? (p.hc ? HAIR_SUB_TO_TYPE[p.hc] : 'other') : p.c[0];
  // Считаем quality сами: в каталоге есть `q`, но он мог устареть относительно
  // текущей функции — нам важна актуальная формула качества.
  rows.push({
    key: p.i,
    brand: p.b,
    name: p.n,
    categoryId: isHair ? `hair:${p.hc ?? 'other'}` : p.c[0],
    typeId,
    inci: p.ci,
    quality: computeQuality(p.tr ?? [], p.ci),
  });
}

/** Механический отбор трёх уровней: максимальный, медианный и минимальный q. */
function ladder(items: Row[]): { top: Row; mid: Row; bad: Row } | null {
  if (items.length < 3) return null;
  const sorted = [...items].sort((a, b) => b.quality - a.quality || a.key.localeCompare(b.key));
  const top = sorted[0];
  const bad = sorted[sorted.length - 1];
  const mid = sorted[Math.floor(sorted.length / 2)];
  if (top.quality === bad.quality) return null; // категория без реального разброса
  return { top, mid, bad };
}

const byCategory = new Map<string, Row[]>();
for (const r of rows) {
  if (!byCategory.has(r.categoryId)) byCategory.set(r.categoryId, []);
  byCategory.get(r.categoryId)!.push(r);
}

interface Scored {
  score: number;
  verdict: string;
}

interface Tier {
  label: string;
  row: Row;
  out: Scored;
}

async function run(row: Row): Promise<Scored> {
  const sub = {
    id: row.typeId,
    title: row.name,
    type: 'face',
    icon: '',
    description: '',
  } as unknown as Subcategory;
  const res = await analyzeProductWithRouter({
    rawComposition: row.inci.join(', '),
    productType: sub,
    profile,
    productName: `${row.brand} ${row.name}`,
  });
  return {
    score: Math.round((res.overallScore ?? 0) * 10) / 10,
    verdict: res.algorithmVerdict ?? '',
  };
}

console.log(
  `Каталог: ${catalog.length} карточек → пригодно ${rows.length} ` +
    `(отброшено: не-уход ${dropped.nonCare}, декоративная ${dropped.decorative}, ` +
    `краска ${dropped.dye}, парфюм ${dropped.fragrance}, короткий INCI ${dropped.short})`,
);

const results: { cat: string; tiers: { label: string; row: Row; out: Scored }[]; flipped: string[] }[] = [];
/** Согласованность пар: (более качественное) > (менее качественное). */
const tally = { concordant: 0, discordant: 0, tied: 0 };

for (const [cat, items] of [...byCategory.entries()].sort((a, b) => b[1].length - a[1].length)) {
  const pick = ladder(items);
  if (!pick) {
    console.log(`\n── ${cat}: разброса качества нет (${items.length} шт.) — пропуск`);
    continue;
  }
  const tiers: Tier[] = [
    { label: 'ЛУЧШЕЕ', row: pick.top, out: { score: 0, verdict: '' } },
    { label: 'СРЕДНЕЕ', row: pick.mid, out: { score: 0, verdict: '' } },
    { label: 'ХУДШЕЕ', row: pick.bad, out: { score: 0, verdict: '' } },
  ];
  for (const t of tiers) t.out = await run(t.row);

  const flipped: string[] = [];
  const pairs: Array<[number, number, string]> = [
    [tiers[0].out.score, tiers[1].out.score, 'лучшее vs среднее'],
    [tiers[0].out.score, tiers[2].out.score, 'лучшее vs худшее'],
    [tiers[1].out.score, tiers[2].out.score, 'среднее vs худшее'],
  ];
  for (const [better, worse, label] of pairs) {
    if (worse - better >= MIN_GAP) {
      flipped.push(`${label}: ${worse} против ${better}`);
      tally.discordant++;
    } else if (better - worse >= MIN_GAP) {
      tally.concordant++;
    } else {
      tally.tied++;
    }
  }

  console.log(`\n── ${cat} (n=${items.length}, качество ${pick.bad.quality}→${pick.top.quality})`);
  for (const t of tiers) {
    console.log(
      `   ${t.label.padEnd(7)} q=${String(t.row.quality).padStart(3)} → балл ${String(t.out.score).padStart(5)}  ` +
        `${t.out.verdict.padEnd(22)} ${(t.row.brand + ' ' + t.row.name).slice(0, 58)}`,
    );
  }
  if (flipped.length) console.log(`   ⚠ ПОРЯДОК НАРУШЕН: ${flipped.join(', ')}`);
  results.push({ cat, tiers, flipped });
}

const broken = results.filter((r) => r.flipped.length > 0);
console.log('\n════════ ИТОГО ════════');
console.log(`категорий проверено: ${results.length}`);
console.log(`пар сравнения: ${tally.concordant + tally.discordant + tally.tied} ` +
  `(согласовано ${tally.concordant}, неразличимо ${tally.tied}, НАРУШЕНО ${tally.discordant})`);
console.log(`категорий с нарушенным порядком качества: ${broken.length}`);
for (const b of broken) {
  console.log(
    `  ${b.cat}: лучшее ${b.tiers[0].out.score} vs худшее ${b.tiers[2].out.score}`,
  );
  for (const f of b.flipped) console.log(`    └─ ${f}`);
  console.log(`    лучшее: ${b.tiers[0].row.brand} ${b.tiers[0].row.name}`);
  console.log(`    худшее: ${b.tiers[2].row.brand} ${b.tiers[2].row.name}`);
  console.log(`    INCI худшего (первые 8): ${b.tiers[2].row.inci.slice(0, 8).join(', ')}`);
}
