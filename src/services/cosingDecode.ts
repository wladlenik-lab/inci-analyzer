/**
 * cosingDecode.ts
 *
 * Pure transform of the compact COSING 2026 payload into enriched
 * IngredientDBEntry[] plus the lookup indexes. Shared by the Web Worker
 * (cosingWorker.ts, the fast path) and the main-thread fallback in
 * cosingLoader.ts, so both produce identical results.
 *
 * Kept free of DOM / resolver imports so it can run inside a Worker.
 */

import {
  IngredientDBEntry,
  IngredientCategory,
  SkinTypeFit,
  EvidenceTier,
} from '../data/ingredientsDatabase';
import { normalizeIngredientFunctions, normalizeIngredientName } from '../data/ingestRegistry';
import { findUvFilter } from '../data/uvRegistry';
import { getFamilyKnowledgeOverlayEntry } from './ingredientFamilyDossiers';
import {
  getIngredientFamilyCategory as getSignalFamilyCategory,
  getIngredientFamilyFunctions as getSignalFamilyFunctions,
  getIngredientFamilySkinFit as getSignalFamilySkinFit,
  getKnowledgeOverlayFamilyKey as getSignalKnowledgeOverlayFamilyKey,
} from './ingredientSignalFamilies';
import { applyHairEnrichment } from '../data/hairEnrichmentOverlay';
import { findSafetyFlags } from '../data/safetyFlagRegistry';

const DEFAULT_SKIN_FIT: SkinTypeFit = { oily: 0, dry: 0, sensitive: 0, acne: 0 };

/**
 * COSING function overrides for known misclassifications.
 * The official COSING 2026 registry assigns incorrect/missing functions
 * to some popular botanical ingredients. These overrides correct them
 * at load time so analysis results are accurate.
 */
const FUNCTION_OVERRIDES: Record<string, string[]> = {
  'melaleuca alternifolia leaf extract': ['anti_acne', 'antimicrobial', 'soothing', 'antioxidant'],
  'melaleuca alternifolia leaf oil': ['anti_acne', 'antimicrobial', 'soothing', 'antioxidant'],
  'melaleuca alternifolia extract': ['anti_acne', 'antimicrobial', 'soothing', 'antioxidant'],
  'melaleuca alternifolia flower/leaf/stem extract': [
    'anti_acne',
    'antimicrobial',
    'soothing',
    'antioxidant',
  ],
  // Green tea extract is an antioxidant — NOT a UV filter
  'camellia sinensis leaf extract': ['antioxidant', 'soothing', 'astringent', 'barrier_repair'],
  // COSING raw export incorrectly marks cholesterol as a UV filter.
  cholesterol: ['barrier_repair', 'emollient', 'emulsifying'],
  // Popular extracts and ferments misclassified in raw COSING
  'centella asiatica extract': ['soothing', 'barrier_repair', 'antioxidant'],
  'asiatic acid': ['soothing', 'barrier_repair', 'antioxidant'],
  'madecassic acid': ['soothing', 'barrier_repair', 'antioxidant'],
  asiaticoside: ['soothing', 'barrier_repair', 'antioxidant'],
  madecassoside: ['soothing', 'barrier_repair', 'antioxidant'],
  'rosmarinus officinalis leaf extract': ['antioxidant', 'soothing', 'antimicrobial'],
  'aloe barbadensis leaf juice': ['soothing', 'hydration', 'barrier_repair'],
  'snail secretion filtrate': ['soothing', 'hydration', 'barrier_repair'],
  'bifida ferment lysate': ['barrier_repair', 'soothing', 'anti_aging'],
  'galactomyces ferment filtrate': ['hydration', 'brightening', 'sebum_control'],
  'palmitoyl grapevine shoot extract': ['antioxidant', 'brightening', 'soothing'],
  'microcrystalline cellulose': ['absorbent', 'viscosity_controlling'],
  // Peptides and anti-aging actives
  'tripeptide-1': ['anti_aging'],
  'palmitoyl tripeptide-1': ['anti_aging'],
  'nonapeptide-1': ['anti_aging'],
  'hexapeptide-9': ['anti_aging'],
  'dipeptide-2': ['anti_aging'],
  'copper tripeptide-1': ['anti_aging', 'barrier_repair'],
  'acetyl tetrapeptide-5': ['anti_aging'],
  'acetyl hexapeptide-8': ['anti_aging'],
  'palmitoyl pentapeptide-4': ['anti_aging'],
  adenosine: ['anti_aging'],
  'hydrolyzed sponge': ['anti_aging', 'exfoliation', 'cell_renewal'],
  'hydrolyzed elastin': ['anti_aging', 'hydration'],
  tocopherol: ['antioxidant'],
  // Squalane: COSING only lists 'emollient'+'conditioning', missing key skin functions
  squalane: ['moisturizing', 'barrier_repair', 'emollient'],
};

/**
 * COSING category overrides for entries where the official category is wrong.
 */
const CATEGORY_OVERRIDES: Record<string, IngredientCategory> = {
  'melaleuca alternifolia leaf extract': 'botanical',
  'melaleuca alternifolia extract': 'botanical',
  'melaleuca alternifolia flower/leaf/stem extract': 'botanical',
  'camellia sinensis leaf extract': 'botanical',
  cholesterol: 'emollient',
  'lactobacillus/camellia sinensis catechins/gelidium crinale/laminaria japonica/monostroma nitidum/resveratrol ferment fitrate':
    'active',
  'pseudozyma epicola/camellia sinensis seed oil/glucose/malt extract/soybean flour/yeast extract ferment filtrate':
    'botanical',
  'centella asiatica extract': 'botanical',
  'asiatic acid': 'active',
  'madecassic acid': 'active',
  asiaticoside: 'active',
  madecassoside: 'active',
  'rosmarinus officinalis leaf extract': 'botanical',
  'aloe barbadensis leaf juice': 'botanical',
  'snail secretion filtrate': 'active',
  'bifida ferment lysate': 'active',
  'galactomyces ferment filtrate': 'active',
  carbomer: 'additive',
  'xanthan gum': 'additive',
  hydroxyethylcellulose: 'additive',
  caffeine: 'active',
  // Антисеборейные/противогрибковые активы кожи головы: COSING относит их к
  // other/preservative, из-за чего они не попадали в activeSignals и скальп-dose
  // проверка не срабатывала. Это полноценные активы антиперхотных средств.
  ketoconazole: 'active',
  'zinc pyrithione': 'active',
  'piroctone olamine': 'active',
  'palmitoyl grapevine shoot extract': 'botanical',
  'microcrystalline cellulose': 'other',
  'tripeptide-1': 'peptide',
  'palmitoyl tripeptide-1': 'peptide',
  'nonapeptide-1': 'peptide',
  'hexapeptide-9': 'peptide',
  'dipeptide-2': 'peptide',
  'copper tripeptide-1': 'peptide',
  'acetyl tetrapeptide-5': 'peptide',
  'acetyl hexapeptide-8': 'peptide',
  'palmitoyl pentapeptide-4': 'peptide',
  adenosine: 'active',
  'hydrolyzed sponge': 'active',
  'hydrolyzed elastin': 'active',
  tocopherol: 'antioxidant',
  bakuchiol: 'active',
  'glycyrrhetinic acid': 'active',
  'zinc gluconate': 'active',
  tromethamine: 'additive',
  'dipropylene glycol': 'other',
  'peg-6 caprylic/capric glycerides': 'surfactant',
  'mineral water': 'other',
  ectoin: 'soothing',
  inulin: 'humectant',
  'alpha-glucan oligosaccharide': 'humectant',
  'sodium hyaluronate crosspolymer': 'humectant',
  astaxanthin: 'antioxidant',
  carnosine: 'antioxidant',
  melatonin: 'antioxidant',
  quercetin: 'antioxidant',
  idebenone: 'antioxidant',
};

// ── Knowledge overlay types (ingredient-knowledge.json) ──────────────────────

export interface KnowledgeOverlayEntry {
  workingConcentrations?: { min: number | null; max: number | null; typical: string };
  comedogenic?: number;
  pregnancySafe?: boolean;
  /** Для различения «актив vs технологический компонент» (см. auxiliaryIngredients). */
  bestFor?: string[];
  conflicts?: Array<{ with: string; reason: string; reasonEn?: string; severity?: string }>;
  synergies?: Array<{ with: string; reason: string; reasonEn?: string }>;
  // Волна 1 (схема v2): provenance курируемой записи (для честного бейджа и аудита).
  source?: string;
  evidenceGrade?: 'A' | 'B' | 'C';
  lastReviewed?: string;
  classInferred?: boolean;
}

/** INCI names that should inherit another knowledge-overlay entry. */
const KNOWLEDGE_OVERLAY_ALIASES: Record<string, string> = {
  'ascorbic acid': 'l-ascorbic acid',
};

const GENERIC_OVERLAY_ONLY_KEYS = new Set([
  'peptides',
  'copper peptide',
  'growth factors',
  'postbiotic ferments',
]);

function resolveKnowledgeOverlayKey(
  nameLower: string,
  overlay: Record<string, KnowledgeOverlayEntry>,
): string | undefined {
  const exactAlias = KNOWLEDGE_OVERLAY_ALIASES[nameLower];
  if (exactAlias && overlay[exactAlias]) return exactAlias;
  const familyKey = getSignalKnowledgeOverlayFamilyKey(nameLower);
  if (familyKey && overlay[familyKey]) return familyKey;
  return undefined;
}

function sanitizeFunctions(nameLower: string, functions: string[]): string[] {
  const normalized = normalizeIngredientFunctions(functions);
  if (!normalized.includes('uv_protection')) return normalized;
  return findUvFilter(nameLower) ? normalized : normalized.filter((fn) => fn !== 'uv_protection');
}

function resolveFunctions(nameLower: string, fallback: string[]): string[] {
  if (FUNCTION_OVERRIDES[nameLower]) {
    return sanitizeFunctions(nameLower, FUNCTION_OVERRIDES[nameLower]);
  }
  const familyFunctions = getSignalFamilyFunctions(nameLower);
  if (familyFunctions.length > 0) {
    return sanitizeFunctions(nameLower, [...familyFunctions, ...fallback]);
  }
  return sanitizeFunctions(nameLower, fallback);
}

function resolveCategory(nameLower: string, fallback: IngredientCategory): IngredientCategory {
  return CATEGORY_OVERRIDES[nameLower] ?? getSignalFamilyCategory(nameLower) ?? fallback;
}

/** Hardcoded overrides for popular ingredients so skin-type fit is not neutral. */
const SKIN_FIT_OVERRIDES: Record<string, SkinTypeFit> = {
  niacinamide: { oily: 1, dry: 1, sensitive: 1, acne: 1 },
  'hyaluronic acid': { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  'sodium hyaluronate': { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  retinol: { oily: 1, dry: 1, sensitive: -1, acne: 1 },
  glycerin: { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  squalane: { oily: 1, dry: 1, sensitive: 1, acne: 1 },
  'ceramide np': { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  'ceramide ap': { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  'ceramide eop': { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  panthenol: { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  'centella asiatica extract': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  'asiatic acid': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  'madecassic acid': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  asiaticoside: { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  madecassoside: { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  'salicylic acid': { oily: 1, dry: -1, sensitive: -1, acne: 1 },
  'benzoyl peroxide': { oily: 1, dry: -1, sensitive: -1, acne: 1 },
  'alcohol denat.': { oily: 1, dry: -1, sensitive: -1, acne: 1 },
  alcohol: { oily: 1, dry: -1, sensitive: -1, acne: 1 },
  fragrance: { oily: 0, dry: 0, sensitive: -1, acne: 0 },
  parfum: { oily: 0, dry: 0, sensitive: -1, acne: 0 },
  'mineral oil': { oily: -1, dry: 1, sensitive: 1, acne: -1 },
  'coconut oil': { oily: -1, dry: 1, sensitive: -1, acne: -1 },
  'melaleuca alternifolia leaf oil': { oily: 1, dry: 0, sensitive: 0, acne: 1 },
  'melaleuca alternifolia leaf extract': { oily: 1, dry: 0, sensitive: -1, acne: 1 },
  'melaleuca alternifolia extract': { oily: 1, dry: 0, sensitive: -1, acne: 1 },
  'tea tree oil': { oily: 1, dry: 0, sensitive: 0, acne: 1 },
  'tea tree extract': { oily: 1, dry: 0, sensitive: -1, acne: 1 },
  'ascorbic acid': { oily: 1, dry: 0, sensitive: -1, acne: 1 },
  'l-ascorbic acid': { oily: 1, dry: 0, sensitive: -1, acne: 1 },
  'glycolic acid': { oily: 1, dry: -1, sensitive: -1, acne: 1 },
  'lactic acid': { oily: 1, dry: 1, sensitive: 1, acne: 1 },
  allantoin: { oily: 0, dry: 1, sensitive: 1, acne: 1 },
  bisabolol: { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  'zinc oxide': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  'zinc pca': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  urea: { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  collagen: { oily: 0, dry: 1, sensitive: 0, acne: 0 },
  peptide: { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  'titanium dioxide': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  avobenzone: { oily: 0, dry: 0, sensitive: -1, acne: 0 },
  octinoxate: { oily: 0, dry: 0, sensitive: -1, acne: 0 },
  bht: { oily: 0, dry: 0, sensitive: -1, acne: 0 },
  dimethicone: { oily: -1, dry: 1, sensitive: 0, acne: 0 },
  'cetearyl alcohol': { oily: 0, dry: 1, sensitive: 0, acne: 0 },
  'cetyl alcohol': { oily: 0, dry: 1, sensitive: 0, acne: 0 },
  'stearyl alcohol': { oily: 0, dry: 1, sensitive: 0, acne: 0 },
  cholesterol: { oily: 0, dry: 1, sensitive: 1, acne: 1 },
  phytosphingosine: { oily: 0, dry: 1, sensitive: 1, acne: 1 },
  'camellia sinensis leaf extract': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  'green tea extract': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  'epigallocatechin gallate': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  adenosine: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
  'dipotassium glycyrrhizate': { oily: 0, dry: 0, sensitive: 1, acne: 1 },
};

function resolveSkinFit(nameLower: string): SkinTypeFit {
  return SKIN_FIT_OVERRIDES[nameLower] ?? getSignalFamilySkinFit(nameLower) ?? DEFAULT_SKIN_FIT;
}

function mergeKnowledgeIntoEntry(entry: IngredientDBEntry, knowledge: KnowledgeOverlayEntry): void {
  if (knowledge.workingConcentrations?.min != null && entry.minEffectivePct == null) {
    entry.minEffectivePct = knowledge.workingConcentrations.min;
  }
  if (knowledge.workingConcentrations?.max != null && entry.maxSafePct == null) {
    entry.maxSafePct = knowledge.workingConcentrations.max;
  }
  if (knowledge.workingConcentrations?.typical && !entry.typicalConcentration) {
    entry.typicalConcentration = knowledge.workingConcentrations.typical;
  }
  if (knowledge.pregnancySafe != null && entry.pregnancySafe == null) {
    entry.pregnancySafe = knowledge.pregnancySafe;
  }
  if (knowledge.comedogenic != null && entry.comedogenic == null) {
    entry.comedogenic = knowledge.comedogenic;
  }
  // Заявленная польза переносится из курируемой базы: без неё не отличить
  // актив от технологического компонента (у соли функции только
  // вспомогательные, а в «Активы и их дозы» её поднимает категория COSING).
  if (knowledge.bestFor?.length && !entry.bestFor?.length) {
    entry.bestFor = [...new Set(knowledge.bestFor)];
  }
  if (knowledge.conflicts?.length) {
    entry.conflicts = [...new Set([...entry.conflicts, ...knowledge.conflicts.map((c) => c.with)])];
    entry.interactions = entry.interactions ?? { conflicts: [], synergies: [] };
    for (const c of knowledge.conflicts) {
      if (
        !entry.interactions.conflicts.some((x) => x.with.toLowerCase() === c.with.toLowerCase())
      ) {
        entry.interactions.conflicts.push({
          with: c.with,
          reason: c.reason,
          reasonEn: c.reasonEn,
          severity: normalizeSeverity(c.severity),
        });
      }
    }
  }
  if (knowledge.synergies?.length) {
    entry.synergies = [...new Set([...entry.synergies, ...knowledge.synergies.map((s) => s.with)])];
    entry.interactions = entry.interactions ?? { conflicts: [], synergies: [] };
    for (const s of knowledge.synergies) {
      if (
        !entry.interactions.synergies.some((x) => x.with.toLowerCase() === s.with.toLowerCase())
      ) {
        entry.interactions.synergies.push({ with: s.with, reason: s.reason, reasonEn: s.reasonEn });
      }
    }
  }
}

const TIER_RANK: Record<EvidenceTier, number> = {
  registry_only: 0,
  class_inferred: 1,
  expert: 2,
};

/** Повысить уровень достоверности записи (expert > class_inferred > registry_only). */
function applyTier(entry: IngredientDBEntry, tier: EvidenceTier): void {
  const current = entry.evidenceTier ?? 'registry_only';
  if (TIER_RANK[tier] > TIER_RANK[current]) entry.evidenceTier = tier;
  entry.verified = entry.evidenceTier === 'expert';
}

function normalizeSeverity(sev?: string): 'low' | 'medium' | 'high' | undefined {
  return sev === 'low' || sev === 'medium' || sev === 'high' ? sev : undefined;
}

/**
 * Определить источник знания и его уровень достоверности (Волна 0).
 * Точное имя/синоним в overlay → expert; родовое семейство/класс (пептиды, ферменты)
 * → class_inferred. Это не даёт regex-наследованию выглядеть как экспертный факт.
 */
function classifyKnowledgeSource(
  nameLower: string,
  overlay: Record<string, KnowledgeOverlayEntry>,
): { knowledge?: KnowledgeOverlayEntry; tier: EvidenceTier; matchedKey?: string } {
  if (overlay[nameLower])
    return { knowledge: overlay[nameLower], tier: 'expert', matchedKey: nameLower };
  // COSING хранит часть имён с trailing-точкой («Alcohol Denat.»), а overlay-ключи —
  // без неё («alcohol denat»). Без нормализации такие курируемые записи молча не применялись.
  const stripped = nameLower.replace(/\.+$/, '');
  if (stripped !== nameLower && overlay[stripped])
    return { knowledge: overlay[stripped], tier: 'expert', matchedKey: stripped };
  const exactAlias = KNOWLEDGE_OVERLAY_ALIASES[nameLower];
  if (exactAlias && overlay[exactAlias])
    return { knowledge: overlay[exactAlias], tier: 'expert', matchedKey: exactAlias };
  const familyKey = getSignalKnowledgeOverlayFamilyKey(nameLower);
  if (familyKey && overlay[familyKey])
    return { knowledge: overlay[familyKey], tier: 'class_inferred', matchedKey: familyKey };
  const family = getFamilyKnowledgeOverlayEntry(nameLower);
  if (family) return { knowledge: family, tier: 'class_inferred' };
  return { tier: 'registry_only' };
}

function applyKnowledgeOverlay(
  entries: IngredientDBEntry[],
  overlay: Record<string, KnowledgeOverlayEntry>,
): IngredientDBEntry[] {
  const processed = new Set<string>();

  for (const entry of entries) {
    const nameLower = entry.name.toLowerCase();
    const familyKnowledge = getFamilyKnowledgeOverlayEntry(nameLower);
    const { knowledge, tier, matchedKey } = classifyKnowledgeSource(nameLower, overlay);

    if (!knowledge) continue;

    processed.add(nameLower);
    if (matchedKey) processed.add(matchedKey.toLowerCase());
    const aliasKey = resolveKnowledgeOverlayKey(nameLower, overlay);
    if (aliasKey) processed.add(aliasKey.toLowerCase());
    mergeKnowledgeIntoEntry(entry, knowledge);
    if (familyKnowledge && familyKnowledge !== knowledge) {
      mergeKnowledgeIntoEntry(entry, familyKnowledge);
    }
    applyTier(entry, tier);
  }

  for (const [alias, canonicalKey] of Object.entries(KNOWLEDGE_OVERLAY_ALIASES)) {
    const entry = entries.find((item) => item.name.toLowerCase() === alias.toLowerCase());
    const knowledge = overlay[canonicalKey];
    if (!entry || !knowledge) continue;
    mergeKnowledgeIntoEntry(entry, knowledge);
    applyTier(entry, 'expert');
    processed.add(canonicalKey.toLowerCase());
  }

  const synthetic: IngredientDBEntry[] = [];
  for (const [key, knowledge] of Object.entries(overlay)) {
    if (GENERIC_OVERLAY_ONLY_KEYS.has(key.toLowerCase())) continue;
    if (processed.has(key.toLowerCase())) continue;
    synthetic.push(buildSyntheticEntry(key, knowledge));
  }

  return [...entries, ...synthetic];
}

/** Infer category from ingredient name for synthetic entries. */
function inferCategory(name: string): IngredientCategory {
  const n = name.toLowerCase();
  if (/oil|butter|squalane|lanolin/.test(n)) return 'emollient';
  if (/extract|mucin|propolis|mugwort|willow bark|licorice|rice|aloe/.test(n)) return 'botanical';
  if (/peptide|copper/.test(n)) return 'peptide';
  if (/fragrance|parfum/.test(n)) return 'fragrance';
  if (/zinc oxide|titanium/.test(n)) return 'uv_filter';
  if (/alcohol denat/.test(n)) return 'other';
  return 'active';
}

function buildSyntheticEntry(name: string, k: KnowledgeOverlayEntry): IngredientDBEntry {
  const prettyName = name
    .split(' ')
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
  const nameLower = name.toLowerCase();
  return {
    name: prettyName,
    aliases: [name],
    category: resolveCategory(nameLower, inferCategory(name)),
    rating: 'good',
    pregnancySafe: k.pregnancySafe ?? null,
    comedogenic: k.comedogenic ?? null,
    functions: resolveFunctions(nameLower, []),
    bestFor: k.bestFor ? [...new Set(k.bestFor)] : [],
    conflicts: k.conflicts?.map((c) => c.with) ?? [],
    synergies: k.synergies?.map((s) => s.with) ?? [],
    interactions: {
      conflicts: (k.conflicts ?? []).map((c) => ({
        with: c.with,
        reason: c.reason,
        reasonEn: c.reasonEn,
        severity: normalizeSeverity(c.severity),
      })),
      synergies: (k.synergies ?? []).map((s) => ({
        with: s.with,
        reason: s.reason,
        reasonEn: s.reasonEn,
      })),
    },
    skinTypeFit: resolveSkinFit(nameLower),
    uvFilterGeneration: null,
    minEffectivePct: k.workingConcentrations?.min ?? null,
    maxSafePct: k.workingConcentrations?.max ?? null,
    typicalConcentration: k.workingConcentrations?.typical ?? '',
    fungalAcneSafe: null,
    endocrineDisruptor: null,
    carcinogenFlag: null,
    allergenFlag: null,
    description: '',
    notes: 'synthetic entry from knowledge overlay',
    source: 'knowledge',
    tier: 3,
    verified: true,
    evidenceTier: 'expert',
  };
}

/** Compact entry as stored in cosing-compiled.json */
export interface CompactEntry {
  n: string;
  a: string[];
  c: string;
  r: string;
  p: boolean | null;
  d: number | null;
  f: string[];
  x: string[];
  s: string[];
  u: number | null;
  g: boolean | null;
  t: string;
}

function decodeCompact(e: CompactEntry): IngredientDBEntry {
  const rawAliases = e.a || [];
  // COSING в `name` иногда хранит химический синоним (IUPAC/CAS) вместо
  // канонического INCI: «2-Phenoxyethanol», «Benzoic acid, 2-hydroxy-». Такое
  // имя ломает и отображение, и все матчинги по имени (маркеры кислот/активов в
  // universalScore, оверлеи знаний, реестры UV/безопасности, словари переопреде-
  // лений функций/категорий/скин-фита, которые ключеваны чистым INCI). Берём
  // чистое INCI из алиасов; если его нет — оставляем как есть (безопасный откат).
  // Исходное «блобовое» имя переносим в алиасы, чтобы матчинг по нему не пропал.
  const looksLikeChemicalBlob = (n: string): boolean =>
    /[;,()\n\r]/.test(n) || /\s\/\s/.test(n) || /^\d/.test(n) || n.length > 45;
  let name = e.n;
  let aliases = rawAliases;
  if (looksLikeChemicalBlob(name)) {
    const clean = rawAliases.find((a) => a.trim().length > 2 && !looksLikeChemicalBlob(a));
    if (clean) {
      name = clean;
      aliases = Array.from(new Set([e.n, ...rawAliases]));
    }
  }
  const nameLower = name.toLowerCase();
  const functions = resolveFunctions(nameLower, e.f || []);
  const category = e.c as IngredientDBEntry['category'];

  return {
    name,
    aliases,
    category: resolveCategory(nameLower, category),
    rating: e.r as IngredientDBEntry['rating'],
    pregnancySafe: e.p ?? null,
    comedogenic: e.d ?? null,
    functions,
    conflicts: e.x || [],
    synergies: e.s || [],
    skinTypeFit: resolveSkinFit(nameLower),
    uvFilterGeneration: resolveCategory(nameLower, category) !== category ? null : (e.u ?? null),
    minEffectivePct: null,
    maxSafePct: null,
    typicalConcentration: e.t || '',
    fungalAcneSafe: null,
    endocrineDisruptor: null,
    carcinogenFlag: null,
    allergenFlag: e.g ?? null,
    description: '',
    notes: '',
    source: 'cosing',
    tier: 2,
    verified: false,
    evidenceTier: 'registry_only',
  };
}

/** Strip diacritical marks for accent-insensitive matching (é→e, ö→o). */
export function deaccent(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Fill the precomputed lowercase lookups used by the search hot path. */
export function precomputeLower(e: IngredientDBEntry): void {
  e.nameLower = e.name.toLowerCase();
  e.descLower = (e.description || '').toLowerCase();
  e.aliasesLower = (e.aliases || []).map((a) => a.toLowerCase());
}

/**
 * Ступень 4: применить курируемые safety-флаги (endocrine/carcinogen/fungal) из
 * safetyFlagRegistry. Только если поле ещё null — курируемая запись overlay имеет
 * приоритет. Провенанс пишется в entry.provenance.
 */
function applySafetyFlags(entries: IngredientDBEntry[]): void {
  for (const entry of entries) {
    const flag = findSafetyFlags(entry.name);
    if (!flag) continue;
    if (flag.endocrineDisruptor !== undefined && entry.endocrineDisruptor == null) {
      entry.endocrineDisruptor = flag.endocrineDisruptor;
    }
    if (flag.carcinogenFlag !== undefined && entry.carcinogenFlag == null) {
      entry.carcinogenFlag = flag.carcinogenFlag;
    }
    if (flag.fungalAcneSafe !== undefined && entry.fungalAcneSafe == null) {
      entry.fungalAcneSafe = flag.fungalAcneSafe;
    }
    entry.provenance = {
      ...(entry.provenance ?? {}),
      source: flag.source,
      evidenceGrade: flag.evidenceGrade,
    };
  }
}

/**
 * Ступень 5: подключить УЖЕ курируемые данные uvRegistry (21 UV-фильтр) к записям.
 * Раньше safety-данные UV-фильтров (endocrineRisk/pregnancyRisk/generation) жили только
 * в uvRegistry и не попадали в IngredientDBEntry, из-за чего фильтры оставались
 * registry_only. Данные сверены с реальными источниками (EWG/SCCS по эндокринным
 * рискам oxybenzone/octinoxate/homosalate; минеральные фильтры безопасны при беременности).
 */
function applyUvRegistryData(entries: IngredientDBEntry[]): void {
  for (const entry of entries) {
    // Имя может остаться «блобом» (COSING хранит IUPAC-синоним, а канонический
    // INCI лежит в алиасах, и не всякий алиас проходит фильтр `looksLikeChemicalBlob`),
    // поэтому реестр спрашиваем и по имени, и по алиасам — ровно как в
    // detectUvFilterProfile.
    const uv = findUvFilter(entry.name) ?? entry.aliases?.map(findUvFilter).find(Boolean);
    if (!uv) continue;
    if (uv.safety.endocrineRisk && entry.endocrineDisruptor == null) {
      entry.endocrineDisruptor = true;
    }
    if (entry.pregnancySafe == null) {
      entry.pregnancySafe = !uv.safety.pregnancyRisk;
    }
    if (entry.uvFilterGeneration == null) {
      entry.uvFilterGeneration = uv.generation;
    }
    /**
     * Функция и категория фильтра. Реестр уже решает «что такое UV-фильтр»
     * там, где COSING что-то наговорил: `sanitizeFunctions` вычёркивает
     * `uv_protection` у записи, которой нет в реестре. Обратное зерно того же
     * правила не было достроено: у 15 записей COSING не дал НИ одной функции и
     * поставил категорию `other` (имя — химический синоним, а канонический INCI
     * стоит после «/»: «2,2'-Methylene bis(6-(2H-benzotriazol-2-yl)…) /
     * Bisoctrizole»), из-за чего фильтр молчал в полном списке ингредиентов,
     * хотя блок «Защита от солнца» его показывал — два экрана спорили об одном
     * составе.
     *
     * Условие «COSING молчит» — не косметика, а защита от ложных срабатываний
     * подстрочного поиска: пигменты и смеси (ALUMINUM ZINC OXIDE,
     * TITANIUM/TITANIUM DIOXIDE, SILICON/TITANIUM/CERIUM/ZINC OXIDES, хлор
     * серебра на TiO2) реестр тоже находит по подстроке, но их собственные
     * функции (colorant, opacifying, deodorant, film_forming) прямо говорят,
     * что это такое — навязывать им UV-статус нельзя. Туда же сознательно
     * относим гибриды (BUTYLOCTYL SALICYLATE — и поглотитель, и эмолент): они
     * остаются на стороне COSING, потому что начать показывать «защиту» там,
     * где её никто не обещал, дороже, чем одна ненадёжная плашка.
     */
    if (
      !(entry.functions ?? []).includes('uv_protection') &&
      (entry.functions?.length ?? 0) === 0 &&
      (entry.category ?? 'other') === 'other'
    ) {
      entry.functions = ['uv_protection'];
      entry.category = 'uv_filter';
    }
    // UV-реестр — курируемые данные → повышаем до expert (честный бейдж + покрытие).
    applyTier(entry, 'expert');
    entry.provenance = {
      ...(entry.provenance ?? {}),
      source: 'uvRegistry (курируемые UV-фильтры)',
      evidenceGrade: 'B',
    };
  }
}

/**
 * Курируемые алиасы общих имён масел (common → канонический INCI). Навешиваются на
 * каноническую запись COSING, чтобы анализаторы, матчаящие ing.name+aliases, и поиск
 * ловили масло по INCI-имени («Helianthus Annuus Seed Oil» → sunflower) и по общему.
 */
const COMMON_NAME_ALIASES: Record<string, string[]> = {
  'cocos nucifera oil': ['coconut oil'],
  'argania spinosa kernel oil': ['argan oil', 'moroccan argan oil'],
  'helianthus annuus seed oil': ['sunflower oil'],
  'prunus armeniaca kernel oil': ['apricot kernel oil'],
  'simmondsia chinensis seed oil': ['jojoba oil'],
};

/** Attach curated common-name aliases to their canonical entries (before indexing). */
function applyCommonNameAliases(entries: IngredientDBEntry[]): void {
  for (const e of entries) {
    const common = COMMON_NAME_ALIASES[e.name.toLowerCase()];
    if (!common) continue;
    const merged = new Set(e.aliases ?? []);
    for (const c of common) merged.add(c);
    e.aliases = [...merged];
  }
}

/** Decode the compact payload (+ optional knowledge overlay) and precompute lookups. */
export function decodeAll(
  compact: CompactEntry[],
  overlay: Record<string, KnowledgeOverlayEntry> | null,
): IngredientDBEntry[] {
  let entries = compact.map(decodeCompact);
  if (overlay) entries = applyKnowledgeOverlay(entries, overlay);
  // Общие имена масел → алиасы канонических записей ДО hair-enrichment/индексации,
  // чтобы applyHairEnrichment (смотрит name+aliases) и alias-inclusive анализаторы
  // ловили масло по INCI-имени («Cocos Nucifera Oil» → coconut).
  applyCommonNameAliases(entries);
  // Apply hair-specific enrichment (hairFunctions, sulfateFree, etc.)
  applyHairEnrichment(entries);
  // Ступень 4: курируемые safety-флаги (endocrine/carcinogen/fungal) + провенанс.
  applySafetyFlags(entries);
  // Ступень 5: курируемые данные UV-фильтров из uvRegistry (endocrine/pregnancy/generation).
  applyUvRegistryData(entries);
  for (const e of entries) precomputeLower(e);
  return entries;
}

/**
 * Build the resolver lookup Maps (name+alias+deaccented → entry). Runs in the
 * Worker on the fast path so the main thread never pays for it.
 */
export function buildIndexes(entries: IngredientDBEntry[]): {
  cache: Map<string, IngredientDBEntry>;
  index: Map<string, IngredientDBEntry>;
} {
  const cache = new Map<string, IngredientDBEntry>();
  const index = new Map<string, IngredientDBEntry>();
  for (const entry of entries) {
    const lower = entry.nameLower ?? entry.name.toLowerCase();
    cache.set(lower, entry);
    index.set(lower, entry);
    // Волна 3: индексируем и нормализованную форму имени (strip trailing dot /
    // скобок / процентов / slash-синонимов), чтобы запросы после
    // normalizeIngredientName матчили записи вроде «Alcohol Denat.» (с точкой).
    const norm = normalizeIngredientName(entry.name);
    if (norm && !index.has(norm)) index.set(norm, entry);
    const deacc = deaccent(lower);
    if (deacc !== lower && !index.has(deacc)) index.set(deacc, entry);
    const aliasesLower = entry.aliasesLower ?? (entry.aliases || []).map((a) => a.toLowerCase());
    for (const aliasLower of aliasesLower) {
      index.set(aliasLower, entry);
      const aliasDeacc = deaccent(aliasLower);
      if (aliasDeacc !== aliasLower && !index.has(aliasDeacc)) index.set(aliasDeacc, entry);
      const aliasNorm = normalizeIngredientName(aliasLower);
      if (aliasNorm && !index.has(aliasNorm)) index.set(aliasNorm, entry);
    }
  }
  return { cache, index };
}
