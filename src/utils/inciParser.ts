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

    // Remove leading bullets / numbers
    s = s.replace(/^[-•·\d.\s)]+/, '').trim();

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

export function stripInciHeader(raw: string): string {
  return raw
    .trim()
    .replace(/^\s*(ingredients|inci|composition|formula|состав|ingredientes)\s*[:-]?\s*/i, '');
}

import { normalizeIngredientName } from '../data/ingestRegistry';

/**
 * Smart split: commas between digits (e.g. "770,000ppm") are preserved as
 * thousands separators, while all other commas act as ingredient delimiters.
 * Also preserves commas inside parentheses.
 */
export function splitInci(text: string): string[] {
  const result: string[] = [];
  let current = '';
  let parenDepth = 0;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (char === '(') parenDepth++;
    else if (char === ')') parenDepth--;

    // Split on semicolon, newline, or comma (if not inside parens or between digits)
    const isDelimiter =
      char === ';' ||
      char === '\n' ||
      (char === ',' && parenDepth === 0 && !isDigitCommaDigit(text, i));

    if (isDelimiter) {
      if (current.trim().length > 0) result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  if (current.trim().length > 0) result.push(current.trim());
  return result;
}

function isDigitCommaDigit(text: string, index: number): boolean {
  if (text[index] !== ',') return false;
  if (index === 0 || index === text.length - 1) return false;
  return /\d/.test(text[index - 1]) && /\d/.test(text[index + 1]);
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
  const cleanedRaw = stripInciHeader(raw).replace(/[•·]+/g, ',');

  return splitInci(cleanedRaw)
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
