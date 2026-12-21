/**
 * Irritant Dose Registry — curated "high-dose caution" source of truth.
 *
 * WHY this exists separately from `maxSafePct`:
 * `IngredientDBEntry.maxSafePct` is the UPPER WORKING RANGE (e.g. centella 50%,
 * niacinamide 10%). Exceeding it is not inherently dangerous — 60% centella is
 * perfectly fine, while 20% niacinamide can cause flushing. So a naive
 * `estimated > maxSafePct` rule produces both false positives (soothing/hydrating
 * actives) and misses the real irritation cases.
 *
 * This registry lists ONLY the reactive actives where a genuinely high dose can
 * provoke a reaction, with an explicit, reviewed caution threshold and the
 * specific reaction it can cause. Soothing / hydrating / barrier ingredients
 * (centella, glycerin, hyaluronic acid, panthenol, squalane, aloe, allantoin,
 * madecassoside, ceramides, peptides) are intentionally ABSENT and must never be
 * added here.
 */

import { normalizeIngredientName } from './ingestRegistry';

export type DoseSeverity = 'info' | 'warning' | 'high';

export interface IrritantDoseEntry {
  /** Canonical display name for the active. */
  name: string;
  /** Exact normalized INCI/common-name aliases. */
  match: string[];
  /** Exact normalized aliases that VETO a match (e.g. gentler derivatives). */
  exclude?: string[];
  casNumbers?: string[];
  /** % at which a reaction becomes plausible; crossing it emits `severity`. */
  cautionPct: number;
  /** % above which severity escalates to 'high'. */
  hardCeilingPct?: number;
  /** Severity applied once `cautionPct` is crossed. */
  severity: DoseSeverity;
  reactionRu: string;
  reactionEn: string;
  /** Downgrade severity for rinse-off products (short contact time). */
  rinseOffReduced: boolean;
}

export const IRRITANT_DOSE_REGISTRY: IrritantDoseEntry[] = [
  {
    // 10% niacinamide serums are common and usually well tolerated — caution
    // starts above that so we only flag genuinely high 15–20% formulas.
    name: 'Niacinamide',
    match: ['niacinamide'],
    casNumbers: ['98-92-0'],
    cautionPct: 15,
    hardCeilingPct: 20,
    severity: 'warning',
    reactionRu:
      'может вызывать временное покраснение и ощущение жара (flush-эффект), особенно на чувствительной коже',
    reactionEn: 'may cause temporary flushing and warmth, especially on sensitive or reactive skin',
    rinseOffReduced: true,
  },
  {
    // Pure L-ascorbic acid only; gentler derivatives (SAP, MAP, ethyl, THD) are excluded.
    name: 'L-Ascorbic Acid',
    match: ['ascorbic acid', 'l-ascorbic acid'],
    casNumbers: ['50-81-7'],
    exclude: [
      'ethyl',
      'sodium',
      'magnesium',
      'phosphate',
      'palmitate',
      'glucoside',
      'tetrahexyldecyl',
      'silanetriol',
      'calcium',
    ],
    cautionPct: 20,
    severity: 'warning',
    reactionRu: 'высокая кислотность может вызывать жжение, покалывание и раздражение',
    reactionEn: 'the high acidity may cause stinging, tingling and irritation',
    rinseOffReduced: true,
  },
  {
    name: 'Glycolic Acid',
    match: ['glycolic acid'],
    casNumbers: ['79-14-1'],
    cautionPct: 12,
    hardCeilingPct: 20,
    severity: 'warning',
    reactionRu: 'может вызывать жжение и шелушение, повышает чувствительность к солнцу',
    reactionEn: 'may cause stinging and peeling and increases sun sensitivity',
    rinseOffReduced: true,
  },
  {
    name: 'Lactic Acid',
    match: ['lactic acid'],
    casNumbers: ['50-21-5'],
    cautionPct: 15,
    hardCeilingPct: 20,
    severity: 'warning',
    reactionRu: 'может вызывать жжение и шелушение, повышает чувствительность к солнцу',
    reactionEn: 'may cause stinging and peeling and increases sun sensitivity',
    rinseOffReduced: true,
  },
  {
    name: 'Mandelic Acid',
    match: ['mandelic acid'],
    casNumbers: ['90-64-2'],
    cautionPct: 20,
    severity: 'info',
    reactionRu: 'при высокой дозе возможно легкое покалывание',
    reactionEn: 'a high dose may cause mild tingling',
    rinseOffReduced: true,
  },
  {
    // 2% leave-on BHA is standard and safe — caution starts above it.
    name: 'Salicylic Acid',
    match: ['salicylic acid'],
    casNumbers: ['69-72-7'],
    cautionPct: 2.5,
    hardCeilingPct: 5,
    severity: 'warning',
    reactionRu: 'высокая доза может пересушивать и раздражать кожу',
    reactionEn: 'a high dose can over-dry and irritate the skin',
    rinseOffReduced: true,
  },
  {
    name: 'Retinol',
    match: ['retinol'],
    casNumbers: ['68-26-8'],
    cautionPct: 1,
    hardCeilingPct: 2,
    severity: 'warning',
    reactionRu: 'сильная ретинизация: шелушение, покраснение и сухость в период адаптации',
    reactionEn: 'strong retinization: peeling, redness and dryness during adaptation',
    rinseOffReduced: true,
  },
  {
    // Retinaldehyde is ~10x more potent than retinol; works at 0.05–0.1%.
    name: 'Retinal',
    match: ['retinal', 'retinaldehyde'],
    casNumbers: ['116-31-4'],
    cautionPct: 0.2,
    severity: 'warning',
    reactionRu: 'сильная ретинизация: шелушение, покраснение и сухость в период адаптации',
    reactionEn: 'strong retinization: peeling, redness and dryness during adaptation',
    rinseOffReduced: true,
  },
  {
    name: 'Benzoyl Peroxide',
    match: ['benzoyl peroxide'],
    casNumbers: ['94-36-0'],
    cautionPct: 5,
    hardCeilingPct: 10,
    severity: 'warning',
    reactionRu: 'сухость, шелушение и раздражение; обесцвечивает ткани и волосы',
    reactionEn: 'dryness, peeling and irritation; bleaches fabrics and hair',
    rinseOffReduced: true,
  },
  {
    name: 'Azelaic Acid',
    match: ['azelaic acid'],
    casNumbers: ['123-99-9'],
    cautionPct: 20,
    severity: 'info',
    reactionRu: 'может вызывать покалывание и зуд в первые недели использования',
    reactionEn: 'may cause tingling and itching during the first weeks of use',
    rinseOffReduced: true,
  },
  {
    name: 'Tranexamic Acid',
    match: ['tranexamic acid'],
    casNumbers: ['1197-18-8'],
    cautionPct: 5,
    severity: 'info',
    reactionRu: 'обычно переносится хорошо, но доза выше типичной рабочей',
    reactionEn: 'usually well tolerated, but the dose is above the typical working level',
    rinseOffReduced: true,
  },
];

/**
 * Find the irritant-dose entry for an ingredient, or undefined when the
 * ingredient is not a curated high-dose reactive active.
 *
 * Accepts a raw or pre-normalized name; normalization is applied internally.
 */
export function findIrritantDoseEntry(
  rawName: string,
  casNumbers?: string | readonly string[],
): IrritantDoseEntry | undefined {
  const name = normalizeIngredientName(rawName);
  const suppliedCas = typeof casNumbers === 'string' ? [casNumbers] : (casNumbers ?? []);
  if (!name && suppliedCas.length === 0) return undefined;

  return IRRITANT_DOSE_REGISTRY.find((entry) => {
    const matches =
      entry.match.some((token) => normalizeIngredientName(token) === name) ||
      suppliedCas.some((cas) => entry.casNumbers?.includes(cas.trim()));
    if (!matches) return false;
    if (entry.exclude?.some((token) => normalizeIngredientName(token) === name)) return false;
    return true;
  });
}

/** Escalate a severity by one step (info -> warning -> high). */
export function escalateSeverity(severity: DoseSeverity): DoseSeverity {
  if (severity === 'info') return 'warning';
  if (severity === 'warning') return 'high';
  return 'high';
}

/** Downgrade a severity by one step (high -> warning -> info). */
export function reduceSeverity(severity: DoseSeverity): DoseSeverity {
  if (severity === 'high') return 'warning';
  if (severity === 'warning') return 'info';
  return 'info';
}
