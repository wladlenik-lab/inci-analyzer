/**
 * P0.5: CIR (Cosmetic Ingredient Review) enrichment.
 * Scrapes CIR safety summaries from the web. CIR is the industry-standard
 * safety assessment body for cosmetic ingredients.
 *
 * CIR main site: https://www.cir-safety.org/
 * Public summaries are accessible via search.
 */

const CIR_SEARCH_URL = 'https://www.cir-safety.org/search';

export interface CIRData {
  ingredientName: string;
  safetyStatus: 'safe' | 'safe_with_limitations' | 'insufficient_data' | 'unsafe' | 'unknown';
  conclusionSummary: string | null;
  concentrationLimits: string | null;
  date: string | null;
  source: 'cir';
}

/**
 * Search CIR for an ingredient safety summary.
 * This is a best-effort scraper; CIR does not have a public REST API.
 */
export async function fetchCIRData(ingredientName: string): Promise<CIRData | null> {
  // CIR website requires search via POST or query param.
  // We use a simple GET search approach.
  const query = encodeURIComponent(ingredientName);
  const url = `${CIR_SEARCH_URL}?q=${query}`;

  try {
    const res = await fetchWithTimeout(url, 8000);
    if (!res.ok) return null;
    const html = await res.text();
    return parseCIRHtml(html, ingredientName);
  } catch {
    return null;
  }
}

/**
 * Naive HTML parser for CIR search result page.
 * Looks for keywords to infer safety status and extract summary text.
 */
function parseCIRHtml(html: string, ingredientName: string): CIRData | null {
  const lower = html.toLowerCase();

  let safetyStatus: CIRData['safetyStatus'] = 'unknown';
  if (lower.includes('safe as used') || lower.includes('safe at current concentrations')) {
    safetyStatus = 'safe';
  } else if (lower.includes('safe with limitations') || lower.includes('safe for rinse-off')) {
    safetyStatus = 'safe_with_limitations';
  } else if (lower.includes('insufficient data') || lower.includes('data gap')) {
    safetyStatus = 'insufficient_data';
  } else if (lower.includes('unsafe') || lower.includes('not safe')) {
    safetyStatus = 'unsafe';
  }

  // Extract a short snippet near the ingredient name
  let conclusionSummary: string | null = null;
  const idx = lower.indexOf(ingredientName.toLowerCase());
  if (idx >= 0) {
    const start = Math.max(0, idx - 200);
    const end = Math.min(html.length, idx + 400);
    const snippet = html.slice(start, end).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    conclusionSummary = snippet.slice(0, 300);
  }

  // Look for concentration limits in text
  let concentrationLimits: string | null = null;
  const concMatch = html.match(/(?:up to|not exceed|maximum|concentration)\s+\d+(?:\.\d+)?\s*%/i);
  if (concMatch) {
    concentrationLimits = concMatch[0];
  }

  // Extract date from copyright or report metadata
  let date: string | null = null;
  const dateMatch = html.match(/(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})/);
  if (dateMatch) date = dateMatch[0];

  return {
    ingredientName,
    safetyStatus,
    conclusionSummary,
    concentrationLimits,
    date,
    source: 'cir',
  };
}

async function fetchWithTimeout(url: string, ms: number): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { signal: controller.signal });
    return res;
  } finally {
    clearTimeout(id);
  }
}

/**
 * Batch CIR enrichment with polite delay.
 */
export async function batchEnrichCIR(
  names: string[]
): Promise<Map<string, CIRData | null>> {
  const results = new Map<string, CIRData | null>();
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    const data = await fetchCIRData(name);
    results.set(name, data);
    if (i < names.length - 1) {
      await delay(500); // be gentle to CIR servers
    }
  }
  return results;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
