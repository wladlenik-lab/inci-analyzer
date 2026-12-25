/**
 * Правила, по которым из официального списка COSING Annex II получается
 * множество имён для ТОЧНОГО матчинга. Чистый модуль: ничего не читает с диска
 * и не импортирует data-файлов — поэтому его могут использовать и сборщик
 * артефакта (`scripts/build-prohibited-set.ts`), и рантайм
 * (`prohibitedSubstances.ts`), и тест-сверка, не создавая цикл зависимостей.
 *
 * Источник — `data/cosing-annex-II.csv`, экспорт COSING «LIST OF SUBSTANCES
 * PROHIBITED IN COSMETIC PRODUCTS» (правка 08.06.2026). Берутся ДВЕ колонки
 * строки: химическое название записи и «Identified INGREDIENTS» — соответствия,
 * которые проставил сам разбир, а не мы (так «rh-polypeptide-105» попадает в
 * запрет, потому что это запись №416 «Cells, tissues or products of human
 * origin»).
 *
 * Почему именно CSV, а не готовый `annexes.json`: в нём строки уже слиплись в
 * плоский список имён, и условие записи теряет «хвост». Проверено 18.10.2026:
 * строка «Petrolatum, except if the full refining history is known…» дала в
 * плоском списке чистое «PETROLATUM», то есть легальный вазелин оказался бы
 * «запрещённым». Условие записи живёт только в исходной таблице.
 *
 * Правила намеренно консервативные: ложный запрет на легальном ингредиенте
 * хуже пропущенного, поэтому
 *   1) матчинг только по полному нормализованному имени (никакой подстроки);
 *   2) имена из «Identified INGREDIENTS» берутся ТОЛЬКО если вся запись
 *      безусловная;
 *   3) оговорка вида «…and its compounds, except those special cases included
 *      in Annex V» запретом не считается: она исключает отдельные соединения, а
 *      само вещество (ртуть, свинец) остаётся запрещённым.
 */

/** Маркеры номенклатуры в скобках: (ISO), (IUPAC&ISO), (EC …), (CAS …). */
const NOMENCLATURE_PAREN = /\((?:iso|iupac)(?:\s*&?\s*iso)?[^)]*\)|\((?:ec|cas)[^)]*\)/gi;

/**
 * Оговорка, которая ДЕЛАЕТ запрет условным: «unless …», «except if …», «except
 * for …» (нормальное содержание в натуральных эссенциях), пороги содержания
 * («if they contain > 0.1% …», «shall be below …»), ограничения по типу продукта
 * («in sun protection …»), формы выпуска и наноматериалы.
 * «except those special cases included in Annex V» под эту мерку не попадает —
 * там запрещено само вещество.
 *
 * «except for normal content in natural essences used» (запись 358,
 * Furocoumarines) добавлена после аудита 25.10.2026: без неё в запрещённые
 * попадали CITRUS LIMON PEEL EXTRACT, CITRUS GRANDIS JUICE и Ruta Graveolens Oil
 * из легальных формул (Nioxin System 4 получал потолок 3.5/10).
 */
const CONDITIONAL =
  /\b(except if|except for|with the exception of|unless|if it contains|if they contain|if he contains|shall be below|normal content in natural essences|in sun protection|nanomaterial|nano form|aerosol|for spray|when used)\b/i;

/** «Вещество и его соли/сложные эфиры/…» → сам предмет запрета. */
const AND_ITS =
  /^(.+?)\s+and its\s+(?:salts?|esters?|acids?|compounds?|oxides?|hydroxides?|derivatives?|isomers?|mixtures?|forms?)\b[\s\S]*$/i;

/** Нормализованное имя: регистр, лишние пробелы, пунктуация по краям. */
export function canonicalProhibitedName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(NOMENCLATURE_PAREN, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.;:-]+/, '')
    .replace(/[\s,.;:-]+$/, '')
    .trim();
}

/** True, если запись описывает запрет с оговоркой — её имена не берём. */
export function isConditionalProhibition(row: string): boolean {
  return CONDITIONAL.test(row);
}

/** Головное вещество из «X and its …»; null, если шаблон не «and its». */
export function prohibitedHeadOf(row: string): string | null {
  return AND_ITS.exec(row)?.[1] ?? null;
}

/** Одна строка экспорта: химическое название и опциональные identified-имена. */
export interface ProhibitionRow {
  /** Колонка «Chemical substance name / INN» (или название из «…except…» формы). */
  name: string;
  /** Колонка «Identified INGREDIENTS» — INCI, которые COSING относит к записи. */
  identified?: string[];
  casNumbers?: string[];
}

const MIN_NAME = 4;

function pushName(out: Set<string>, raw: string): void {
  const value = canonicalProhibitedName(raw);
  // Выгрузку засоряют строки-номерации («1», «2»), прочерки и обрывки.
  if (value.length < MIN_NAME || /^\d+$/.test(value) || /^[-–—]+$/.test(value)) return;
  out.add(value);
}

/** Real alternate names occur in parentheses, including `INCI: X` annotations. */
function parentheticalNames(raw: string): string[] {
  const out: string[] = [];
  // Only extract standalone parentheticals preceded by start-of-string or whitespace —
  // NEVER attached chemical stem parens like `tetra(acetic acid)` or `bis(2-ethylhexyl)`.
  for (const match of raw.matchAll(/(?:^|\s)\(([^()]*)\)/g)) {
    let value = (match[1] ?? '').replace(/\(\*\)/g, '').trim();
    if (!value || /^(?:iso|iupac|ec|cas)\b/i.test(value)) continue;
    if (
      /\b(?:except|unless|contains?|nano|mixture|maximum|minimum|used as|when used)\b/i.test(value)
    )
      continue;
    value = value
      .replace(/^inci\s*:\s*/i, '')
      .replace(/[*)]+$/g, '')
      .trim();
    if (value.length >= MIN_NAME && !/^\d/.test(value)) out.push(value);
  }
  return out;
}

function chemicalNameParts(raw: string): string[] {
  return raw
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean);
}

function isValidCas(value: string): boolean {
  return /^\d{2,7}-\d{2}-\d$/.test(value);
}

/** Строки экспорта → множество имён, годных для точного матчинга. */
export function prohibitedNamesFrom(rows: ProhibitionRow[]): Set<string> {
  const out = new Set<string>();
  for (const row of rows) {
    if (!row.name) continue;
    // A row whose main entry is explicitly conditional must not leak its
    // parenthetical or identified names into the unconditional prohibition set.
    if (isConditionalProhibition(row.name)) continue;

    // Голова «X and its …» снимается всегда: если оговорка касается отдельных
    // соединений, само вещество остаётся запрещённым (ртуть, свинец, кадмий).
    const head = prohibitedHeadOf(row.name);
    if (head && !isConditionalProhibition(head)) pushName(out, head);
    for (const part of chemicalNameParts(row.name)) pushName(out, part);
    for (const alias of parentheticalNames(row.name)) pushName(out, alias);
    if (/octamethylcyclotetrasiloxane/i.test(row.name)) pushName(out, 'cyclotetrasiloxane');

    /**
     * Наноматериал — запрет ФОРМЫ, а не самого вещества. Выгрузка Annex II
     * кладёт «STYRENE/ACRYLATES COPOLYMER» в identified-ингредиенты строки про
     * «Styrene/Acrylates copolymer (nano)»; после этого легальный плёнкообразователь
     * в санскрине (LRP Cicaplast SPF50) и шампуне (Natura Siberica) получал
     * потолок 3.5/10 «запрещённое вещество». Проверяем всю строку, включая
     * identified-колонку: если упомянут nano/nanomaterial, имена не берём.
     */
    const rowMentionsNano = /\bnano(?:material|particle|form|scale)?\b|\bnanomaterial\b/i.test(
      [row.name, ...(row.identified ?? [])].join(' '),
    );

    // Условная запись не даёт имён вообще — иначе «Petrolatum, except if the
    // full refining history is known…» превратила бы вазелин в запрет.
    if (rowMentionsNano) continue;

    pushName(out, row.name);
    // Annex II identifies CYCLOMETHICONE for the D4 entry, but that INCI name
    // is not a unique identifier for D4. Match that row by D4/CAS instead.
    const identified = /octamethylcyclotetrasiloxane|\bd4\b/i.test(row.name)
      ? (row.identified ?? []).filter((name) => canonicalProhibitedName(name) !== 'cyclomethicone')
      : (row.identified ?? []);
    for (const name of identified) pushName(out, name);
  }
  // Generic umbrella INCI name for cyclic silicones (D4/D5/D6) must never be
  // emitted as a blanket Annex II name prohibition.
  out.delete('cyclomethicone');
  return out;
}

/** CAS identifiers from unconditional, non-nano Annex II entries. */
export function prohibitedCasNumbersFrom(rows: ProhibitionRow[]): Set<string> {
  const out = new Set<string>();
  for (const row of rows) {
    if (!row.name || isConditionalProhibition(row.name)) continue;
    const rowMentionsNano = /\bnano(?:material|particle|form|scale)?\b/i.test(
      [row.name, ...(row.identified ?? [])].join(' '),
    );
    if (rowMentionsNano) continue;
    for (const cas of row.casNumbers ?? []) {
      const value = cas.trim();
      if (isValidCas(value)) out.add(value);
    }
  }
  return out;
}
