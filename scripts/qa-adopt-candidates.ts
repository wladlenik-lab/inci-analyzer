/**
 * Перенос принятых кандидатов в корпус (этап P2: тонкие классы формул).
 *
 * На вход — отчёты `qa-find-candidates.ts --json=...`: пары находок, которые
 * уже прошли тот же гейт, что и весь провенанс кампании (составы с двух
 * независимых доменов, containment ≥0.90 и overlap ≥0.70). На выход — записи в
 * `qa/corpus/extra.json` с полем `thinClass`: оно и объясняет, зачем средство
 * в корпусе, и заставляет генератор включить его сверх квот.
 *
 * Скрипт не ищет ничего сам и ничего не «исправляет»: форма INCI берётся из
 * принятых проб, категории выводятся из названия, а повторный запуск идемпотентен
 * (существующие id не дублируются).
 *
 * Запуск:
 *   npx tsx scripts/qa-adopt-candidates.ts [--from=a.json,b.json] [--dry-run]
 */

import { existsSync, readFileSync } from 'fs';
import { writeFile } from 'fs/promises';
import path from 'path';

interface CandidatePair {
  query: string;
  name: string;
  inci: string;
  urls: Array<{ url: string; host: string; kind: string }>;
  containment: number;
  overlap: number;
  tokens: number;
  ean: string | null;
}

interface ExtraEntry {
  id: string;
  brand: string;
  brandGroup: string;
  name: string;
  categoryId: string;
  inci: string;
  sources: Array<{ url: string; kind: string; accessedAt: string; note?: string }>;
  status: string;
  barcode?: string;
  thinClass?: string;
}

const EXTRA = path.resolve('qa/corpus/extra.json');
const ACCESSED = '2026-10-25';

/**
 * Кураторские правки к_automaticески выведенным полям. Бренд и форма выпуска
 * выводятся из названия находки, и база (INCIDecoder, Open Beauty Facts) пишет
 * их как угодно: «Nivea Sun», «facetheory Bakuchiol». Здесь — как средство
 * называется на упаковке, потому что бренд входит в квоту корпуса.
 */
const CURATED: Record<string, Partial<ExtraEntry>> = {
  'eucerin-dermopure-cleansing-gel': {
    brand: 'Eucerin',
    name: 'DermoPure Cleansing Gel',
    categoryId: 'cleanser',
    thinClass:
      'смываемая форма с салициловой кислотой: порог раздражителя для rinse-off обязан быть мягче, чем для leave-on',
  },
  'bioderma-photoderm-spray-spf50': {
    brand: 'Bioderma',
    brandGroup: 'pharmacy',
    name: 'Photoderm Spray SPF50+',
    categoryId: 'spf',
    thinClass:
      'наноматериал в UV-фильтре: MBBT в форме [Nano] — ограничение формы, а не «запрещённое вещество»',
  },
  'bioderma-photoderm-invisible-spray-spf30': {
    brand: 'Bioderma',
    brandGroup: 'pharmacy',
    name: 'Photoderm Invisible Spray SPF30',
    categoryId: 'spf',
    thinClass:
      'органические фильтры без nano-формы: тот же класс санскрина обязан получить сопоставимый разбор',
  },
  'facetheory-bakuchiol-firming-daily-moisturizer-unscented': {
    brand: 'Facetheory',
    name: 'Bakuchiol Firming Daily Moisturizer (unscented)',
    categoryId: 'cream',
    thinClass:
      'растительная альтернатива ретинолу: бакучиол не должен попадать в стоп-лист ретиноидов при беременности',
  },
  'nivea-sun-protect-moisture-lotion-spf30': {
    brand: 'Nivea',
    brandGroup: 'mass',
    name: 'Sun Protect & Moisture Lotion SPF30',
    categoryId: 'spf',
    thinClass:
      'масс-маркет с EAN: Titanium Dioxide (Nano) + перечень аллергенов — и форма, и маркировка должны сойтись',
  },
  'the-ordinary-caffeine-solution-5-egcg': {
    brand: 'The Ordinary',
    name: 'Caffeine Solution 5% + EGCG',
    categoryId: 'serum',
    thinClass:
      'кофеин 5% в названии и в списке: раскрытая доза обязана дойти до разбора, а не утонуть в оценке по позиции',
  },
  'the-ordinary-glycolic-acid-7-toning-solution': {
    brand: 'The Ordinary',
    name: 'Glycolic Acid 7% Toning Solution',
    categoryId: 'toner',
    thinClass:
      'кислота 7% в тонере: pH-зона гликолевой кислоты против раскрытой дозы и против статуса leave-on',
  },
  'the-ordinary-retinol-1-in-squalane': {
    brand: 'The Ordinary',
    name: 'Retinol 1% In Squalane',
    categoryId: 'retinol',
    thinClass:
      'доза принадлежит ретинолу, а не сквалану-растворителю: тот же корень, что у D-29, на другой редакции',
  },
  'the-ordinary-lactic-acid-10-ha': {
    brand: 'The Ordinary',
    name: 'Lactic Acid 10% + Ha',
    categoryId: 'serum',
    thinClass:
      'AHA-класс и конкретная кислота: молочная 10% заявлена именем актива, доза обязана дойти до разбора',
  },
  'the-inkey-list-retinol': {
    brand: 'The Inkey List',
    name: 'Retinol',
    categoryId: 'retinol',
    thinClass:
      'ретиноид в оставляемой сыворотке: pregnancyCheck обязан остаться «стоп», а доза — не выдуманной (бренд её не публикует)',
  },
  'benton-snail-bee-high-content-essence': {
    brand: 'Benton',
    name: 'Snail Bee High Content Essence',
    categoryId: 'essence',
    thinClass:
      'улиточный фильтрат + пчедный яд: редкие биодобавки не должны резолвиться в «неизвестно» и тянуть тип вниз',
  },
};

/**
 * Отклонённое вручную: дубли уже существующих карточек и находки, где второй
 * домен подтверждает чужой продукт.
 */
const REJECTED: Record<string, string> = {
  'nivea-sun-nivea-protect-moisture-sun-lotion-spf50':
    'тот же EAN, что у SPF30: подтверждение с чужой страницы',
  'bioderma-sensibio-h2o-micellar-water': 'дубль sensibio-h2o, который в корпусе с первой волны',
};

/**
 * Классы формул для записей, которые уже были в пуле корпуса (два независимых
 * домена подтверждены на этапе O-09), но не попали в выборку из-за квот. Имя
 * записи → что она закрепляет. Пустой список = режим только «принятые пары».
 */
const POOL_CLASSES: Record<string, string> = {
  'cerave-hydrating-mineral-sunscreen-spf50':
    'минеральный санскрин: оксид цинка + диоксид титана без nano-аннотации — форма не запрещена, и балл не должен её штрафовать',
  'nivea-nivea-verzachtende-tonic':
    'оставляемая форма с четырьмя маркируемыми аллергенами: порог 0,001% leave-on',
  'cosrx-hydrium-triple-hyaluronic-moisturizing-cleanser':
    'смываемое очищение с калиевым мылом: тот же аллергенный набор, но rinse-off — реакция обязана быть мягче',
  'la-roche-posay-toleriane-hydrating-gentle-face-cleanser':
    'очищение без отдушки с ниацинамидом и керамидами: оси барьера против «очищения»',
  'neutrogena-ultra-gentle-daily-cleanser':
    'смываемая база с центеллой: ось успокоения не должна пропадать из-за формы',
  'bioderma-bioderma-atoderm-intensive-balm':
    'плотный бальзам с минеральными фильтрами-красителями: CI-имена не должны становиться «запрещённым веществом»',
  'vichy-puret-thermale-mineral-micellar-water-for-sensit':
    'мицеллярная вода с солью и полимерами: очищающая ось против «увлажнения» на смываемой форме',
};

/** Класс формулы по названию/составу — то, что карточка приходит закреплять. */
const CLASS_RULES: Array<{ re: RegExp; category: string; label: string }> = [
  {
    re: /nano|\[nano\]/i,
    category: 'spf',
    label: 'наноматериал в форме UV-фильтра: обычный сополимер не запрещён, форма [Nano] — ограничение',
  },
  { re: /spray|sun|spf|soleil|photoderm/i, category: 'spf', label: 'санскрин: фильтры и заявленный SPF должны сойтись с составом' },
  { re: /bakuchiol|retinal|retinol/i, category: 'serum', label: 'ретиноид и растительная альтернатива: pregnancyCheck различает их' },
  { re: /shampoo|wash/i, category: 'shampoo', label: 'смываемая форма с аллергенами: порог 0.001% против rinse-off' },
  { re: /conditioner|masque|mask/i, category: 'conditioner', label: 'кондиционер/маска: смываемый уход с остаточными активами' },
  { re: /micellar|cleanser/i, category: 'cleanser', label: 'смываемое очищение с аллергенами на пороге маркировки' },
  { re: /toner/i, category: 'toner', label: 'тонер: pH-зона активов против заявления бренда' },
  { re: /moistur|cream|balm|lotion/i, category: 'cream', label: 'оставляемая форма с аллергенами: порог 0.001% leave-on' },
  { re: /serum|essence/i, category: 'serum', label: 'сыворотка с раскрытыми активами' },
];

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9а-я]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function brandOf(name: string): string {
  const head = name.split(/\s{2,}|—/)[0]?.trim() ?? name;
  const words = head.split(/\s+/).slice(0, 2).join(' ');
  return words || head.slice(0, 24);
}

function classify(pair: CandidatePair): { category: string; label: string } {
  for (const rule of CLASS_RULES) {
    if (rule.re.test(pair.name) || rule.re.test(pair.inci)) {
      return { category: rule.category, label: rule.label };
    }
  }
  return { category: 'cream', label: 'тонкая форма состава, закреплена регрессией' };
}

/** Одна пара на средство: берём согласие с наибольшим overlap. */
function bestPerName(pairs: CandidatePair[]): CandidatePair[] {
  const byName = new Map<string, CandidatePair>();
  for (const pair of pairs) {
    const key = pair.name.toLowerCase().replace(/[^a-z0-9]+/g, '');
    const current = byName.get(key);
    if (!current || pair.overlap > current.overlap) byName.set(key, pair);
  }
  return [...byName.values()];
}

/**
 * Копия записи из пула корпуса в extra.json с меткой тонкого класса. Пул уже
 * прошёл двухдоменную сверку (это его статус verified), но в выборку не попал
 * из-за квот — здесь он получает свою причину участия.
 */
async function adoptFromPool(existing: ExtraEntry[]): Promise<ExtraEntry[]> {
  const files = [
    'qa/corpus/verified-bulk.json',
    'qa/corpus/verified-qa-all.json',
    'qa/corpus/extra.json',
  ];
  const known = new Set(existing.map((entry) => entry.id));
  const taken: ExtraEntry[] = [];
  for (const [id, label] of Object.entries(POOL_CLASSES)) {
    if (known.has(id)) {
      const already = existing.find((entry) => entry.id === id);
      if (already && !already.thinClass) {
        already.thinClass = label;
        console.log(`~ ${id}: метка класса добавлена в существующую запись`);
      } else {
        console.log(`· ${id}: уже в extra.json`);
      }
      continue;
    }
    let found: ExtraEntry | undefined;
    for (const file of files) {
      const json = JSON.parse(readFileSync(path.resolve(file), 'utf8')) as { entries?: ExtraEntry[] };
      found = (json.entries ?? []).find((entry) => entry.id === id);
      if (found) break;
    }
    if (!found) {
      console.log(`✗ ${id}: в пуле не найден`);
      continue;
    }
    const hosts = new Set(
      (found.sources ?? [])
        .filter((source) => source.kind !== 'project')
        .map((source) => {
          try {
            return new URL(source.url).hostname;
          } catch {
            return source.url;
          }
        }),
    );
    if (hosts.size < 2) {
      console.log(`✗ ${id}: в пуле только ${hosts.size} домен — в корпус без второго источника не идём`);
      continue;
    }
    taken.push({ ...found, brandGroup: found.brandGroup || 'gap', thinClass: label });
    known.add(id);
    console.log(`+ ${id} [${found.categoryId}] :: ${found.brand} — ${found.name} (${[...hosts].join(', ')})`);
  }
  return taken;
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  const fromArg = (process.argv.find((arg) => arg.startsWith('--from=')) ?? '').slice('--from='.length);
  const files = (fromArg || 'qa/corpus/candidates-thin.json,qa/corpus/candidates-thin2.json')
    .split(',')
    .map((file) => file.trim())
    .filter(Boolean);

  const pairs: CandidatePair[] = [];
  for (const file of files) {
    const full = path.resolve(file);
    if (!existsSync(full)) {
      console.log(`· ${file}: нет такого отчёта, пропускаю`);
      continue;
    }
    const json = JSON.parse(readFileSync(full, 'utf8')) as { accepted?: CandidatePair[] };
    pairs.push(...(json.accepted ?? []));
  }

  const corpus = JSON.parse(readFileSync(EXTRA, 'utf8')) as { entries: ExtraEntry[] };
  const existing = new Set(corpus.entries.map((entry) => entry.id));
  const added: ExtraEntry[] = [];

  for (const pair of bestPerName(pairs)) {
    const brand = brandOf(pair.name);
    const name = pair.name.replace(brand, '').replace(/^[\s—-]+/, '').trim() || pair.name;
    const id = `${slug(brand)}-${slug(name)}`;
    if (existing.has(id)) {
      console.log(`· ${id}: уже в корпусе`);
      continue;
    }
    const { category, label } = classify(pair);
    const kinds = new Set(pair.urls.map((url) => url.kind));
    const draft: ExtraEntry = {
      id,
      brand,
      brandGroup: 'gap',
      name: name.length > 4 ? name : pair.name,
      categoryId: category,
      inci: pair.inci,
      sources: pair.urls.map((entry) => ({
        url: entry.url,
        kind: entry.kind,
        accessedAt: ACCESSED,
        note: `подтверждено вторым доменом: containment ${pair.containment}%, overlap ${pair.overlap}%`,
      })),
      status: 'verified',
      ...(pair.ean ? { barcode: pair.ean } : {}),
      thinClass: `${label}; сводка источников ${[...kinds].join(' + ')}`,
    };
    const rejected = REJECTED[id];
    if (rejected) {
      console.log(`✗ ${id}: отклонено вручную — ${rejected}`);
      continue;
    }
    // Кураторское поле важнее автоматического: бренд берётся с упаковки, а не
    // из заголовка базы ингредиентов.
    const entry: ExtraEntry = { ...draft, ...(CURATED[id] ?? {}) };
    added.push(entry);
    existing.add(id);
  }

  for (const entry of added) {
    console.log(`+ ${entry.id} [${entry.categoryId}] :: ${entry.brand} — ${entry.name}`);
  }
  if (process.argv.includes('--pool')) {
    added.push(...(await adoptFromPool([...corpus.entries, ...added])));
  }
  console.log(`\nновых записей: ${added.length}${dryRun ? ' (dry-run, файл не изменён)' : ''}`);
  if (dryRun || added.length === 0) return;

  await writeFile(
    EXTRA,
    `${JSON.stringify({ ...corpus, entries: [...corpus.entries, ...added] }, null, 2)}\n`,
    'utf8',
  );
  console.log(`дополнен ${EXTRA}: всего записей ${corpus.entries.length + added.length}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
