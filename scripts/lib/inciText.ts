/**
 * Нормализация и проверка пригодности строки INCI — общие для генератора корпуса
 * (`qa-build-corpus.ts`) и для сборщика актуальных формул
 * (`qa-refresh-formulas.ts`), чтобы «кандидат в корпус» проходил ровно тот же
 * фильтр качества, что и запись при сборке.
 */

/** Чистит выгрузку: хвосты партий, точки вместо запятых, «Coco - Glucoside». */
export function normalizeInci(raw: string): string {
  let text = raw.replace(/\r/g, ' ').replace(/\s+/g, ' ').trim();
  // Хвосты партий/штрихкодов из OBF.
  text = text.replace(/\b(?:fil|ref|batch)\s*[a-z]?\s*\d[\w/.-]*.*$/i, '');
  text = text.replace(/\b\d{7,}\b/g, '');
  // OBF иногда разделяет состав точками вместо запятых.
  const periods = (text.match(/\.\s/g) ?? []).length;
  const commas = (text.match(/,/g) ?? []).length;
  if (periods >= 3 && periods > commas) text = text.replace(/\.\s+/g, ', ');
  // «Coco - Glucoside» → «Coco-Glucoside».
  text = text.replace(/([a-z])\s+-\s+([a-z])/gi, '$1-$2');
  text = text.replace(/[•·]/g, ',').replace(/\s*;\s*/g, ', ');
  return text.replace(/[.\s]+$/, '').trim();
}

/** Грубая проверка, что строка — действительно список INCI, а не абзац со страницы. */
export function isPlausibleInci(inci: string, allowShort = false): boolean {
  if (!inci || /https?:|www\.|may contain only|batch/i.test(inci)) return false;
  const tokens = inci
    .split(',')
    .map((token) => token.trim())
    .filter((token) => token.length > 1);
  if (tokens.length < (allowShort ? 1 : 6)) return false;
  if (tokens.some((token) => token.length > 80)) return false;
  const letters = tokens.filter((token) => /[a-zа-я]/i.test(token)).length;
  return letters / tokens.length >= 0.7;
}
