/**
 * Чтение официального экспорта COSING Annex II (`data/cosing-annex-II.csv`) в
 * структурированные строки для `prohibitedNamesFrom`.
 *
 * Почему не `src/data/annexes.json`: там записи уже расплющены в плоский список
 * имён, и хвост-условие теряется. Проверка 18.10.2026: строка «Petrolatum,
 * except if the full refining history is known…» дала в JSON чистое
 * «PETROLATUM» — то есть легальный вазелин попал бы в запрещённые. Условие
 * живёт только в исходной таблице, поэтому и запрет берём оттуда.
 *
 * Разбор CSV с кавычками и многострочными полями — тот же алгоритм, которым
 * `scripts/build-annexes-json.ts` собирает приложениева (проверен на этой же
 * выгрузке), поэтому смещение колонок здесь и там одинаковое.
 */
import type { ProhibitionRow } from '../../src/data/prohibitedRules';

/** Разбор CSV с quoted-многострочниками; возвращает массив строк-массивов. */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;
  let i = 0;

  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      currentField += ch;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (ch === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
      i += 1;
      continue;
    }
    if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField.trim());
      currentField = '';
      if (currentRow.length > 1 || currentRow[0] !== '') rows.push(currentRow);
      currentRow = [];
      i += ch === '\r' && text[i + 1] === '\n' ? 2 : 1;
      continue;
    }
    currentField += ch;
    i += 1;
  }
  if (currentField || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.length > 1 || currentRow[0] !== '') rows.push(currentRow);
  }
  return rows;
}

/** Имена из ячейки «Identified INGREDIENTS» (перечисление через запятую). */
export function splitIdentified(cell: string): string[] {
  if (!cell || cell === '-') return [];
  return cell
    .split(',')
    .map((s) => s.trim().replace(/^["']|["']$/g, ''))
    .filter((s) => s.length > 0 && s !== '-' && s !== 'Moved or deleted');
}

/**
 * Экспорт Annex II → строки правил. Колонки: 1 — химическое название записи,
 * 8 — «Identified INGREDIENTS» (те же индексы, что у `buildAnnexII`).
 */
export function prohibitionRowsFromCsv(text: string): ProhibitionRow[] {
  const rows = parseCsvRows(text);
  const out: ProhibitionRow[] = [];
  // Первые строки — шапка выгрузки (дата файла, заголовок списка, колонки).
  for (let i = 5; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length < 2) continue;
    const name = (row[1] ?? '').trim();
    if (!name || name === '-' || name === 'Moved or deleted') continue;
    out.push({ name, identified: splitIdentified(row[8] ?? '') });
  }
  return out;
}
