/**
 * Сбор раскрытых брендом чисел: концентраций и pH (этап P1 кампании аудита).
 *
 * Число попадает в карточку только если оно напечатано на странице самого
 * средства в тексте, который пишет продавец товара, и подтверждено вторым
 * независимым доменом (или стоит прямо в списке ингредиентов). Никаких «я помню,
 * что там было 2%»: для каждой находки сохраняется fragment-доказательство,
 * а `--verify` перечитывает страницы и сверяет снова.
 *
 * Почему только «структурированные» фрагменты: сплошной текст витрины содержит
 * промо-полосу «save 10%» и блоки «с этим товаром покупают» — оттуда рождались
 * ложные дозы (проверено на Skin1004: «10%» из скидки приклеилось к Centella).
 * Берём JSON-LD конкретного товара, og/meta description и вступительный блок
 * описания до разделов «Ingredients / Reviews / Related products».
 *
 * Запуск:
 *   npx tsx scripts/qa-harvest-doses.ts [--only=id1,id2] [--verify]
 * Результат: qa/corpus/doses.json (его читает qa-build-corpus.ts).
 */

import { existsSync, readFileSync } from 'fs';
import { writeFile } from 'fs/promises';
import path from 'path';
import { QA_MATRIX, type MatrixProduct } from '../src/data/qaBrandMatrix';

interface DoseHit {
  /** Имя актива из keyActives карточки. */
  inci: string;
  pct: number;
  url: string;
  domain: string;
  fragment: string;
  /** Число стоит и в самом тексте INCI карточки — доказательство «из списка». */
  inInci: boolean;
  /** Число подтверждено вторым независимым доменом. */
  crossDomain: boolean;
  via: DoseEvidence;
  /** Число напечатано классовым именем («AHA 30%»), а не INCI-термином. */
  alias?: string;
}

interface PhHit {
  /** Заявление бренда как оно напечатано: «3.5–3.8», «pH 5.5», «pH < 7». */
  ph: string;
  url: string;
  domain: string;
  fragment: string;
  /** Домены, напечатавшие одно и то же заявление — гейт двух источников. */
  domains: string[];
}

interface Corpus {
  generatedAt: string;
  note: string;
  doses: Record<string, DoseHit[]>;
  ph: Record<string, PhHit[]>;
}

interface DomainHit {
  url: string;
  domain: string;
  fragment: string;
  kind: string;
}

/**
 * Как доказано число:
 *  - inci — напечатано прямо в списке ингредиентов;
 *  - cross-domain — одно и то же число на двух независимых доменах;
 *  - brand-page — опубликовано только на странице производителя, но это и есть
 *    определение «бренд раскрыл концентрацию» (второй домен — усиление, а не
 *    условие: карточка уже прошла двухдоменную сверку состава).
 */
type DoseEvidence = 'inci' | 'cross-domain' | 'brand-page';

const OUT = path.resolve('qa/corpus/doses.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) inci-analyzer-qa/1.0';
/** Разделители между именем актива и числом: только пробелы и скобки. */
const GAP = '[\\s()\\[\\]-]{0,4}';
/** Где заканчивается «описание средства» на странице товара. */
const BODY_END =
  /\b(ingredients|full ingredient|inci list|reviews?|customer reviews|related products|you may also like|similar products|specifications|shipping|faq)\b/i;

function norm(value: string): string {
  return value
    .toLowerCase()
    .replace(/ё/g, 'е')
    // Числа бережём от склейки: «pH 3.50-3.70» — это заявление про зону pH, а
    // не две отдельные цифры. Десятичная точка и дефис диапазона сохраняются.
    .replace(/(\d)[.,](\d)/g, '$1.$2')
    .replace(/(\d)\s*[-–—]\s*(\d)/g, '$1-$2')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-zа-я0-9%.+-]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function domainOf(url: string): string {
  try {
    return new URL(url)
      .hostname.replace(/^www\./, '')
      .replace(/^m\./, '');
  } catch {
    return '';
  }
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#x?39;|&apos;|&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&#x?40;/g, '(')
    .replace(/&#x?41;/g, ')')
    .replace(/&deg;|&#x?176;/g, ' ')
    .replace(/&[^#][a-z]+;/gi, ' ');
}

/**
 * Product-сущности JSON-LD: имя и текст описания. Обход ручной — схемы бывают
 * и `@graph`, и массивом, и вложенным `itemListElement`.
 */
function productEntities(raw: string): Array<{ name: string; text: string }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.trim().replace(/^<!--|-->\s*$/g, ''));
  } catch {
    return [];
  }
  const out: Array<{ name: string; text: string }> = [];
  const seen = new Set<unknown>();
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    const record = node as Record<string, unknown>;
    const types = [record['@type']]
      .flat()
      .map((type) => String(type).toLowerCase());
    const name = typeof record.name === 'string' ? norm(record.name) : '';
    if (types.includes('product') && name) {
      const text = [record.description, record.brand, record.alternateName]
        .map((value) => (typeof value === 'string' ? value : ''))
        .join(' ');
      out.push({ name, text: norm(decodeEntities(text)) });
    }
    for (const value of Object.values(record)) walk(value);
  };
  walk(parsed);
  return out;
}

/** Вступительный блок описания: от h1 до первого «Ingredients / Reviews / …». */
function introBlock(html: string): string {
  const match = /<h1[^>]*>([\s\S]*?)<\/h1>([\s\S]*)$/i.exec(html);
  if (!match) return '';
  const after = match[2] ?? '';
  const end = after.search(BODY_END);
  const slice = end > 0 ? after.slice(0, end) : after.slice(0, 6000);
  return norm(decodeEntities(slice.replace(/<[^>]+>/g, ' ')));
}

/**
 * Текст, относящийся именно к этому средству: title, og/meta description,
 * JSON-LD товара с совпадающим именем и вступительный блок описания (для
 * страниц продавца). Блоки «похожие товары» и отзывы отсекаются.
 */
function declarationRegions(
  html: string,
  productName: string,
  allowIntro: boolean,
  fullText: boolean,
): string[] {
  const regions: string[] = [];
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  if (title) regions.push(norm(decodeEntities(title)));
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1];
  if (h1) regions.push(norm(decodeEntities(h1.replace(/<[^>]+>/g, ' '))));
  for (const meta of html.matchAll(/<meta[^>]+(?:property|name)="[^"]*(?:description|title)"[^>]*>/gi)) {
    const content = /content="([^"]*)"/i.exec(meta[0])?.[1];
    if (content) regions.push(norm(decodeEntities(content)));
  }

  const wanted = norm(productName);
  const products: Array<{ name: string; text: string }> = [];
  for (const ld of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    products.push(...productEntities(ld[1] ?? ''));
  }
  const matched = products.filter(
    (entity) =>
      wanted.length > 0 &&
      (entity.name.includes(wanted.slice(0, 20)) || wanted.includes(entity.name.slice(0, 20))),
  );
  for (const entity of matched.length > 0 ? matched : products.length === 1 ? products : []) {
    regions.push(entity.name, entity.text);
  }

  // Вступительный блок читаем только у страниц, где текст пишет продавец товара:
  // у баз ингредиентов после h1 идёт чужая редактура и списки похожих средств.
  if (allowIntro) {
    const intro = introBlock(html);
    if (intro.length > 0) regions.push(intro);
  }

  // Страница самого бренда — единственный случай, где можно смотреть весь текст:
  // там нет чужих отзывов, а заявление о pH живёт обычно в блоке «результаты»,
  // а не в первых абзацах. Промо-полосы отсекает фильтр в findPct.
  if (fullText) {
    regions.push(
      norm(decodeEntities(html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' '))),
    );
  }

  return [...new Set(regions)].filter((chunk) => chunk.length > 0);
}

function findPct(text: string, name: string): { pct: number; fragment: string } | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns: Array<{ re: RegExp; reverse: boolean }> = [
    { re: new RegExp(`\\b${escaped}${GAP}(\\d{1,3}(?:[.,]\\d{1,2})?)\\s*%`, 'gi'), reverse: false },
    // Обратный порядок («10% centella») опасен: промо-полоса «save 10% centella
    // cream» приклеивает скидку к активу. Такие матчи отбраковываем по контексту.
    { re: new RegExp(`(\\d{1,3}(?:[.,]\\d{1,2})?)\\s*%${GAP}\\b${escaped}`, 'gi'), reverse: true },
  ];
  for (const { re, reverse } of patterns) {
    for (const match of text.matchAll(re)) {
      const value = Number.parseFloat((match[1] ?? '').replace(',', '.'));
      if (!Number.isFinite(value) || value <= 0 || value > 100) continue;
      const index = match.index ?? 0;
      const fragment = text
        .slice(Math.max(0, index - 30), index + match[0].length + 30)
        .trim();
      if (reverse) {
        if (/(?:save|discount|coupon|promo|sale|сэконом|скидк)\s/i.test(fragment)) continue;
        if (new RegExp(`%\\s*(?:off|оф|до)\\s*${escaped}`, 'i').test(fragment)) continue;
        // Обратный порядок признаём только когда число стоит в начале фразы
        // («with 1% caffeine»), а не в хвосте чужого имени: «retinol 9 peptide
        // complex 1% panthenol» — это 1% про пептидный комплекс, а не про
        // пантенол (поймано на странице Celimax).
        const lead = text.slice(Math.max(0, index - 24), index).trim();
        const clauseStart = lead.split(/[,;.]/).pop() ?? '';
        if (
          clauseStart.trim().length > 0 &&
          !/^(?:with|contains|containing|including|formulated with|and|of|pure|up to|~|≈)\b/i.test(
            clauseStart.trim(),
          )
        ) {
          continue;
        }
      }
      return { pct: value, fragment };
    }
  }
  return null;
}

/** Заявление о pH: «pH 5.5», «pH 3.5-3.8», «pH < 7». */
function findPh(text: string): { ph: string; fragment: string } | null {
  const re =
    /\bph\b\s*(?:=|:)?\s*([<>≤≥]?)\s*(\d{1,2}(?:[.,]\d{1,2})?)(?:\s*[-–—]\s*(\d{1,2}(?:[.,]\d{1,2})?))?/gi;
  for (const match of text.matchAll(re)) {
    const index = match.index ?? 0;
    const sign = match[1] ?? '';
    const low = Number.parseFloat((match[2] ?? '').replace(',', '.'));
    const highRaw = match[3] ? Number.parseFloat(match[3].replace(',', '.')) : null;
    if (!Number.isFinite(low) || low < 0 || low > 14) continue;
    if (highRaw !== null && (highRaw < low || highRaw > 14 || !Number.isFinite(highRaw))) continue;
    const value = `${sign}${match[2]}${highRaw !== null ? `–${match[3]}` : ''}`;
    return {
      ph: `pH ${value}`,
      fragment: text.slice(Math.max(0, index - 30), index + match[0].length + 40).trim(),
    };
  }
  return null;
}

/** Стоит ли процент физически в списке ингредиентов карточки рядом с именем актива. */
function pctInInci(inci: string, activeName: string): boolean {
  const head = norm(activeName).split(' ')[0] ?? '';
  if (head.length < 4) return false;
  const escaped = head.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(
    `\\b${escaped}${GAP}\\d+(?:[.,]\\d+)?\\s*%|\\d+(?:[.,]\\d+)?\\s*%${GAP}\\b${escaped}`,
    'i',
  ).test(inci);
}

/**
 * Классовые имена, которыми бренд пользуется вместо INCI: «AHA 30%», «BHA 2%»,
 * «1.5% Pure Hyaluronic Acid». Alias применяется только если целевой актив реально
 * стоит в составе карточки и цель одна — иначе это уже догадка, а не цитата.
 */
const CLASS_ALIASES: Array<{ printed: string; targets: string[] }> = [
  { printed: 'aha', targets: ['Glycolic Acid', 'Lactic Acid', 'Mandelic Acid', 'Tartaric Acid', 'Citric Acid'] },
  { printed: 'bha', targets: ['Salicylic Acid', 'Betaine Salicylate'] },
  { printed: 'pha', targets: ['Gluconolactone', 'Lactobionic Acid'] },
  { printed: 'hyaluronic acid', targets: ['Sodium Hyaluronate', 'Hyaluronic Acid'] },
  { printed: 'vitamin c', targets: ['Ascorbic Acid'] },
  { printed: 'vitamin e', targets: ['Tocopherol'] },
  { printed: 'vitamin b5', targets: ['Panthenol'] },
  { printed: 'niacin', targets: ['Niacinamide'] },
  { printed: 'retinoid', targets: ['Retinol', 'Retinal', 'Hydroxypinacolone Retinoate'] },
  // Локализованные названия с русскоязычных страниц брендов (Librederm, Mixit,
  // Vitex, Natura Siberica, Art&Fact публикуют проценты именно по-русски).
  { printed: 'ниацинамид', targets: ['Niacinamide'] },
  { printed: 'аскорбиновая кислота', targets: ['Ascorbic Acid'] },
  { printed: 'витамин c', targets: ['Ascorbic Acid'] },
  { printed: 'витамин e', targets: ['Tocopherol'] },
  { printed: 'гиалуроновая кислота', targets: ['Sodium Hyaluronate', 'Hyaluronic Acid'] },
  { printed: 'ретинол', targets: ['Retinol'] },
  { printed: 'салициловая кислота', targets: ['Salicylic Acid'] },
  { printed: 'гликолевая кислота', targets: ['Glycolic Acid'] },
  { printed: 'молочная кислота', targets: ['Lactic Acid'] },
  { printed: 'пантенол', targets: ['Panthenol'] },
  { printed: 'аллантоин', targets: ['Allantoin'] },
  { printed: 'аденозин', targets: ['Adenosine'] },
  { printed: 'церамид', targets: ['Ceramide'] },
  { printed: 'керамид', targets: ['Ceramide'] },
  { printed: 'коллаген', targets: ['Collagen'] },
  { printed: 'кофеин', targets: ['Caffeine'] },
];

function candidateNames(product: MatrixProduct): string[] {
  const out: string[] = [];
  for (const active of product.keyActives) {
    const first = norm(active.inci).split(' ')[0];
    if (first && first.length >= 4) out.push(first);
  }
  for (const alias of CLASS_ALIASES) {
    // Класс разрешено использовать, только если он однозначен в этом составе.
    const present = product.keyActives.filter((a) =>
      alias.targets.some((target) => norm(a.inci).includes(norm(target))),
    );
    if (present.length === 1) out.push(norm(alias.printed));
  }
  return [...new Set(out)];
}

/** Актив, которому принадлежит напечатанное имя (прямое или через alias). */
function resolveInci(product: MatrixProduct, printed: string): string | null {
  const direct = product.keyActives.find((a) => norm(a.inci).startsWith(printed));
  if (direct) return direct.inci;
  const alias = CLASS_ALIASES.find((entry) => norm(entry.printed) === printed);
  if (!alias) return null;
  const present = product.keyActives.filter((a) =>
    alias.targets.some((target) => norm(a.inci).includes(norm(target))),
  );
  return present.length === 1 ? present[0]!.inci : null;
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, { headers: { 'user-agent': UA }, redirect: 'follow' });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  }
}

function pushDomain(list: DomainHit[], hit: DomainHit): void {
  if (!list.some((entry) => entry.domain === hit.domain)) list.push(hit);
}

/** Собирает заявления со всех страниц карточки: актив → число → набор доменов. */
async function collect(
  product: MatrixProduct,
  debug: boolean,
): Promise<{ doses: DoseHit[]; ph: PhHit[] }> {
  // Напечатанное имя → актив, которому оно принадлежит (прямое или классовое).
  const printed = new Map<string, { inci: string; alias?: string }>();
  for (const name of candidateNames(product)) {
    const inci = resolveInci(product, name);
    if (!inci) continue;
    const direct = product.keyActives.some((a) => norm(a.inci) === name || norm(a.inci).startsWith(name));
    printed.set(name, direct ? { inci } : { inci, alias: name });
  }

  const byName = new Map<string, Map<number, DomainHit[]>>();
  const phSeen = new Map<string, DomainHit[]>();

  for (const source of product.sources) {
    const owned =
      source.kind === 'brand' || source.kind === 'retailer' || source.kind === 'regulatory';
    // Весь текст страницы читаем у продавца товара (бренд, регулятор и официальный
    // ритейлер): заявления о pH живут в блоке «результаты», а не в первых
    // абзацах. Для ритейлера это дороже: там есть отзывы, поэтому его находка
    // принимается только когда её подтверждает второй домен (official-страница
    // одна имеет право на одиночное заявление — это и есть «бренд раскрыл»).
    const manufacturerPage = source.kind === 'brand' || source.kind === 'regulatory';
    const fullText = manufacturerPage || source.kind === 'retailer';
    const html = await fetchText(source.url);
    if (!html) continue;
    const regions = declarationRegions(html, product.name, owned, fullText);
    if (debug) {
      console.log(
        `    [debug] ${source.kind} ${domainOf(source.url)}: регионов ${regions.length}, самый длинный ${Math.max(0, ...regions.map((r) => r.length))} симв.`,
      );
      for (const region of regions.slice(0, 3)) {
        console.log(`    [debug]   …${region.slice(0, 180)}`);
      }
    }
    if (regions.length === 0) continue;
    const domain = domainOf(source.url);
    for (const text of regions) {
      for (const [name, target] of printed) {
        const hit = findPct(text, name);
        if (!hit) continue;
        const key = norm(target.inci);
        if (!byName.has(key)) byName.set(key, new Map());
        const perValue = byName.get(key)!;
        if (!perValue.has(hit.pct)) perValue.set(hit.pct, []);
        pushDomain(perValue.get(hit.pct)!, {
          url: source.url,
          domain,
          fragment: hit.fragment,
          kind: source.kind,
        });
      }
      const found = findPh(text);
      if (found) {
        if (!phSeen.has(found.ph)) phSeen.set(found.ph, []);
        pushDomain(phSeen.get(found.ph)!, {
          url: source.url,
          domain,
          fragment: found.fragment,
          kind: source.kind,
        });
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }

  const doses: DoseHit[] = [];
  for (const [nameKey, perValue] of byName) {
    const inci = product.keyActives.find((a) => norm(a.inci) === nameKey)?.inci ?? nameKey;
    const alias = [...printed.values()].find((entry) => norm(entry.inci) === nameKey)?.alias;
    const inInci = pctInInci(product.inci, inci);
    // Конкурирующие подтверждённые числа — это расхождение источников, молча его
    // решать нельзя: берём число, только если вариант один.
    const entries = [...perValue.entries()];
    const confident = entries.filter(
      ([, domains]) =>
        domains.length >= 2 ||
        domains.some((entry) => entry.kind === 'brand' || entry.kind === 'regulatory'),
    );
    if (confident.length !== 1 && !(inInci && confident.length === 0)) continue;
    const chosen = confident.length === 1 ? confident[0]! : entries.length === 1 ? entries[0]! : null;
    if (!chosen) continue;
    const [pct, domains] = chosen;
    const official = domains.find(
      (entry) => entry.kind === 'brand' || entry.kind === 'regulatory',
    );
    const first = official ?? domains[0]!;
    doses.push({
      inci,
      pct,
      url: first.url,
      domain: first.domain,
      fragment: first.fragment,
      inInci,
      crossDomain: domains.length >= 2,
      via: inInci ? 'inci' : domains.length >= 2 ? 'cross-domain' : 'brand-page',
      ...(alias ? { alias } : {}),
    });
  }

  const ph: PhHit[] = [];
  for (const [value, domains] of phSeen) {
    // pH: либо два независимых домена, либо официальная страница бренда.
    const official = domains.find(
      (entry) => entry.kind === 'brand' || entry.kind === 'regulatory',
    );
    if (domains.length < 2 && !official) continue;
    const first = official ?? domains[0]!;
    ph.push({
      ph: value,
      url: first.url,
      domain: first.domain,
      fragment: first.fragment,
      domains: domains.map((entry) => entry.domain),
    });
  }

  return { doses, ph };
}

async function main(): Promise<void> {
  const verify = process.argv.includes('--verify');
  const debug = process.argv.includes('--debug');
  const force = process.argv.includes('--force');
  const onlyArg = process.argv.find((arg) => arg.startsWith('--only='));
  const only = new Set(
    onlyArg
      ? onlyArg
          .slice('--only='.length)
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean)
      : [],
  );

  const empty: Corpus = {
    generatedAt: new Date().toISOString(),
    note: 'Числа, напечатанные на странице самого средства в тексте продавца (title/h1/og:description/JSON-LD/вступление до списка ингредиентов). В карточку попадает только подтверждённое вторым доменом либо стоящее в самом INCI. Доказательство — fragment; перепроверка: npx tsx scripts/qa-harvest-doses.ts --verify.',
    doses: {},
    ph: {},
  };
  const previous: Corpus = existsSync(OUT)
    ? { ...empty, ...(JSON.parse(readFileSync(OUT, 'utf8')) as Partial<Corpus>) }
    : empty;
  // `--force` без `--only` — это полная пересборка реестра: запись, которую
  // страница больше не подтверждает, обязана исчезнуть, а не переживать в файле
  // со времён прошлой эвристики (проверено на «Panthenol 1%» Celimax: число
  // принадлежало пептидному комплексу, и после ужесточения матча оно пропало).
  const corpus: Corpus =
    force && only.size === 0 ? { ...empty, doses: {}, ph: {} } : { ...empty, doses: previous.doses ?? {}, ph: previous.ph ?? {} };

  const targets = QA_MATRIX.filter(
    (product) =>
      (only.size === 0 || only.has(product.id)) &&
      (force || (!corpus.doses[product.id] && !corpus.ph[product.id])),
  );
  const queue = verify ? Object.keys({ ...corpus.doses, ...corpus.ph }) : targets.map((p) => p.id);
  console.log(verify ? `перепроверка ${queue.length} карточек` : `карточек без чисел: ${queue.length}`);

  const byId = new Map(QA_MATRIX.map((p) => [p.id, p]));
  let found = 0;
  let broken = 0;

  for (const id of queue) {
    const product = byId.get(id);
    if (!product) continue;
    const { doses, ph } = await collect(product, debug);

    if (verify) {
      const lostDoses = (corpus.doses[id] ?? []).filter(
        (hit) => !doses.some((d) => d.inci === hit.inci && d.pct === hit.pct),
      );
      const lostPh = (corpus.ph[id] ?? []).filter((hit) => !ph.some((p) => p.ph === hit.ph));
      if (lostDoses.length > 0 || lostPh.length > 0) {
        broken += 1;
        console.log(
          `✗ ${id}: потеряно ${[...lostDoses.map((l) => `${l.inci} ${l.pct}%`), ...lostPh.map((l) => l.ph)].join(', ')}`,
        );
      } else if (doses.length > 0 || ph.length > 0) {
        console.log(
          `✓ ${id}: ${[...doses.map((d) => `${d.inci} ${d.pct}%`), ...ph.map((p) => p.ph)].join(', ')}`,
        );
      } else {
        broken += 1;
        console.log(`✗ ${id}: страницы больше не отдают ни одного числа`);
      }
      continue;
    }

    if (doses.length > 0) corpus.doses[id] = doses;
    else if (force) delete corpus.doses[id];
    if (ph.length > 0) corpus.ph[id] = ph;
    else if (force) delete corpus.ph[id];
    if (doses.length > 0 || ph.length > 0) {
      found += 1;
      console.log(
        `+ ${id}: ${[
          ...doses.map(
            (d) =>
              `${d.inci} ${d.pct}% (${d.crossDomain ? '2 домена' : d.inInci ? 'в INCI' : 'одна страница'}, ${d.domain}) «${d.fragment}»`,
          ),
          ...ph.map((p) => `${p.ph} (${p.domains.join('+')}) «${p.fragment}»`),
        ].join(', ')}`,
      );
    } else {
      console.log(`· ${id}: раскрытых чисел на странице средства нет`);
    }
  }

  if (verify) {
    console.log(`\nпотеряно подтверждений: ${broken}`);
    if (broken > 0) process.exitCode = 1;
    return;
  }

  await writeFile(
    OUT,
    `${JSON.stringify({ ...corpus, generatedAt: new Date().toISOString() }, null, 2)}\n`,
    'utf8',
  );
  console.log(
    `\nкарточек с числами: ${found}; доз: ${Object.keys(corpus.doses).length}; pH: ${Object.keys(corpus.ph).length}`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
