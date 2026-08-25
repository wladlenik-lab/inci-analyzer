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
    aliases: ['padimate o'],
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

export function findUvFilter(ingredientName: string): CanonicalUvFilter | undefined {
  const lowerName = ingredientName.toLowerCase().trim();
  // Exact alias match first
  for (const filter of UV_FILTER_REGISTRY) {
    if (filter.aliases.includes(lowerName)) {
      return filter;
    }
  }
  // Substring match
  for (const filter of UV_FILTER_REGISTRY) {
    if (filter.aliases.some((alias) => lowerName.includes(alias))) {
      return filter;
    }
  }
  return undefined;
}
