/**
 * Canonical ingredient classes + class×class compatibility matrix.
 *
 * Free-text `conflict.with` matching misses constantly because COSING names
 * vary wildly ("Benzoic acid, 2-hydroxy-" = salicylic acid). Instead we map
 * ingredients to canonical classes and keep one source of truth for
 * cross-class verdicts — used by the combine/compare/routine builders.
 */

export type ConflictSeverity = 'low' | 'medium' | 'high';

export interface ClassVerdict {
  severity: ConflictSeverity;
  reasonRu: string;
  reasonEn: string;
}

// ─── Ingredient → class mapping ───────────────────────────────────────────────
// Keys are canonical overlay names / aliases, lowercase.

const INGREDIENT_CLASSES: Record<string, string> = {
  // retinoids
  retinol: 'retinoids',
  retinal: 'retinoids',
  retinaldehyde: 'retinoids',
  'retinyl palmitate': 'retinoids',
  adapalene: 'retinoids',
  tretinoin: 'retinoids',
  'retinyl acetate': 'retinoids',
  'retinyl linoleate': 'retinoids',
  'vitamin a': 'retinoids',
  // vitamin C
  'vitamin c': 'vitamin_c',
  'ascorbic acid': 'vitamin_c',
  'l-ascorbic acid': 'vitamin_c',
  'sodium ascorbyl phosphate': 'vitamin_c',
  'ascorbyl glucoside': 'vitamin_c',
  'tetrahexyldecyl ascorbate': 'vitamin_c',
  'magnesium ascorbyl phosphate': 'vitamin_c',
  '3-o-ethyl ascorbic acid': 'vitamin_c',
  // exfoliating acids (AHA/BHA/PHA)
  'salicylic acid': 'acids',
  'glycolic acid': 'acids',
  'lactic acid': 'acids',
  'mandelic acid': 'acids',
  'malic acid': 'acids',
  'tartaric acid': 'acids',
  'citric acid': 'acids',
  'pyruvic acid': 'acids',
  gluconolactone: 'acids',
  'lactobionic acid': 'acids',
  'betaine salicylate': 'acids',
  'willow bark extract': 'acids',
  // benzoyl peroxide
  'benzoyl peroxide': 'bpo',
  // copper peptides
  'copper peptide': 'copper_peptides',
  'copper peptides': 'copper_peptides',
  'copper tripeptide-1': 'copper_peptides',
};

/** Substring fallbacks for names not listed above (COSING variants). */
const CLASS_SUBSTRINGS: Array<[string, string]> = [
  ['retin', 'retinoids'],
  ['ascorb', 'vitamin_c'],
  ['benzoyl peroxide', 'bpo'],
  ['copper tripeptide', 'copper_peptides'],
];

/** Resolve the canonical class of an ingredient name, or null. */
export function getClassOf(name: string): string | null {
  const n = name.toLowerCase().trim();
  if (INGREDIENT_CLASSES[n]) return INGREDIENT_CLASSES[n];
  for (const [sub, cls] of CLASS_SUBSTRINGS) {
    if (n.includes(sub)) return cls;
  }
  return null;
}

// ─── Class × class matrix ─────────────────────────────────────────────────────

const MATRIX: Record<string, ClassVerdict> = {
  'retinoids|acids': {
    severity: 'medium',
    reasonRu:
      'Ретиноиды + кислоты = чрезмерное отшелушивание, сухость и раздражение. Чередуйте через день или разводите по разным вечерам.',
    reasonEn:
      'Retinoids + acids = over-exfoliation, dryness and irritation. Alternate every other day or use on separate evenings.',
  },
  'retinoids|bpo': {
    severity: 'high',
    reasonRu:
      'Бензоилпероксид инактивирует большинство ретиноидов и сильно раздражает кожу при совместном использовании. Не используйте вместе.',
    reasonEn:
      'Benzoyl peroxide inactivates most retinoids and strongly irritates skin when used together. Do not use together.',
  },
  'retinoids|vitamin_c': {
    severity: 'medium',
    reasonRu:
      'Разные оптимальные pH и риск раздражения. Разводите по времени: витамин C утром, ретиноиды вечером.',
    reasonEn:
      'Different optimal pH and irritation risk. Separate by time: vitamin C in the morning, retinoids in the evening.',
  },
  'retinoids|copper_peptides': {
    severity: 'medium',
    reasonRu:
      'Ретиноиды могут разрушать пептидные комплексы и снижать их эффективность. Используйте в разные дни.',
    reasonEn:
      'Retinoids can break down peptide complexes and reduce their efficacy. Use on different days.',
  },
  'vitamin_c|acids': {
    severity: 'medium',
    reasonRu:
      'Кислоты усиливают раздражение от L-аскорбиновой кислоты и могут дестабилизировать формулу. Разделяйте по времени или используйте через день.',
    reasonEn:
      'Acids increase irritation from L-ascorbic acid and can destabilize the formula. Separate by time or use on alternating days.',
  },
  'vitamin_c|copper_peptides': {
    severity: 'medium',
    reasonRu:
      'Витамин C может окислять медные пептиды и снижать их эффект. Используйте в разные этапы рутины.',
    reasonEn:
      'Vitamin C can oxidize copper peptides and reduce their effect. Use at different stages of the routine.',
  },
  'acids|acids': {
    severity: 'medium',
    reasonRu:
      'Несколько отшелушивающих кислот одновременно = риск повреждения барьера. Выберите одну и держите умеренную частоту.',
    reasonEn:
      'Several exfoliating acids at once = risk of barrier damage. Pick one and keep a moderate frequency.',
  },
  'acids|bpo': {
    severity: 'medium',
    reasonRu:
      'Совместное использование кислот и бензоилпероксида усиливает сухость и раздражение. Разделяйте по времени.',
    reasonEn:
      'Using acids with benzoyl peroxide increases dryness and irritation. Separate by time of day.',
  },
};

/**
 * Get the cross-class verdict for two ingredient names.
 * Returns null when either ingredient has no class or the pair is not in the matrix
 * (absence from the matrix means "no known class-level conflict").
 */
export function getClassVerdict(a: string, b: string): ClassVerdict | null {
  const ca = getClassOf(a);
  const cb = getClassOf(b);
  if (!ca || !cb || ca === cb) return ca === cb && ca === 'acids' ? MATRIX['acids|acids'] : null;
  return MATRIX[`${ca}|${cb}`] ?? MATRIX[`${cb}|${ca}`] ?? null;
}

/**
 * Check whether two ingredient names conflict — first via overlay free-text
 * entries (already provided), then via the class matrix as a safety net.
 */
export function classVerdictFor(aName: string, bName: string): ClassVerdict | null {
  return getClassVerdict(aName, bName);
}

/** Canonical class list — used to expand overlay conflicts bidirectionally. */
export function classesForName(name: string): string[] {
  const cls = getClassOf(name);
  return cls ? [cls] : [];
}
