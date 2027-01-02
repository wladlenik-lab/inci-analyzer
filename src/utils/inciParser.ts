import { normalizeIngredientName } from '../data/ingestRegistry';

/**
 * Extract declared concentration from a raw INCI token.
 * Handles: "Niacinamide 10%", "=10%", "10000ppm", "770,000ppm", "(5%)", "Citric Acid = 10000ppm"
 * Returns empty string if no concentration found.
 */
export function extractConcentration(raw: string): string {
  const s = raw.trim();

  // 1. Match PPM: 10000ppm, 770,000ppm, 10000 ppm
  // Looking for number + ppm (optional space, optional parens)
  const ppmMatch = s.match(/(\d[\d,.]*)\s*ppm\b/i);
  if (ppmMatch) {
    const val = parseFloat(ppmMatch[1].replace(/,/g, ''));
    if (!Number.isNaN(val)) return `${val}ppm`;
  }

  // 2. Match Percent: 10%, 10.5%
  const pctMatch = s.match(/(\d[\d,.]*)\s*%/);
  if (pctMatch) {
    const val = parseFloat(pctMatch[1].replace(/,/g, '.'));
    if (!Number.isNaN(val)) return `${val}%`;
  }

  return '';
}

/**
 * Convert declared concentration string to estimated percentage.
 * "10%" → 10, "10000ppm" → 1, "500ppm" → 0.05
 * Returns null if not parseable.
 */
export function parseDeclaredConcentration(declared: string): number | null {
  if (!declared) return null;
  const s = declared.trim().toLowerCase();
  if (s.endsWith('%')) {
    const val = parseFloat(s.replace('%', '').replace(/,/g, '.'));
    return Number.isNaN(val) ? null : val;
  }
  if (s.endsWith('ppm')) {
    const val = parseFloat(s.replace('ppm', '').replace(/,/g, ''));
    return Number.isNaN(val) ? null : val / 10000; // 10000 ppm = 1%
  }
  return null;
}

/**
 * Проценты, которые бренд вынес в НАЗВАНИЕ средства: «Niacinamide 10% + Zinc 1%»,
 * «Retinol 0.3%», «Caffeine Solution 5% + EGCG».
 *
 * В самом списке INCI процентов не бывает (номенклатура их не допускает), а
 * `extractConcentration` видит только тот редкий случай, когда человек вставил
 * «Niacinamide 10%» руками. Без этого заявления с этикетки не участвовали в
 * оценке, и позиционная эвристика превращала заявленные 10% ниацинамида в
 * «~22.5% — выше комфортного порога» (проклик 15.10.2026): самое грубое
 * утверждение экрана строилось на догадке, а не на факте с упаковки.
 *
 * Правило намеренно осторожное: ищем «<первое слово INCI-имени> … <число>%» или
 * «<число>% … <первое слово>» и не берём короткие имена (< 4 букв) — «B5» или
 * «Zn» породили бы ложные матчи. «Vitamin C 15%» к ascorbic acid не
 * привязывается вовсе: разные имена, угадывать нечем.
 */
export function declaredFromProductName(
  productName: string,
  ingredientName: string,
): number | null {
  if (!productName || !ingredientName) return null;
  const label = productName.toLowerCase();
  const first = ingredientName
    .toLowerCase()
    .trim()
    .split(/[\s(,;/]+/)[0];
  if (first.length < 4) return null;

  const escaped = first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // «Retinol 0.5% in Squalane» — это про ретинол, а не про сквалан: обратный
  // порядок («число% … имя») признаём только впритык, иначе число из конца
  // названия приклеивается к первому попавшемуся ингредиенту списка (дефект
  // D-29: The Ordinary Squalane получал «заявленные» 0,5% и 100%). Прямой
  // порядок («Niacinamide 10%») допускает связочные слова («Solution», «Serum»),
  // но не перепрыгивает через чужой процент и через разделители перечисления.
  const pct = String.raw`\d{1,3}(?:[.,]\d{1,2})?\s*%`;
  const patterns = [
    new RegExp(`\\b${escaped}\\b[^%,;.]{0,24}?(${pct})`),
    new RegExp(`(${pct})[\\s()\\[\\]–—-]{0,4}\\b${escaped}\\b`),
  ];

  for (const re of patterns) {
    const m = label.match(re);
    if (!m) continue;
    const value = parseDeclaredConcentration(m[1]);
    // Берём только реальный процент актива: число без «%» (SPF 50, «No. 5»,
    // «7 дней») матчем не считается, поэтому и диапазон 0–100, и обязательный знак %.
    if (value !== null && value > 0 && value <= 100) return value;
  }
  return null;
}

/**
 * Normalise a single raw INCI token:
 * - Strip trailing dots ("Alcohol Denat." → "Alcohol Denat")
 * - Strip parenthetical synonyms ("Water (Aqua)" → "Water")
 * - Strip percentage suffixes ("Glycerin 5%" → "Glycerin")
 * - Resolve slash-aliases ("Aqua/Water/Eau" → "Aqua")
 */
function normalizeToken(raw: string): string {
  // Use the canonical registry logic for name normalization
  return normalizeIngredientName(raw);
}

/**
 * Extract a clean INCI ingredient list from raw OCR text.
 * Handles common label formats, delimiters, and noise.
 */
export function extractInciList(rawOcrText: string): string[] {
  if (!rawOcrText || rawOcrText.trim().length === 0) return [];

  // 1. Try to find the "Ingredients" block
  const markers = [
    /ingredients[:\s]*\n?/i,
    /inci[:\s]*\n?/i,
    /состав[:\s]*\n?/i,
    /ingredientes[:\s]*\n?/i,
    /composition[:\s]*\n?/i,
    / formula[:\s]*\n?/i,
  ];

  let text = rawOcrText;
  for (const marker of markers) {
    const match = marker.exec(text);
    if (match) {
      text = text.slice(match.index + match[0].length);
      break;
    }
  }

  // 2. Use smart split
  const parts = splitInci(text.replace(/\r\n/g, '\n').replace(/\.{3,}/g, ','));

  // 3. Clean each fragment
  const cleaned: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    let s = parts[i].trim();

    // Remove leading bullets / list numbering, but NOT chemical locants:
    // «1,2-Hexanediol», «3-O-Ethyl Ascorbic Acid», «4-Butylresorcinol» обязаны
    // сохранить ведущие цифры (DAT-06: прежний /^[-•·\d.\s)]+/ срезал их).
    s = s
      .replace(/^[-•·]+\s*/, '')
      .replace(/^\d{1,2}[.)]\s+/, '')
      .trim();

    // Handle orphaned numbers like "1" followed by "2-Hexanediol" -> "1,2-Hexanediol"
    if (/^\d+$/.test(s) && i < parts.length - 1) {
      const nextPart = parts[i + 1].trim();
      if (/^\d+-/.test(nextPart)) {
        s = s + ',' + nextPart;
        i++;
      } else if (s.length < 3) {
        continue;
      }
    }

    // Skip obvious noise
    if (/^(page|www|http|batch|exp|made in|manufactured by|distrib)/i.test(s)) continue;

    // Apply full token normalisation
    s = normalizeToken(s);

    // Skip empty or too short after processing
    if (s.length < 3) continue;
    if (/^\d+$/.test(s)) continue;

    cleaned.push(s);
  }

  return cleaned;
}

/** Maximum allowed length for raw INCI input to prevent DoS / browser freeze. */
export const MAX_INCI_LENGTH = 10_000;

const HEADER_WORDS =
  'ingredients?|inci|composition|formula|состав|ингредиенты|ingredientes|ingrédients';
const HEADER_AT_START = new RegExp(`^\\s*(?:${HEADER_WORDS})\\s*[:：-]?\\s*`, 'i');
/** «Описание средства. Ingredients: Water, …» — всё до двоеточия не состав. */
const HEADER_AFTER_INTRO = new RegExp(
  `^([^,;\\n]{1,200}?[.!\\n)\\s])\\s*(?:${HEADER_WORDS})\\s*[:：]\\s*`,
  'i',
);

export function stripInciHeader(raw: string): string {
  const text = raw.trim();
  if (HEADER_AT_START.test(text)) return text.replace(HEADER_AT_START, '');
  // «Active Ingredients: …» — не вступление, а раздел состава с дозами.
  if (
    /^(?:active|inactive|активные|вспомогательные)\s+(?:ingredients?|ингредиенты)\s*[:：]/i.test(
      text,
    )
  ) {
    return text;
  }
  return text.replace(HEADER_AFTER_INTRO, '');
}

/**
 * Имена, которые сами заканчиваются числом: «Polysorbate 20», «Ceteareth-20»,
 * «Tripeptide-1», «CI 77491». Запятая после такого числа — граница ингредиентов,
 * даже если дальше идёт цифра («Polysorbate 20,1,2-Hexanediol»).
 */
const NUMBERED_NAME_TAIL =
  /(?:\b(?:polysorbate|peg|ppg|poloxamer|poloxamine|meroxapol|(?:poly)?quaternium|polyglyceryl|polybutene|nylon|bis-peg|ci|acid|basic|direct|disperse|solvent|pigment|food|red|blue|yellow|violet|green|orange|black|brown|no\.?)|[a-z]*(?:eth|tide|cone|phenone|decene|glycerin|polymer))[\s-]*\d+(?:\/\d+)*$/i;

/** Локанты в начале имени: «1», «1,2», «(1,3». */
const LOCANTS_ONLY = /^[\s("'[]*\d{1,2}['’]?(?:\s*,\s*\d{1,2}['’]?)*$/;
/** Продолжение локантов: «2-Hexanediol», «2,6,6-…». */
const LOCANTS_THEN_NAME = /^\s*\d{1,2}['’]?(?:\s*,\s*\d{1,2}['’]?)*\s?-\s?[a-zа-я([]/i;

/**
 * Запятая внутри числа или химического имени, а не разделитель:
 * «770,000ppm», «0,3%», «1,2-Hexanediol», «1, 2-Hexanediol».
 */
function isInnerComma(current: string, rest: string): boolean {
  if (LOCANTS_ONLY.test(current) && LOCANTS_THEN_NAME.test(rest)) return true;
  if (!/\d$/.test(current) || !/^\d/.test(rest)) return false;
  // Тысячи и десятичная дробь перед единицей измерения.
  if (/^\d{3}(?:,\d{3})*(?:\.\d+)?\s*ppm\b/i.test(rest)) return true;
  if (/^\d{1,3}\s*(?:%|ppm\b)/i.test(rest) && /(?:^|[^\d.,])\d{1,3}$/.test(current)) return true;
  // Два пятизначных кода подряд — «CI 77491,77492».
  if (/\d{5}$/.test(current) && /^\d{5}\b/.test(rest)) return false;
  return !NUMBERED_NAME_TAIL.test(current.trim());
}

/**
 * Длина пары скобок, внутри которой есть запятые. Дальше это уже опечатка: «(»
 * нашла чужую «)». Скобки без запятых («(Adonis Amurensis/Akebia Quinata/…)»)
 * бывают на тысячи символов, их длина не ограничена.
 */
const MAX_PAREN_SPAN = 400;

/**
 * Чинит скобки ДО разбиения.
 *
 * Прежний счётчик глубины ломался от одной опечатки: незакрытая «(» (обычная
 * ошибка OCR) склеивала весь остаток состава в один «ингредиент», а лишняя «)»
 * уводила счётчик в минус и отключала разбиение до конца строки. Состав
 * «Water (Aqua, …, Retinol, Panthenol» превращался в одно неизвестное имя.
 * Здесь пары ищутся стеком: незакрытая скобка закрывается на ближайшем
 * разделителе, лишняя закрывающая выбрасывается.
 */
function balanceParens(text: string): string {
  const open: number[] = [];
  const paired = new Set<number>();
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') open.push(i);
    else if (text[i] === ')') {
      const from = open.pop();
      if (from === undefined) continue;
      if (i - from <= MAX_PAREN_SPAN || !text.slice(from, i).includes(',')) {
        paired.add(from);
        paired.add(i);
      }
    }
  }
  let out = '';
  let pendingClose = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(' && !paired.has(i)) {
      if (pendingClose) out += ')';
      pendingClose = true;
      out += ch;
      continue;
    }
    if (ch === ')' && !paired.has(i)) continue;
    if (pendingClose && (ch === ',' || ch === ';' || ch === '\n')) {
      out += ')';
      pendingClose = false;
    }
    out += ch;
  }
  return pendingClose ? `${out})` : out;
}

/** Заголовок раздела этикетки внутри текста: сам он не ингредиент. */
const SECTION_LABEL =
  /(^|[\n.;,\])])\s*(?:(?:active|inactive|other|key|full|активные|вспомогательные|прочие)\s+)?(?:ingredients?(?:\s+list)?|ингредиенты|состав)\s*[:：]/gi;
/** «May contain», «+/-» — оттенки декоративной косметики. */
const MAY_CONTAIN =
  /(?:\[\s*)?(?:\+\s*\/\s*-|±|\b(?:may contain|peut contenir|kann enthalten|puede contener)\b|может содержать)\s*[:：]?\s*\(?/gi;
/** Сноски под составом: «*Organic», «** из органического земледелия». */
const FOOTNOTE = /(^|[.\n;,])\s*\*{1,3}\s*[^,;\n]*$/;
const HTML_TAG = /<\/?[a-z][^<>]{0,200}>/gi;

let knownInciName: ((normalizedName: string) => boolean) | null = null;

/**
 * Справочник имён для спорных переносов строки. Парсер остаётся чистым модулем
 * без данных: проверку регистрирует cosingResolver, когда загрузит реестр.
 */
export function registerInciNameLookup(lookup: (normalizedName: string) => boolean): void {
  knownInciName = lookup;
}

function isKnownInci(name: string): boolean {
  return knownInciName !== null && knownInciName(normalizeIngredientName(name));
}

function countOf(text: string, re: RegExp): number {
  return text.match(re)?.length ?? 0;
}

/** Приводит разделители и мусор копипаста к одному виду: «,», «;», перевод строки. */
function unifySeparators(raw: string): string {
  let text = raw
    .replace(/\r\n?/g, '\n')
    .replace(HTML_TAG, ' ')
    .replace(/&nbsp;?/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/[，、،﹐]/g, ',')
    .replace(/[；﹔]/g, ';')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/[•·∙●▪◦‧|¦]+/g, ',')
    .replace(SECTION_LABEL, (_m, before: string) => (before === '.' ? ',' : `${before},`))
    .replace(MAY_CONTAIN, ',');

  // Закрывающая «]» списка оттенков; пары вида «[Nano]» не трогаем.
  text = text.replace(/\[([^[\]]*)\]|\]/g, (m) => (m === ']' ? ' ' : m));
  // «*Linalool» в конце — это ингредиент с пометкой, а не сноска о ней.
  text = text.replace(FOOTNOTE, (tail: string, before: string) =>
    isKnownInci(tail.slice(before.length).replace(/^[\s*]+/, '')) ? tail : before,
  );

  const hasLists = /[,;\n]/.test(text.trim());
  if (!hasLists) {
    // Состав, где роль запятой играет « - », « / » или точка.
    if (countOf(text, /\s[-–—]\s/g) >= 2) text = text.replace(/\s[-–—]\s/g, ',');
    else if (countOf(text, /\s\/\s/g) >= 3) text = text.replace(/\s\/\s/g, ',');
    else if (countOf(text, /\.\s+(?=\p{Lu})/gu) >= 2) text = text.replace(/\.\s+(?=\p{Lu})/gu, ',');
  }

  // Перенос строки посреди имени («Sodium⏎Hyaluronate»).
  const commas = countOf(text, /[,;]/g);
  const breaks = countOf(text.trim(), /[^\n]\n[^\n]/g);
  if (commas === 0 || breaks === 0) return text;
  const wrapped = commas >= 4 && commas >= breaks * 2;
  text = text.replace(
    /([^\n,;]*[^\n,;\s])[ \t]*\n[ \t]*(?=([^\n,;]+))/g,
    (match, before: string, after: string, offset: number, whole: string) => {
      // «1,2-Hexanediol» с новой строки — всегда новое имя. Запятая внутри него
      // обрезает `after` до «1», и «Церамид⏎1,2-…» читался как «Церамид 1».
      if (LOCANTS_THEN_NAME.test(whole.slice(offset + match.length))) return `${before}\n`;
      const joined = isKnownInci(`${before} ${after}`);
      // Знакомое имя целиком стоит на одной из строк — значит, перенос отделяет
      // его от названия сверху или приписки снизу («Объём 50 мл»), и склейка
      // потеряла бы ингредиент.
      const complete = isKnownInci(before) || isKnownInci(after);
      // Справочник знает ответ точно; без него решает вёрстка: если список
      // держится на запятых, одиночный перевод строки — перенос, а не граница.
      const isWrap = joined || (!complete && wrapped);
      return isWrap ? `${before} ` : `${before}\n`;
    },
  );
  return text;
}

/**
 * «Parfum (Linalool, Limonene)»: аллергены в скобках — это состав отдушки, и
 * прятать их вместе со скобкой нельзя: человек с аллергией их не увидит.
 */
const FRAGRANCE_WITH_LIST =
  /^((?:parfum|fragrance|aroma|perfume|отдушка)[^()]*)\(([^()]*,[^()]*)\)\s*$/i;

/**
 * Делит состав на ингредиенты. Запятые внутри скобок, чисел («770,000ppm»,
 * «0,3%») и химических имён («1,2-Hexanediol») разделителями не считаются.
 */
export function splitInci(raw: string): string[] {
  const text = balanceParens(unifySeparators(raw));
  const result: string[] = [];
  let current = '';
  let parenDepth = 0;

  const push = () => {
    const token = current.trim();
    current = '';
    if (!token) return;
    const fragrance = token.match(FRAGRANCE_WITH_LIST);
    if (fragrance) {
      result.push(fragrance[1].trim());
      for (const part of fragrance[2].split(',')) if (part.trim()) result.push(part.trim());
      return;
    }
    result.push(token);
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '(') parenDepth++;
    else if (char === ')') parenDepth = Math.max(0, parenDepth - 1);

    if (char === ',' && parenDepth === 0) {
      const rest = text.slice(i + 1, i + 60);
      if (isInnerComma(current, rest)) {
        current += char;
        // «1, 2-Hexanediol» — то же имя, что «1,2-Hexanediol».
        if (LOCANTS_ONLY.test(current.slice(0, -1))) while (text[i + 1] === ' ') i++;
        continue;
      }
      push();
    } else if ((char === ';' || char === '\n') && parenDepth === 0) {
      push();
    } else {
      current += char === '\n' ? ' ' : char;
    }
  }
  push();
  return result;
}

/**
 * Normalise raw INCI text typed by user (not OCR).
 * Throws if input exceeds MAX_INCI_LENGTH to prevent browser freeze on oversized input.
 */
export function normalizeInci(raw: string): string[] {
  if (raw.length > MAX_INCI_LENGTH) {
    throw new Error(
      `Composition too long (${raw.length} chars). Maximum ${MAX_INCI_LENGTH.toLocaleString()} characters allowed.`,
    );
  }
  return splitInci(stripInciHeader(raw))
    .map((s) => normalizeIngredientName(s))
    .filter((s) => s.length > 2);
}

/**
 * Отображаемое/резолвочное имя распознанного ингредиента.
 *
 * COSING в поле `name` иногда хранит химический синоним (IUPAC/CAS-«кашу»:
 * «2-Phenoxyethanol», «Benzoic acid, 2-hydroxy-», 150-символьное описание
 * красителя), а не канонический INCI. Такой `name` показывает пользователю
 * нечитаемую подпись вместо введённого INCI. Когда имя записи похоже на
 * хим-блоб, оставляем канонический INCI, который указал сам человек (в верхнем
 * регистре — как и остальные опознанные имена). Для нормальных записей имя не
 * меняем, поэтому канонизация распространённых названий («Vitamin B3» →
 * Niacinamide) сохраняется. Общая для обеих веток разбора (роутер и legacy).
 */
export function pickIngredientDisplay(inputName: string, entryName?: string): string {
  const trimmed = inputName.trim();
  if (!entryName) return trimmed;
  const looksLikeChemicalBlob =
    /[;,()\n\r]/.test(entryName) || // разделители синонимов / радикалы в скобках
    /\s\/\s/.test(entryName) || // «… / Octinoxate» — синонимы через пробел-слэш
    /^\d/.test(entryName) || // IUPAC/CAS с цифры: 2-Phenoxy…, 3-(p…, 2H-1…
    entryName.length > 45; // длинные описательные блобы (красители CI)
  return looksLikeChemicalBlob ? trimmed.toUpperCase() : entryName;
}
