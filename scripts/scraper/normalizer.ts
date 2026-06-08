/**
 * Normalize ingredient names for deduplication.
 */

export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[\u2018\u2019]/g, "'") // smart quotes
    .replace(/[\u201c\u201d]/g, '"');
}

export function cleanInciList(raw: string): string[] {
  if (!raw || typeof raw !== 'string') return [];
  // Split by common INCI delimiters
  return raw
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1 && s.length < 200);
}
