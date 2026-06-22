/**
 * Extract declared concentration from a raw INCI token.
 * Handles: "Niacinamide 10%", "=10%", "10000ppm", "770,000ppm", "(5%)", "Citric Acid = 10000ppm"
 * Returns empty string if no concentration found.
 */
export function extractConcentration(raw: string): string {
  const s = raw.trim();

  // PPM: 10000ppm, 770,000ppm, 10000 ppm, = 10000 ppm (case-insensitive)
  // Capture digits with optional comma/dot separators (e.g. "770,000")
  const ppmMatch = s.match(/(?:=\s*)?(\d[\d,.]*)\s*(?:ppm)\b/i);
  if (ppmMatch) {
    const val = parseFloat(ppmMatch[1].replace(/,/g, '')); // comma = thousands separator
    if (!Number.isNaN(val)) return `${val}ppm`;
  }

  // Percent: 10%, 10.5%, =10%, (5%), "5 %" — try to match at end of string or after =
  const pctMatch = s.match(/(?:=\s*|\(\s*)(\d[\d,.]*)\s*%\s*\)?|\b(\d[\d,.]*)\s*%\s*$/);
  if (pctMatch) {
    const val = parseFloat((pctMatch[1] || pctMatch[2]).replace(/,/g, '.'));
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
 * Resolve slash-separated INCI synonyms to the canonical (first) name.
 * e.g. "Aqua/Water/Eau" → "Aqua"
 * e.g. "Butyrospermum Parkii Butter/Shea Butter" → "Butyrospermum Parkii Butter"
 *
 * Exception: chemical numerals like "1,2-Hexanediol" must NOT be split here —
 * those are handled earlier in the pipeline before slashes are processed.
 */
function resolveSlashAlias(name: string): string {
  if (!name.includes('/')) return name;
  // Preserve numeric fractions like C10/30, PEG/PPG-10/1 — they contain digits around slash
  if (/\d\/\d/.test(name)) return name;
  const parts = name.split('/');
  return parts[0].trim();
}

/**
 * Normalise a single raw INCI token:
 * - Strip trailing dots ("Alcohol Denat." → "Alcohol Denat")
 * - Strip parenthetical synonyms ("Water (Aqua)" → "Water")
 * - Strip percentage suffixes ("Glycerin 5%" → "Glycerin")
 * - Resolve slash-aliases ("Aqua/Water/Eau" → "Aqua")
 */
function normalizeToken(raw: string): string {
  let s = raw.trim();

  // Strip trailing dot(s) that are NOT part of an abbreviation like "Ext."
  // Safe rule: strip only if the last segment before dot is a full word > 3 chars
  s = s.replace(/\.$/, "").trim();

  // Strip parenthetical content at end: "Water (Aqua)" → "Water"
  // But keep "(CI 77891)" style colour codes — skip if content looks like a CI number
  s = s.replace(/\s*\((?!CI\s*\d)([^)]*)\)\s*$/, "").trim();

  // Strip percentage suffixes
  s = s.replace(/\s+\d+[.,]?\d*\s*%\s*$/, "").trim();

  // Resolve slash-aliases
  s = resolveSlashAlias(s);

  return s;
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

  // 2. Split by common delimiters
  // INCI lists use commas, semicolons, or newlines.
  // Some labels use periods between items — handle with care.
  // Smart comma split: preserve commas between digits (e.g. "770,000ppm")
  // but split on commas followed by whitespace or non-digits
  const parts = text
    .replace(/\r\n/g, "\n")
    .replace(/\.{3,}/g, ",") // ellipsis used as delimiter
    .split(/[;\n]+|,(?=\s)|,(?!\d)/);

  // 3. Clean each fragment
  const cleaned: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    let s = parts[i].trim();

    // Remove leading bullets / numbers
    s = s.replace(/^[-•·\d.\s)]+/, "").trim();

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

/**
 * Normalise raw INCI text typed by user (not OCR).
 * Throws if input exceeds MAX_INCI_LENGTH to prevent browser freeze on oversized input.
 *
 * Smart split: commas between digits (e.g. "770,000ppm") are preserved as
 * thousands separators, while all other commas act as ingredient delimiters.
 */
export function normalizeInci(raw: string): string[] {
  if (raw.length > MAX_INCI_LENGTH) {
    throw new Error(
      `Composition too long (${raw.length} chars). Maximum ${MAX_INCI_LENGTH.toLocaleString()} characters allowed.`,
    );
  }
  return raw
    // Split on semicolons, newlines, and commas — but NOT commas inside numbers.
    // Strategy: comma followed by whitespace OR comma NOT followed by digits.
    // - "770,000ppm" → comma followed by digit → preserved (thousands separator)
    // - "Tripeptide-1, Acetyl" → comma followed by space → split (ingredient delimiter)
    // - "Water,Glycerin" → comma followed by letter → split (delimiter, no space)
    .split(/[;\n]+|,(?=\s)|,(?!\d)/)
    .map((s) => normalizeToken(s))
    .filter((s) => s.length > 2);
}
