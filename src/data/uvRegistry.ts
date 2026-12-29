import euAnnexVI from './eu-annex-vi.json';

export interface CanonicalUvFilter {
  id: string; // Internal canonical ID
  canonicalName: string; // The preferred display name
  aliases: string[]; // All known aliases and INCI names
  type: 'mineral' | 'chemical';
  generation: 1 | 2 | 3; // 1 = legacy/unstable, 2 = standard, 3 = modern/very stable
  coverage: {
    uvb: boolean;
    uva1: boolean; // Long UVA (340-400 nm)
    uva2: boolean; // Short UVA (320-340 nm)
  };
  safety: {
    reefSafe: boolean;
    endocrineRisk: boolean;
    irritantRisk: boolean; // E.g. avobenzone, oxybenzone
    pregnancyRisk: boolean; // Usually tied to endocrine disruptors or high systemic absorption
  };
  stability: {
    photostable: boolean;
    stabilizesAvobenzone?: boolean; // E.g. octocrylene
    needsStabilizer?: boolean; // E.g. avobenzone
  };
  notes?: string;
  regionRestrictions?: string[]; // e.g., 'Hawaii', 'EU_only'
  casNumbers?: string[];
  ecNumbers?: string[];
  euMaximumConcentration?: string;
  euProductTypes?: string;
  euConditions?: string;
}

export interface UvRegulatoryRecord {
  referenceNumber: string;
  chemicalName: string;
  commonIngredientName: string;
  casNumbers: string[];
  ecNumbers: string[];
  productTypes: string;
  maximumConcentration: string;
  otherConditions: string;
  labelConditions: string;
  identifiedIngredients: string[];
  regulation: string;
}

const ANNEX_VI_RECORDS = (euAnnexVI as { records: UvRegulatoryRecord[] }).records;

function normalizedUvName(name: string): string {
  return name.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

function recordNames(record: UvRegulatoryRecord): string[] {
  return [
    record.commonIngredientName,
    ...record.commonIngredientName.split(/\s*[;/]\s*/),
    ...record.identifiedIngredients,
    ...record.chemicalName.split(';'),
  ]
    .map(normalizedUvName)
    .filter(Boolean);
}

function regulatoryForProfile(filter: CanonicalUvFilter): UvRegulatoryRecord | undefined {
  return firstRecord(
    [filter.canonicalName, ...filter.aliases].map(normalizedUvName),
    filter.casNumbers ?? [],
  );
}

/**
 * Имена и CAS Приложения VI → номер записи. Справочник не меняется, а спрашивают
 * его на каждый ингредиент каждой карточки: без индекса он заново нормализовался
 * при каждом вопросе, и подбор похожих средств замирал на секунды.
 */
const RECORD_BY_NAME = new Map<string, number>();
const RECORD_BY_CAS = new Map<string, number>();
ANNEX_VI_RECORDS.forEach((record, index) => {
  for (const name of recordNames(record)) {
    if (!RECORD_BY_NAME.has(name)) RECORD_BY_NAME.set(name, index);
  }
  for (const cas of record.casNumbers) {
    if (!RECORD_BY_CAS.has(cas)) RECORD_BY_CAS.set(cas, index);
  }
});

/** Первая по порядку запись, совпавшая с любым из имён или CAS. */
function firstRecord(
  names: readonly string[],
  casNumbers: readonly string[],
): UvRegulatoryRecord | undefined {
  let first = Infinity;
  for (const name of names) first = Math.min(first, RECORD_BY_NAME.get(name) ?? Infinity);
  for (const cas of casNumbers) first = Math.min(first, RECORD_BY_CAS.get(cas) ?? Infinity);
  return ANNEX_VI_RECORDS[first];
}

export const UV_FILTER_REGISTRY: CanonicalUvFilter[] = [
  // Mineral Filters
  {
    id: 'zinc_oxide',
    canonicalName: 'Zinc Oxide',
    aliases: ['zinc oxide', 'non-nano zinc oxide'],
    type: 'mineral',
    generation: 3,
    coverage: { uvb: true, uva1: true, uva2: true },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true },
  },
  {
    id: 'titanium_dioxide',
    canonicalName: 'Titanium Dioxide',
    aliases: ['titanium dioxide', 'non-nano titanium dioxide'],
    type: 'mineral',
    generation: 3,
    coverage: { uvb: true, uva1: false, uva2: true }, // Primarily UVB + UVA2
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true },
  },

  // Modern Chemical Filters (Generation 3)
  {
    id: 'tinosorb_s',
    canonicalName: 'Tinosorb S',
    aliases: ['tinosorb s', 'bemotrizinol', 'bis-ethylhexyloxyphenol methoxyphenyl triazine'],
    type: 'chemical',
    generation: 3,
    coverage: { uvb: true, uva1: true, uva2: true },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true, stabilizesAvobenzone: true },
    regionRestrictions: ['EU', 'Asia'],
  },
  {
    id: 'tinosorb_m',
    canonicalName: 'Tinosorb M',
    aliases: ['tinosorb m', 'bisoctrizole', 'methylene bis-benzotriazolyl tetramethylbutylphenol'],
    type: 'chemical',
    generation: 3,
    coverage: { uvb: true, uva1: true, uva2: true },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true, stabilizesAvobenzone: true },
    regionRestrictions: ['EU', 'Asia'],
  },
  {
    id: 'mexoryl_xl',
    canonicalName: 'Mexoryl XL',
    aliases: ['mexoryl xl', 'drometrizole trisiloxane'],
    type: 'chemical',
    generation: 3,
    coverage: { uvb: true, uva1: true, uva2: true },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true, stabilizesAvobenzone: true },
    regionRestrictions: ['EU'],
  },
  {
    id: 'mexoryl_sx',
    canonicalName: 'Mexoryl SX',
    aliases: ['mexoryl sx', 'ecamsule', 'terephthalylidene dicamphor sulfonic acid'],
    type: 'chemical',
    generation: 3,
    coverage: { uvb: true, uva1: true, uva2: true }, // Primarily UVA
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true },
    regionRestrictions: ['EU'],
  },
  {
    id: 'uvinul_a_plus',
    canonicalName: 'Uvinul A Plus',
    aliases: ['uvinul a plus', 'uva plus', 'diethylamino hydroxybenzoyl hexyl benzoate'],
    type: 'chemical',
    generation: 3,
    coverage: { uvb: false, uva1: true, uva2: false },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true },
  },
  {
    id: 'uvinul_t_150',
    canonicalName: 'Uvinul T 150',
    aliases: ['uvinul t 150', 'ethylhexyl triazone', 'octyl triazone'],
    type: 'chemical',
    generation: 3,
    coverage: { uvb: true, uva1: false, uva2: false },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true },
  },
  {
    id: 'iscotrizinol',
    canonicalName: 'Iscotrizinol',
    aliases: ['iscotrizinol', 'uvasorb heb', 'diethylhexyl butamido triazone'],
    type: 'chemical',
    generation: 3,
    coverage: { uvb: true, uva1: false, uva2: true },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true },
  },
  {
    id: 'tris_biphenyl_triazine',
    canonicalName: 'Tinosorb A2B',
    aliases: ['tinosorb a2b', 'tris-biphenyl triazine', 'tris-biphenyl triazine (nano)'],
    type: 'chemical',
    generation: 3,
    coverage: { uvb: true, uva1: false, uva2: true },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true },
    casNumbers: ['31274-51-8'],
    notes: 'EU Annex VI #29; photostable particulate UVB + UVA2 filter (max 10%).',
  },
  {
    id: 'methoxypropylamino_cyclohexenylidene',
    canonicalName: 'Mexoryl 400',
    aliases: ['mexoryl 400', 'mce', 'methoxypropylamino cyclohexenylidene ethoxyethylcyanoacetate'],
    type: 'chemical',
    generation: 3,
    coverage: { uvb: false, uva1: true, uva2: false },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true },
    casNumbers: ['1419401-88-9'],
    notes: 'EU Annex VI #32; ultra-long UVA1 (380-400 nm) photostable filter (max 3%).',
  },
  {
    id: 'phenylene_bis_diphenyltriazine',
    canonicalName: 'TriAsorB',
    aliases: ['triasorb', 'phenylene bis-diphenyltriazine'],
    type: 'chemical',
    generation: 3,
    coverage: { uvb: true, uva1: true, uva2: true },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true },
    casNumbers: ['55514-22-2'],
    notes: 'EU Annex VI #31; broad-spectrum UVB + UVA1 + UVA2 + HEV filter (max 5%).',
  },
  {
    id: 'haa299',
    canonicalName: 'HAA299',
    aliases: [
      'haa299',
      'haa 299',
      'bis-(diethylaminohydroxybenzoyl benzoyl) piperazine',
      'bis-(diethylaminohydroxybenzoyl benzoyl) piperazine (nano)',
    ],
    type: 'chemical',
    generation: 3,
    coverage: { uvb: false, uva1: true, uva2: false },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true },
    casNumbers: ['919803-06-8'],
    notes: 'EU Annex VI #33/#34; photostable UVA1 filter (max 10%).',
  },
  {
    id: 'disodium_phenyl_dibenzimidazole_tetrasulfonate',
    canonicalName: 'Neo Heliopan AP',
    aliases: [
      'neo heliopan ap',
      'bisdisulizole disodium',
      'disodium phenyl dibenzimidazole tetrasulfonate',
    ],
    type: 'chemical',
    generation: 3,
    coverage: { uvb: false, uva1: false, uva2: true },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true },
    casNumbers: ['180898-37-7'],
    notes: 'EU Annex VI #24; water-soluble photostable UVA2 filter (max 10% as acid).',
  },

  // Standard/Legacy Chemical Filters (Generation 2 & 1)
  {
    id: 'avobenzone',
    canonicalName: 'Avobenzone',
    aliases: ['avobenzone', 'butyl methoxydibenzoylmethane', 'parsol 1789'],
    type: 'chemical',
    generation: 2,
    coverage: { uvb: false, uva1: true, uva2: true },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: true, pregnancyRisk: false },
    stability: { photostable: false, needsStabilizer: true },
  },
  {
    id: 'octocrylene',
    canonicalName: 'Octocrylene',
    aliases: ['octocrylene'],
    type: 'chemical',
    generation: 2,
    coverage: { uvb: true, uva1: false, uva2: true },
    safety: { reefSafe: false, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false }, // Often restricted for coral reefs
    stability: { photostable: true, stabilizesAvobenzone: true },
  },
  {
    id: 'octinoxate',
    canonicalName: 'Octinoxate',
    aliases: ['octinoxate', 'octyl methoxycinnamate', 'ethylhexyl methoxycinnamate'],
    type: 'chemical',
    generation: 1,
    coverage: { uvb: true, uva1: false, uva2: false },
    safety: { reefSafe: false, endocrineRisk: true, irritantRisk: false, pregnancyRisk: true },
    stability: { photostable: false },
    regionRestrictions: ['Hawaii', 'Palau', 'US Virgin Islands'],
  },
  {
    id: 'homosalate',
    canonicalName: 'Homosalate',
    aliases: ['homosalate'],
    type: 'chemical',
    generation: 2,
    coverage: { uvb: true, uva1: false, uva2: false },
    safety: { reefSafe: true, endocrineRisk: true, irritantRisk: false, pregnancyRisk: true },
    stability: { photostable: true },
  },
  {
    id: 'octisalate',
    canonicalName: 'Octisalate',
    aliases: ['octisalate', 'octyl salicylate', 'ethylhexyl salicylate'],
    type: 'chemical',
    generation: 2,
    coverage: { uvb: true, uva1: false, uva2: false },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true },
  },
  {
    id: 'ensulizole',
    canonicalName: 'Ensulizole',
    aliases: ['ensulizole', 'phenylbenzimidazole sulfonic acid'],
    type: 'chemical',
    generation: 2,
    coverage: { uvb: true, uva1: false, uva2: false },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true },
  },
  {
    id: 'oxybenzone',
    canonicalName: 'Oxybenzone',
    aliases: ['oxybenzone', 'benzophenone-3'],
    type: 'chemical',
    generation: 1,
    coverage: { uvb: true, uva1: false, uva2: true },
    safety: { reefSafe: false, endocrineRisk: true, irritantRisk: true, pregnancyRisk: true },
    stability: { photostable: true },
    regionRestrictions: ['Hawaii', 'Palau', 'Key West'],
  },
  {
    id: 'sulisobenzone',
    canonicalName: 'Sulisobenzone',
    aliases: ['sulisobenzone', 'benzophenone-4'],
    type: 'chemical',
    generation: 1,
    coverage: { uvb: true, uva1: false, uva2: true },
    safety: { reefSafe: true, endocrineRisk: true, irritantRisk: true, pregnancyRisk: true },
    stability: { photostable: true },
  },
  {
    id: 'padimate_o',
    canonicalName: 'Padimate O',
    aliases: ['padimate o', 'ethylhexyl dimethyl paba'],
    type: 'chemical',
    generation: 1,
    coverage: { uvb: true, uva1: false, uva2: false },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true },
  },
  {
    id: 'isoamyl_p_methoxycinnamate',
    canonicalName: 'Isoamyl p-Methoxycinnamate',
    aliases: ['isoamyl p-methoxycinnamate', 'amiloxate'],
    type: 'chemical',
    generation: 2,
    coverage: { uvb: true, uva1: false, uva2: false },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true },
  },
  {
    id: 'polysilicone_15',
    canonicalName: 'Polysilicone-15',
    aliases: ['polysilicone-15', 'parsol slx'],
    type: 'chemical',
    generation: 3,
    coverage: { uvb: true, uva1: false, uva2: false },
    safety: { reefSafe: true, endocrineRisk: false, irritantRisk: false, pregnancyRisk: false },
    stability: { photostable: true },
  },
  {
    id: '4_methylbenzylidene_camphor',
    canonicalName: '4-Methylbenzylidene Camphor',
    aliases: ['4-methylbenzylidene camphor', 'enzacamene'],
    type: 'chemical',
    generation: 1,
    coverage: { uvb: true, uva1: false, uva2: false },
    safety: { reefSafe: false, endocrineRisk: true, irritantRisk: false, pregnancyRisk: true },
    stability: { photostable: true, stabilizesAvobenzone: true },
    regionRestrictions: ['EU', 'Thailand', 'Palau'],
  },
];

// CosIng Annex VI identifiers and limits are authoritative here. Enrich the
// curated spectrum/safety profiles with current identifiers and restrictions.
for (const filter of UV_FILTER_REGISTRY) {
  const record = regulatoryForProfile(filter);
  if (!record) continue;
  filter.casNumbers = record.casNumbers;
  filter.ecNumbers = record.ecNumbers;
  filter.euMaximumConcentration = record.maximumConcentration;
  filter.euProductTypes = record.productTypes;
  filter.euConditions = [record.otherConditions, record.labelConditions].filter(Boolean).join('\n');
}

const CURATED_BY_NAME = new Map<string, CanonicalUvFilter>();
for (const filter of UV_FILTER_REGISTRY) {
  for (const alias of [filter.canonicalName, ...filter.aliases]) {
    const name = normalizedUvName(alias);
    if (!CURATED_BY_NAME.has(name)) CURATED_BY_NAME.set(name, filter);
  }
}

export function findUvFilter(ingredientName: string): CanonicalUvFilter | undefined {
  const name = normalizedUvName(ingredientName);
  if (!name) return undefined;
  const curated = CURATED_BY_NAME.get(name);
  if (curated) return curated;

  // Some CosIng inventory rows use the full chemical name plus a common name,
  // while Annex VI identifies the INCI/common name. Resolve an exact Annex VI
  // row to its curated profile through that record; never use substring tests.
  const record = firstRecord([name], []);
  if (!record) return undefined;
  return UV_FILTER_REGISTRY.find((filter) => {
    const profileRecord = regulatoryForProfile(filter);
    return profileRecord?.casNumbers.some((cas) => record.casNumbers.includes(cas)) ?? false;
  });
}

/** Official UV identity check (exact INCI/common name or exact CAS). */
export function isUvFilterIdentity(
  ingredientName: string,
  casNumbers?: string | readonly string[],
): boolean {
  return (
    findUvFilter(ingredientName) !== undefined ||
    findUvRegulatoryRecord(ingredientName, casNumbers) !== undefined
  );
}

export function findUvRegulatoryRecord(
  ingredientName: string,
  casNumbers?: string | readonly string[],
): UvRegulatoryRecord | undefined {
  const values = typeof casNumbers === 'string' ? [casNumbers] : (casNumbers ?? []);
  return firstRecord(
    [normalizedUvName(ingredientName)],
    values.map((cas) => cas.trim()),
  );
}
