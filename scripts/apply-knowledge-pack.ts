/**
 * apply-knowledge-pack.ts — байт-сохраняющий codemod для точечного пополнения
 * `src/data/ingredient-knowledge.json` (Wave D0).
 *
 * WHY: файл НЕ является `JSON.stringify(obj,2)` (13k+ строк отличаются — часть
 * вложенных объектов записана inline). Полный parse-modify-stringify переписал бы
 * весь файл. Поэтому правки вносятся ПОЗАПИСНО: нетронутые записи сохраняются
 * байт-в-байт, изменяются только поля из «pack».
 *
 * Pack: JSON вида { "<ingredient-key>": { <field>: <value>, ... }, ... }.
 * Для каждой записи: отсутствующие поля вставляются перед закрывающей `}`,
 * существующие — заменяются. Идемпотентно.
 *
 * Запуск: npx tsx scripts/apply-knowledge-pack.ts <pack.json> [--dry] [--write]
 */

import { readFileSync, writeFileSync } from 'fs';
import { pathToFileURL } from 'url';

const FILE = 'src/data/ingredient-knowledge.json';
const FIELD_INDENT = 4;

/** Индекс закрывающей скобки, парной к открывающей в openIdx (string-aware). */
export function matchBracket(text: string, openIdx: number): number {
  const open = text[openIdx];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = openIdx; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

export interface RecordSpan {
  /** Индекс начала строки `  "key": {`. */
  lineStart: number;
  /** Индекс `{` записи. */
  openBrace: number;
  /** Индекс парной `}`. */
  closeBrace: number;
}

/** Найти текстовый_span записи по ключу (2-space отступ). Возвращает null, если нет. */
export function findRecordSpan(text: string, key: string): RecordSpan | null {
  const needle = `\n  ${JSON.stringify(key)}: {`;
  let idx = text.indexOf(needle);
  if (idx === -1) {
    // Первая запись в файле: `{` файла затем `\n  "key": {` — needle всё равно матчит по \n.
    return null;
  }
  const lineStart = idx + 1; // пропускаем ведущий \n
  const openBrace = idx + needle.length - 1;
  const closeBrace = matchBracket(text, openBrace);
  if (closeBrace === -1) return null;
  return { lineStart, openBrace, closeBrace };
}

export interface FieldSpan {
  key: string;
  /** Индекс начала `"key"` (в пределах text). */
  start: number;
  /** Индекс сразу за значением (до возможной запятой). */
  valueEnd: number;
  /** Есть ли завершающая запятая. */
  hasComma: boolean;
}

/** Разбить тело записи (между { и }) на поля верхнего уровня с их span'ами. */
export function splitRecordFields(text: string, openBrace: number, closeBrace: number): FieldSpan[] {
  const fields: FieldSpan[] = [];
  let i = openBrace + 1;
  while (i < closeBrace) {
    // пропуск whitespace/запятых
    while (i < closeBrace && /[\s,]/.test(text[i])) i++;
    if (i >= closeBrace) break;
    if (text[i] !== '"') break; // неожиданная структура — выходим
    const keyStart = i;
    const keyEnd = matchBracketString(text, i);
    if (keyEnd === -1) break;
    const key = JSON.parse(text.slice(keyStart, keyEnd + 1)) as string;
    i = keyEnd + 1;
    while (i < closeBrace && /\s/.test(text[i])) i++;
    if (text[i] !== ':') break;
    i++; // ':'
    while (i < closeBrace && /\s/.test(text[i])) i++;
    // значение
    let valueEnd: number;
    if (text[i] === '{' || text[i] === '[') {
      valueEnd = matchBracket(text, i) + 1;
    } else if (text[i] === '"') {
      valueEnd = matchBracketString(text, i) + 1;
    } else {
      // число/bool/null — до запятой или закрывающей скобки
      let j = i;
      while (j < closeBrace && !/[,}\]]/.test(text[j])) j++;
      valueEnd = j;
      // убрать хвостовые пробелы
      while (valueEnd > i && /\s/.test(text[valueEnd - 1])) valueEnd--;
    }
    i = valueEnd;
    while (i < closeBrace && /\s/.test(text[i])) i++;
    const hasComma = text[i] === ',';
    if (hasComma) i++;
    fields.push({ key, start: keyStart, valueEnd, hasComma });
  }
  return fields;
}

/** Индекс закрывающей `"` для строки, начинающейся в openQuote (учитывая экранирование). */
function matchBracketString(text: string, openQuote: number): number {
  let esc = false;
  for (let i = openQuote + 1; i < text.length; i++) {
    const ch = text[i];
    if (esc) { esc = false; continue; }
    if (ch === '\\') { esc = true; continue; }
    if (ch === '"') return i;
  }
  return -1;
}

/** Сериализовать поле в стиле файла: скаляры inline, объекты/массивы развёрнуто.
 *  padFirst=false — для замены существующего поля (отступ уже есть в тексте до span). */
export function serializeField(
  field: string,
  value: unknown,
  indent = FIELD_INDENT,
  padFirst = true,
): string {
  const json = JSON.stringify(value, null, 2);
  const lines = json.split('\n');
  const pad = ' '.repeat(indent);
  const head = `${padFirst ? pad : ''}${JSON.stringify(field)}: ${lines[0]}`;
  if (lines.length === 1) return head;
  return [head, ...lines.slice(1).map((l) => pad + l)].join('\n');
}

/**
 * Применить pack к тексту. Возвращает новый текст + список изменённых ключей.
 * Нетронутые записи сохраняются байт-в-байт (меняются только span'ы целевых записей).
 */
export function applyPackToText(
  text: string,
  pack: Record<string, Record<string, unknown>>,
): { text: string; changedKeys: string[]; missingKeys: string[] } {
  const changedKeys: string[] = [];
  const missingKeys: string[] = [];
  // Обрабатываем записи от конца к началу, чтобы индексы не съезжали.
  const edits: Array<{ start: number; end: number; replacement: string }> = [];

  for (const key of Object.keys(pack)) {
    const span = findRecordSpan(text, key);
    if (!span) { missingKeys.push(key); continue; }
    const fields = splitRecordFields(text, span.openBrace, span.closeBrace);
    let body = text.slice(span.openBrace + 1, span.closeBrace);
    const patch = pack[key];
    let changed = false;

    // 1. Замена существующих полей (от конца к началу, чтобы не съезжали индексы body).
    const replacements: Array<{ start: number; end: number; text: string }> = [];
    for (const f of fields) {
      if (!(f.key in patch)) continue;
      const relStart = f.start - (span.openBrace + 1);
      const relEnd = f.valueEnd - (span.openBrace + 1);
      // Запятая ПОСЛЕ valueEnd остаётся нетронутой (вне span), поэтому её НЕ добавляем.
      replacements.push({
        start: relStart,
        end: relEnd,
        text: serializeField(f.key, patch[f.key], FIELD_INDENT, false),
      });
      changed = true;
    }
    replacements.sort((a, b) => b.start - a.start);
    for (const r of replacements) {
      body = body.slice(0, r.start) + r.text + body.slice(r.end);
    }

    // 2. Вставка отсутствующих полей перед закрывающей `}`.
    const presentKeys = new Set(fields.map((f) => f.key));
    const toInsert = Object.keys(patch).filter((f) => !presentKeys.has(f));
    if (toInsert.length > 0) {
      changed = true;
      const trimmedEnd = body.replace(/\s+$/, '');
      const insertBlock = toInsert
        .map((f) => serializeField(f, patch[f], FIELD_INDENT, true))
        .join(',\n');
      if (trimmedEnd.length === 0) {
        body = `\n${insertBlock}\n  `;
      } else {
        const tail = trimmedEnd.endsWith(',') ? '' : ',';
        body = `${trimmedEnd}${tail}\n${insertBlock}\n  `;
      }
    }

    if (changed) {
      changedKeys.push(key);
      edits.push({
        start: span.openBrace + 1,
        end: span.closeBrace,
        replacement: body,
      });
    }
  }

  // Применяем edits от конца к началу.
  edits.sort((a, b) => b.start - a.start);
  let out = text;
  for (const e of edits) {
    out = out.slice(0, e.start) + e.replacement + out.slice(e.end);
  }
  return { text: out, changedKeys, missingKeys };
}

function main(): void {
  const args = process.argv.slice(2);
  const packPath = args.find((a) => !a.startsWith('--'));
  const dry = args.includes('--dry');
  if (!packPath) {
    console.error('Usage: npx tsx scripts/apply-knowledge-pack.ts <pack.json> [--dry]');
    process.exit(1);
  }
  const pack = JSON.parse(readFileSync(packPath, 'utf8')) as Record<string, Record<string, unknown>>;
  const text = readFileSync(FILE, 'utf8');
  const { text: out, changedKeys, missingKeys } = applyPackToText(text, pack);

  // Гарантии целостности: результат обязан быть валидным JSON того же размера ключей.
  const before = JSON.parse(text);
  const after = JSON.parse(out);
  const beforeKeys = Object.keys(before).length;
  const afterKeys = Object.keys(after).length;
  if (beforeKeys !== afterKeys) {
    console.error(`ABORT: record count changed ${beforeKeys} -> ${afterKeys}`);
    process.exit(1);
  }

  console.log(`Pack keys        : ${Object.keys(pack).length}`);
  console.log(`Changed records  : ${changedKeys.length}`);
  console.log(`Missing (no key) : ${missingKeys.length}${missingKeys.length ? ' -> ' + missingKeys.slice(0, 10).join(', ') : ''}`);
  console.log(`Byte delta       : ${out.length - text.length}`);
  if (dry) {
    console.log('[dry] no write.');
    return;
  }
  writeFileSync(FILE, out);
  console.log(`Wrote ${FILE}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
