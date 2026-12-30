/**
 * Instant synchronous Context Lens Engine («Примерить на себя / под другой контекст»).
 *
 * Evaluates any `AnalysisResult` (manual INCI analysis or Match catalog product)
 * against user-selected skin or hair care contexts in 0 ms without async calls,
 * returning concrete per-context verdicts, exact flagged/helpful ingredients,
 * and plain-language explanations in Russian or English.
 */

import type { AnalysisResult, Ingredient } from '../../types';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { normalizeCategory, normalizeIngredientName } from '../../data/ingestRegistry';
import { classifyIngredientRegulatoryTier } from '../../data/regulatoryClassification';
import { resolveIngredientsByNamesSync } from '../ingredientDbService';
import { isHairProductType } from '../hair/curlAnalysisService';
import { isPregnancyCautionIngredient, isPregnancyUnsafeIngredient } from '../retinoids';
import {
  detectCleansingSystem,
  detectEmollientOrBarrierSystem,
  detectExfoliantSystem,
  detectHairConditioningSystem,
  detectHydratingOrSoothingOrActives,
  detectLipidOilSystem,
  detectRetinoidSystem,
  detectUvSystem,
} from './functionalGroups';
import type {
  CleansingSystemResult,
  EmollientBarrierSystemResult,
  ExfoliantSystemResult,
  HairConditioningSystemResult,
  HydratingSoothingActivesResult,
  LipidOilSystemResult,
  RetinoidSystemResult,
  UvSystemResult,
} from './functionalGroups';

// ═══════════════════════════════════════════════════════════════
//  PUBLIC TYPES & OPTIONS
// ═══════════════════════════════════════════════════════════════

export type FaceContextId = 'acne' | 'dry' | 'oily' | 'rosacea' | 'pregnancy';
export type HairContextId = 'cgm' | 'color' | 'oily_scalp' | 'damaged_hair';
export type ContextLensId = FaceContextId | HairContextId;
export type ContextLensVerdict = 'good' | 'caution' | 'avoid';

export interface ContextLensOption {
  id: ContextLensId;
  labelRu: string;
  labelEn: string;
}

export interface ContextLensItemResult {
  id: ContextLensId;
  label: string;
  verdict: ContextLensVerdict;
  summary: string;
  flaggedIngredients: string[];
  helpfulIngredients: string[];
}

export interface ContextLensEvaluation {
  overallVerdict: ContextLensVerdict;
  items: ContextLensItemResult[];
}

const FACE_CONTEXT_OPTIONS: readonly ContextLensOption[] = [
  { id: 'acne', labelRu: 'Акне и поры', labelEn: 'Acne & pores' },
  { id: 'dry', labelRu: 'Сухая кожа', labelEn: 'Dry / dehydrated skin' },
  { id: 'oily', labelRu: 'Жирная кожа', labelEn: 'Oily skin' },
  { id: 'rosacea', labelRu: 'Розацеа / реактивность', labelEn: 'Rosacea / reactive skin' },
  { id: 'pregnancy', labelRu: 'Беременность и ГВ', labelEn: 'Pregnancy & nursing' },
];

const HAIR_CONTEXT_OPTIONS: readonly ContextLensOption[] = [
  { id: 'cgm', labelRu: 'Кудрявый метод (CGM)', labelEn: 'Curly Girl Method (CGM)' },
  { id: 'color', labelRu: 'Окрашенные волосы', labelEn: 'Color-treated hair' },
  { id: 'oily_scalp', labelRu: 'Жирный скальп / перхоть', labelEn: 'Oily scalp & dandruff' },
  { id: 'damaged_hair', labelRu: 'Сухие / повреждённые', labelEn: 'Dry / damaged hair' },
];

const ALL_OPTIONS_BY_ID: Record<ContextLensId, ContextLensOption> = {
  acne: FACE_CONTEXT_OPTIONS[0],
  dry: FACE_CONTEXT_OPTIONS[1],
  oily: FACE_CONTEXT_OPTIONS[2],
  rosacea: FACE_CONTEXT_OPTIONS[3],
  pregnancy: FACE_CONTEXT_OPTIONS[4],
  cgm: HAIR_CONTEXT_OPTIONS[0],
  color: HAIR_CONTEXT_OPTIONS[1],
  oily_scalp: HAIR_CONTEXT_OPTIONS[2],
  damaged_hair: HAIR_CONTEXT_OPTIONS[3],
};

export function getContextLensOptions(productType: string): readonly ContextLensOption[] {
  const normalized = normalizeCategory(productType || '');
  if (isHairProductType(productType) || isHairProductType(normalized)) {
    return HAIR_CONTEXT_OPTIONS;
  }
  return FACE_CONTEXT_OPTIONS;
}

// ═══════════════════════════════════════════════════════════════
//  INTERNAL HELPERS & SHARED PATTERNS
// ═══════════════════════════════════════════════════════════════

const RINSE_OFF_TYPES = new Set(['cleanser', 'shampoo', 'conditioner', 'hair_mask', 'scalp_scrub']);

const VERDICT_RANK: Record<ContextLensVerdict, number> = {
  good: 0,
  caution: 1,
  avoid: 2,
};

function worstVerdict(verdicts: readonly ContextLensVerdict[]): ContextLensVerdict {
  let worst: ContextLensVerdict = 'good';
  for (const v of verdicts) {
    if (VERDICT_RANK[v] > VERDICT_RANK[worst]) {
      worst = v;
    }
  }
  return worst;
}

function cleanName(name: string): string {
  return normalizeIngredientName(name);
}

function lookupDb(
  name: string,
  dbMap: Map<string, IngredientDBEntry>,
): IngredientDBEntry | undefined {
  return dbMap.get(cleanName(name)) ?? dbMap.get(name.toLowerCase().trim());
}

function matchesAny(text: string, patterns: readonly RegExp[]): boolean {
  return patterns.some((re) => re.test(text));
}

function dedupeNames(names: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of names) {
    const trimmed = raw.trim();
    const key = cleanName(trimmed);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

function formatList(names: readonly string[], max = 4): string {
  const unique = dedupeNames(names);
  if (unique.length <= max) return unique.join(', ');
  return `${unique.slice(0, max).join(', ')} +${unique.length - max}`;
}

interface EvaluationContext {
  analysis: AnalysisResult;
  ingredients: Ingredient[];
  norms: string[];
  dbMap: Map<string, IngredientDBEntry>;
  language: 'ru' | 'en';
  normType: string;
  rinseOff: boolean;
  cleansing: CleansingSystemResult;
  emollient: EmollientBarrierSystemResult;
  hydrating: HydratingSoothingActivesResult;
  exfoliant: ExfoliantSystemResult;
  retinoid: RetinoidSystemResult;
  lipids: LipidOilSystemResult;
  uv: UvSystemResult;
  hairCond: HairConditioningSystemResult;
}

function buildEvaluationContext(
  analysis: AnalysisResult,
  language: 'ru' | 'en',
): EvaluationContext {
  const ingredients = analysis.ingredients ?? [];
  const norms = ingredients.map((ing) => cleanName(ing.name));
  const dbMap = resolveIngredientsByNamesSync(ingredients.map((ing) => ing.name));
  const normType = normalizeCategory(analysis.productType || '');
  const rinseOff = RINSE_OFF_TYPES.has(normType);

  return {
    analysis,
    ingredients,
    norms,
    dbMap,
    language,
    normType,
    rinseOff,
    cleansing: detectCleansingSystem(ingredients, dbMap),
    emollient: detectEmollientOrBarrierSystem(ingredients, dbMap),
    hydrating: detectHydratingOrSoothingOrActives(ingredients, dbMap),
    exfoliant: detectExfoliantSystem(ingredients, dbMap),
    retinoid: detectRetinoidSystem(ingredients, dbMap),
    lipids: detectLipidOilSystem(ingredients, dbMap),
    uv: detectUvSystem(ingredients, dbMap),
    hairCond: detectHairConditioningSystem(ingredients, dbMap),
  };
}

// ── Shared ingredient regex libraries ──

const DRYING_ALCOHOL_PATTERNS: readonly RegExp[] = [
  /\balcohol denat\.?\b/i,
  /\bdenatured alcohol\b/i,
  /\bsd alcohol(?:\s*\d+[a-z-]*)?\b/i,
  /\bisopropyl alcohol\b/i,
  /\bethanol\b/i,
  /\bethyl alcohol\b/i,
  /\bpropyl alcohol\b/i,
  /\bpropanol\b/i,
  /^alcohol$/i,
];

const HIGH_COMEDO_PATTERNS: readonly RegExp[] = [
  /\bisopropyl myristate\b/i,
  /\bisopropyl palmitate\b/i,
  /\bisopropyl isostearate\b/i,
  /\bisopropyl linoleate\b/i,
  /\bmyristyl myristate\b/i,
  /\bmyristyl lactate\b/i,
  /\bethylhexyl palmitate\b/i,
  /\boctyl palmitate\b/i,
  /\bbutyl stearate\b/i,
  /\bisocetyl stearate\b/i,
  /\bcocos nucifera\b.*\boil\b/i,
  /\bcoconut oil\b/i,
  /\bhydrogenated coconut oil\b/i,
  /\btheobroma cacao\b.*\bbutter\b/i,
  /\bcocoa butter\b/i,
  /\btriticum vulgare\b.*\bgerm oil\b/i,
  /\bwheat germ oil\b/i,
  /\blanolin\b/i,
  /\balgae extract\b/i,
  /\bcarrageenan\b/i,
  /\bchondrus crispus\b/i,
  /\bmyristic acid\b/i,
  /\blauric acid\b/i,
  /\bstearic acid\b/i,
  /\boleic acid\b/i,
  /\belaeis guineensis\b/i,
  /\bpalm oil\b/i,
  /\blinum usitatissimum\b.*\boil\b/i,
  /\blinseed oil\b/i,
  /\bglycine soja oil\b/i,
  /\bsoybean oil\b/i,
  /\bsclerocarya birrea\b/i,
  /\bbeeswax\b/i,
  /\bcera alba\b/i,
  /\blaureth-4\b/i,
  /\boleth-3\b/i,
];

const HEAVY_OCCLUSIVE_OR_RICH_OIL_PATTERNS: readonly RegExp[] = [
  /\bpetrolatum\b/i,
  /\bparaffinum liquidum\b/i,
  /\bmineral oil\b/i,
  /\bbutyrospermum parkii\b/i,
  /\bshea butter\b/i,
  /\btheobroma cacao\b.*\bbutter\b/i,
  /\bcocoa butter\b/i,
  /\bmangifera indica\b.*\bbutter\b/i,
  /\bseed butter\b/i,
  /\bcera alba\b/i,
  /\bbeeswax\b/i,
  /\bmicrocrystalline wax\b/i,
  /\bcera microcristallina\b/i,
  /\bozokerite\b/i,
  /\bceresin\b/i,
  /\blanolin\b/i,
  /\bcocos nucifera\b.*\boil\b/i,
  /\bcoconut oil\b/i,
  /\bolea europaea\b.*\boil\b/i,
  /\bolive oil\b/i,
  /\bpersea gratissima\b.*\boil\b/i,
  /\bavocado oil\b/i,
  /\bprunus amygdalus\b.*\boil\b/i,
  /\bsweet almond oil\b/i,
  /\bricinus communis\b/i,
  /\bcastor oil\b/i,
  /\btriticum vulgare\b.*\bgerm oil\b/i,
  /\bwheat germ oil\b/i,
  /\bmacadamia\b.*\boil\b/i,
];

const ANTI_ACNE_HELPFUL_PATTERNS: readonly RegExp[] = [
  /\bsalicylic acid\b/i,
  /\bbetaine salicylate\b/i,
  /\bcapryloyl salicylic acid\b/i,
  /\bazelaic acid\b/i,
  /\bpotassium azeloyl diglycinate\b/i,
  /\bniacinamide\b/i,
  /\bzinc pca\b/i,
  /\bzinc gluconate\b/i,
  /\bbenzoyl peroxide\b/i,
  /\bretinol\b/i,
  /\bretinal(?:dehyde)?\b/i,
  /\badapalene\b/i,
  /\bhydroxypinacolone retinoate\b/i,
  /\bmelaleuca alternifolia\b/i,
  /\btea tree\b/i,
  /\bcentella asiatica\b/i,
  /\bmadecassoside\b/i,
  /\bsulfur\b/i,
  /\bsuccinic acid\b/i,
  /\bgluconolactone\b/i,
];

const OILY_HELPFUL_PATTERNS: readonly RegExp[] = [
  /\bniacinamide\b/i,
  /\bsalicylic acid\b/i,
  /\bbetaine salicylate\b/i,
  /\bcapryloyl salicylic acid\b/i,
  /\bzinc pca\b/i,
  /\bzinc gluconate\b/i,
  /\bsilica\b/i,
  /\bkaolin\b/i,
  /\bbentonite\b/i,
  /\bcharcoal powder\b/i,
  /\bperlite\b/i,
  /\bazelaic acid\b/i,
  /\bcamellia sinensis\b/i,
  /\bcentella asiatica\b/i,
  /\bsodium hyaluronate\b/i,
  /\bhyaluronic acid\b/i,
  /\bglycerin\b/i,
  /\bpanthenol\b/i,
];

const CLAY_DRYING_PATTERNS: readonly RegExp[] = [
  /\bkaolin\b/i,
  /\bbentonite\b/i,
  /\billite\b/i,
  /\bmontmorillonite\b/i,
  /\bmoroccan lava clay\b/i,
  /\bghassoul\b/i,
  /\bcharcoal powder\b/i,
  /\bactivated charcoal\b/i,
];

const FRAGRANCE_PATTERNS: readonly RegExp[] = [
  /\bparfum\b/i,
  /\bfragrance\b/i,
  /\bperfume\b/i,
  /\baroma\b/i,
];

const EU_FRAGRANCE_ALLERGEN_PATTERNS: readonly RegExp[] = [
  /\blimonene\b/i,
  /\blinalool\b/i,
  /\bcitronellol\b/i,
  /\bgeraniol\b/i,
  /\bcitral\b/i,
  /\beugenol\b/i,
  /\bisoeugenol\b/i,
  /\bcoumarin\b/i,
  /\bfarnesol\b/i,
  /\bcinnamal\b/i,
  /\bcinnamyl alcohol\b/i,
  /\bhexyl cinnamal\b/i,
  /\bhydroxycitronellal\b/i,
  /\bbenzyl salicylate\b/i,
  /\bbenzyl benzoate\b/i,
  /\bbenzyl cinnamate\b/i,
  /\balpha-isomethyl ionone\b/i,
  /\bamyl cinnamal\b/i,
  /\banise alcohol\b/i,
  /\bbutylphenyl methylpropional\b/i,
  /\blilial\b/i,
  /\blyral\b/i,
];

const PURE_VASODILATOR_PATTERNS: readonly RegExp[] = [
  /\bmenthol\b/i,
  /\bcamphor\b/i,
  /\beucalyptol\b/i,
  /\bcapsicum\b/i,
  /\bcapsaicin\b/i,
  /\bcinnamomum\b/i,
  /\bcinnamon\b/i,
];

const ESSENTIAL_OIL_PATTERNS: readonly RegExp[] = [
  /\bessential oil\b/i,
  /\bmentha (?:piperita|arvensis|viridis)\b.*\boil\b/i,
  /\bpeppermint oil\b/i,
  /\beucalyptus\b.*\boil\b/i,
  /\bzingiber officinale\b.*\boil\b/i,
  /\bginger\b.*\boil\b/i,
  /\blavandula\b.*\boil\b/i,
  /\blavender oil\b/i,
  /\bcitrus (?:limon|aurantium|paradisi|sinensis|bergamia|nobilis|reticulata)\b.*\boil\b/i,
  /\brosmarinus officinalis\b.*\boil\b/i,
  /\bpelargonium\b.*\boil\b/i,
  /\bcymbopogon\b.*\boil\b/i,
  /\bcananga odorata\b.*\boil\b/i,
  /\bmelaleuca alternifolia\b.*\boil\b/i,
  /\btea tree oil\b/i,
  /\banthemis nobilis\b.*\boil\b/i,
  /\bsalvia\b.*\boil\b/i,
  /\bthymus\b.*\boil\b/i,
  /\bcedrus\b.*\boil\b/i,
  /\bjasminum\b.*\boil\b/i,
  /\brosa damascena\b.*\boil\b/i,
];

/**
 * Эфирное масло, а не жирное из семян того же рода: масло чиа (Salvia hispanica
 * seed oil) попадало сюда из-за шалфея и зря пугало чувствительную кожу.
 */
const isEssentialOil = (name: string): boolean =>
  matchesAny(name, ESSENTIAL_OIL_PATTERNS) && !/\bseed oil\b/i.test(name);

const BOTANICAL_VASODILATOR_EXTRACT_PATTERNS: readonly RegExp[] = [
  /\bmentha (?:piperita|arvensis|viridis)\b/i,
  /\bpeppermint\b/i,
  /\bzingiber officinale\b/i,
  /\bginger\b/i,
  /\beucalyptus\b/i,
  /\bhamamelis virginiana\b/i,
  /\bwitch hazel\b/i,
];

const LEGACY_CHEMICAL_UV_PATTERNS: readonly RegExp[] = [
  /\boxybenzone\b/i,
  /\bbenzophenone-3\b/i,
  /\boctinoxate\b/i,
  /\bethylhexyl methoxycinnamate\b/i,
  /\bavobenzone\b/i,
  /\bbutyl methoxydibenzoylmethane\b/i,
  /\boctocrylene\b/i,
  /\bhomosalate\b/i,
  /\b4-methylbenzylidene camphor\b/i,
];

const ROSACEA_HELPFUL_PATTERNS: readonly RegExp[] = [
  /\bcentella asiatica\b/i,
  /\bmadecassoside\b/i,
  /\basiaticoside\b/i,
  /\bazelaic acid\b/i,
  /\bpotassium azeloyl diglycinate\b/i,
  /\bpanthenol\b/i,
  /\ballantoin\b/i,
  /\bbisabolol\b/i,
  /\bceramide\b/i,
  /\bectoin\b/i,
  /\bbeta-glucan\b/i,
  /\bdipotassium glycyrrhizate\b/i,
  /\bavena sativa\b/i,
  /\bcolloidal oatmeal\b/i,
  /\bniacinamide\b/i,
];

const PREGNANCY_SAFE_HELPFUL_PATTERNS: readonly RegExp[] = [
  /\bazelaic acid\b/i,
  /\bniacinamide\b/i,
  /\bcentella asiatica\b/i,
  /\bmadecassoside\b/i,
  /\bpanthenol\b/i,
  /\bsodium hyaluronate\b/i,
  /\bhyaluronic acid\b/i,
  /\bceramide\b/i,
  /\bsqualane\b/i,
  /\bzinc oxide\b/i,
  /\btitanium dioxide\b/i,
];

const WATER_SOLUBLE_SILICONE_EXCLUSIONS: readonly RegExp[] = [
  /\bpeg-\d+\s+dimethicone\b/i,
  /\bpeg\/ppg-\d+\/\d+\s+dimethicone\b/i,
  /\bdimethicone copolyol\b/i,
  /\bpg-propyl silanetriol\b/i,
  /\bmethicone copolyol\b/i,
];

const NON_SOLUBLE_SILICONE_PATTERNS: readonly RegExp[] = [
  /\bdimethicone\b/i,
  /\bdimethiconol\b/i,
  /\bamodimethicone\b/i,
  /\bcyclomethicone\b/i,
  /\bcyclopentasiloxane\b/i,
  /\bcyclohexasiloxane\b/i,
  /\bphenyl trimethicone\b/i,
  /\btrimethylsiloxysilicate\b/i,
  /\bcetearyl methicone\b/i,
  /\bcetyl dimethicone\b/i,
  /\bstearyl dimethicone\b/i,
  /\btrimethylsilylamodimethicone\b/i,
  /\bcaprylyl methicone\b/i,
  /\btrisiloxane\b/i,
];

const CGM_MINERAL_OIL_AND_WAX_PATTERNS: readonly RegExp[] = [
  /\bmineral oil\b/i,
  /\bparaffinum liquidum\b/i,
  /\bpetrolatum\b/i,
  /\bbeeswax\b/i,
  /\bcera alba\b/i,
  /\bmicrocrystalline wax\b/i,
  /\bcera microcristallina\b/i,
  /\bozokerite\b/i,
  /\bceresin\b/i,
  /\bcarnauba\b/i,
  /\bcopernicia cerifera\b/i,
  /\bcandelilla\b/i,
  /\beuphorbia cerifera\b/i,
  /\blanolin\b/i,
];

const COLOR_ANTIOXIDANT_PATTERNS: readonly RegExp[] = [
  /\btocopherol\b/i,
  /\btocopheryl\b/i,
  /\bhelianthus annuus\b.*\bextract\b/i,
  /\bcamellia sinensis\b/i,
  /\bascorbyl\b/i,
  /\bascorbic acid\b/i,
  /\bresveratrol\b/i,
  /\bferulic acid\b/i,
  /\bpunica granatum\b/i,
  /\bvitis vinifera\b/i,
];

const OILY_SCALP_ACTIVE_PATTERNS: readonly RegExp[] = [
  /\bpiroctone olamine\b/i,
  /\bclimbazole\b/i,
  /\bketoconazole\b/i,
  /\bzinc pyrithione\b/i,
  /\bselenium sulfide\b/i,
  /\bsulfur\b/i,
  /\bsalicylic acid\b/i,
  /\bcapryloyl salicylic acid\b/i,
  /\bbetaine salicylate\b/i,
  /\bglycolic acid\b/i,
  /\blactic acid\b/i,
  /\bzinc pca\b/i,
  /\bzinc gluconate\b/i,
  /\bniacinamide\b/i,
  /\bcaffeine\b/i,
  /\bcharcoal powder\b/i,
  /\bkaolin\b/i,
  /\bbentonite\b/i,
  /\bmelaleuca alternifolia\b/i,
  /\btea tree\b/i,
  /\brosmarinus officinalis\b/i,
];

const TEXTURE_DRYING_SALT_PATTERNS: readonly RegExp[] = [
  /\bsea salt\b/i,
  /\bmaris sal\b/i,
  /\bmagnesium sulfate\b/i,
];

function isNonSolubleSilicone(norm: string, dbEntry?: IngredientDBEntry): boolean {
  if (matchesAny(norm, WATER_SOLUBLE_SILICONE_EXCLUSIONS)) return false;
  if (dbEntry?.waterSoluble === true) return false;
  return matchesAny(norm, NON_SOLUBLE_SILICONE_PATTERNS);
}

// ═══════════════════════════════════════════════════════════════
//  FACE LENSES
// ═══════════════════════════════════════════════════════════════

function evaluateAcne(ctx: EvaluationContext): ContextLensItemResult {
  const { analysis, ingredients, norms, dbMap, language, rinseOff, lipids } = ctx;
  const label = language === 'ru' ? ALL_OPTIONS_BY_ID.acne.labelRu : ALL_OPTIONS_BY_ID.acne.labelEn;

  const comedoIndex = Math.max(
    analysis.comedogenicAnalysis?.productIndex ?? 0,
    analysis.comedogenicIndex ?? 0,
  );
  const comedoRisk = analysis.comedogenicAnalysis?.riskLevel ?? analysis.comedogenicRisk ?? 'none';

  // Map high-comedo names from pre-computed analysis arrays
  const preFlaggedHighSet = new Set<string>();
  for (const item of analysis.comedogenicAnalysis?.flaggedIngredients ?? []) {
    if (item.rating >= 3) preFlaggedHighSet.add(cleanName(item.name));
  }
  for (const item of analysis.comedogenic ?? []) {
    if (item.rating >= 3) preFlaggedHighSet.add(cleanName(item.name));
  }

  const top8HighComedo: string[] = [];
  const top6HeavyOcclusive: string[] = [];
  const tailHighComedo: string[] = [];
  const helpful: string[] = [];

  ingredients.forEach((ing, index) => {
    const norm = norms[index];
    if (!norm) return;
    const dbEntry = lookupDb(ing.name, dbMap);

    const isHighComedo =
      matchesAny(norm, HIGH_COMEDO_PATTERNS) ||
      (dbEntry?.comedogenic != null && dbEntry.comedogenic >= 3) ||
      preFlaggedHighSet.has(norm);

    if (isHighComedo) {
      if (index < 8) {
        top8HighComedo.push(ing.name);
      } else {
        tailHighComedo.push(ing.name);
      }
    }

    if (index < 6 && matchesAny(norm, HEAVY_OCCLUSIVE_OR_RICH_OIL_PATTERNS)) {
      top6HeavyOcclusive.push(ing.name);
    }

    if (matchesAny(norm, ANTI_ACNE_HELPFUL_PATTERNS)) {
      helpful.push(ing.name);
    }
  });

  // Also include pre-flagged ingredients that weren't matched in `ingredients` directly
  const preFlaggedNames = [
    ...(analysis.comedogenicAnalysis?.flaggedIngredients ?? [])
      .filter((i) => i.rating >= 3)
      .map((i) => i.name),
    ...(analysis.comedogenic ?? []).filter((i) => i.rating >= 3).map((i) => i.name),
  ];

  const hasWaterInTop8 = norms
    .slice(0, 8)
    .some(
      (n) =>
        n === 'aqua' ||
        n === 'water' ||
        /\b(?:flower|leaf|bark|fruit|mineral|thermal|sea)\s+water\b/i.test(n),
    );
  const isHeavyOcclusiveBalm =
    !hasWaterInTop8 &&
    lipids.isOilBasedTop5 &&
    (top6HeavyOcclusive.length > 0 || top8HighComedo.length > 0);

  const highRisk =
    comedoIndex >= 3.5 ||
    comedoRisk === 'high' ||
    comedoRisk === 'very_high' ||
    top8HighComedo.length >= 2;

  const moderateRisk =
    comedoIndex >= 2 ||
    comedoRisk === 'moderate' ||
    top8HighComedo.length === 1 ||
    (!rinseOff && isHeavyOcclusiveBalm);

  let verdict: ContextLensVerdict;
  if (!rinseOff && highRisk) {
    verdict = 'avoid';
  } else if (moderateRisk || (rinseOff && highRisk)) {
    verdict = 'caution';
  } else {
    verdict = 'good';
  }

  const flaggedIngredients =
    verdict === 'good'
      ? []
      : dedupeNames([
          ...top8HighComedo,
          ...top6HeavyOcclusive,
          ...preFlaggedNames,
          ...(comedoIndex >= 2 ? tailHighComedo : []),
        ]);
  const helpfulIngredients = dedupeNames(helpful);

  let summary: string;
  if (verdict === 'avoid') {
    const names = flaggedIngredients.length > 0 ? formatList(flaggedIngredients) : '';
    summary =
      language === 'ru'
        ? `Высокий риск закупорки пор в несмываемой формуле${names ? ` (${names})` : ''}${comedoIndex >= 2 ? `, индекс комедогенности ${comedoIndex.toFixed(1)}/5` : ''}. При склонности к акне и закрытым комедонам лучше выбрать более лёгкий состав.`
        : `High pore-clogging risk in a leave-on formula${names ? ` (${names})` : ''}${comedoIndex >= 2 ? `, comedogenic index ${comedoIndex.toFixed(1)}/5` : ''}. Better avoided if you are prone to acne or closed comedones.`;
  } else if (verdict === 'caution') {
    const names = flaggedIngredients.length > 0 ? formatList(flaggedIngredients) : '';
    const rinseNoteRu = rinseOff
      ? ' Средство смываемое, поэтому риск ниже, но следите за качественным смыванием.'
      : '';
    const rinseNoteEn = rinseOff
      ? ' Rinse-off format lowers the risk, just be sure to rinse thoroughly.'
      : '';
    const helpNoteRu =
      helpfulIngredients.length > 0
        ? ` Из полезных для проблемной кожи активов есть ${formatList(helpfulIngredients, 3)}.`
        : '';
    const helpNoteEn =
      helpfulIngredients.length > 0
        ? ` Helpful blemish-support actives present: ${formatList(helpfulIngredients, 3)}.`
        : '';
    summary =
      language === 'ru'
        ? `Умеренный комедогенный риск${names ? ` из-за ${names}` : ''}: при склонности к комедонам лучше вводить аккуратно и отслеживать реакцию пор.${rinseNoteRu}${helpNoteRu}`
        : `Moderate pore-clogging potential${names ? ` due to ${names}` : ''}: patch-test and watch for congestion if you break out easily.${rinseNoteEn}${helpNoteEn}`;
  } else {
    const helpRu =
      helpfulIngredients.length > 0
        ? ` В составе есть полезные для проблемной кожи компоненты: ${formatList(helpfulIngredients, 4)}.`
        : '';
    const helpEn =
      helpfulIngredients.length > 0
        ? ` Bonus acne/sebum-support ingredients: ${formatList(helpfulIngredients, 4)}.`
        : '';
    summary =
      language === 'ru'
        ? `Низкий риск закупорки пор — тяжёлых комедогенных масел и восков в основе нет.${helpRu}`
        : `Low pore-clogging risk — no heavy comedogenic oils or waxes in the base.${helpEn}`;
  }

  return {
    id: 'acne',
    label,
    verdict,
    summary,
    flaggedIngredients,
    helpfulIngredients,
  };
}

function evaluateDry(ctx: EvaluationContext): ContextLensItemResult {
  const {
    ingredients,
    norms,
    language,
    rinseOff,
    cleansing,
    emollient,
    hydrating,
    exfoliant,
    retinoid,
  } = ctx;
  const label = language === 'ru' ? ALL_OPTIONS_BY_ID.dry.labelRu : ALL_OPTIONS_BY_ID.dry.labelEn;

  const highDryingAlcohol: string[] = [];
  const lateDryingAlcohol: string[] = [];
  const top6Clays: string[] = [];

  ingredients.forEach((ing, index) => {
    const norm = norms[index];
    if (!norm) return;
    if (matchesAny(norm, DRYING_ALCOHOL_PATTERNS)) {
      if (index < 6) highDryingAlcohol.push(ing.name);
      else lateDryingAlcohol.push(ing.name);
    }
    if (index < 6 && matchesAny(norm, CLAY_DRYING_PATTERNS)) {
      top6Clays.push(ing.name);
    }
  });

  const strongAcids = dedupeNames([...exfoliant.aha, ...exfoliant.bha]);
  const trueRetinoids = retinoid.trueRetinoids;
  const harshCleansers = dedupeNames([...cleansing.harshSulfates, ...cleansing.alkalineSoaps]);
  const allDryingAlcohol = dedupeNames([...highDryingAlcohol, ...lateDryingAlcohol]);

  const hasBarrierOrEmollient = emollient.hasEmollientOrBarrier;
  const hasRichBarrier =
    emollient.barrierLipids.length > 0 ||
    emollient.emollients.length + emollient.occlusives.length + emollient.fattyAlcohols.length >= 2;
  const hasHumectants = hydrating.humectants.length > 0;

  const helpfulIngredients = dedupeNames([
    ...emollient.barrierLipids,
    ...hydrating.humectants,
    ...emollient.occlusives,
    ...emollient.emollients,
    ...hydrating.soothers,
    ...(rinseOff && harshCleansers.length === 0 ? cleansing.mildSyndets : []),
  ]);

  const flaggedIngredients = dedupeNames([
    ...harshCleansers,
    ...allDryingAlcohol,
    ...strongAcids,
    ...trueRetinoids,
    ...top6Clays,
  ]);

  let verdict: ContextLensVerdict;
  let summary: string;

  if (
    cleansing.harshSulfates.length > 0 ||
    cleansing.alkalineSoaps.length > 0 ||
    (highDryingAlcohol.length > 0 && (!hasHumectants || !hasBarrierOrEmollient))
  ) {
    verdict = 'avoid';
    const reasons = dedupeNames([...harshCleansers, ...highDryingAlcohol]);
    summary =
      language === 'ru'
        ? `Высокий риск пересушивания и стянутости из-за ${formatList(reasons)} без достаточной барьерной компенсации. Для сухой кожи лучше выбрать более мягкую формулу.`
        : `High risk of dryness and barrier stripping due to ${formatList(reasons)} without adequate lipid/humectant buffering. Not ideal for dry skin.`;
  } else if (rinseOff && cleansing.hasCleansingSystem && allDryingAlcohol.length === 0) {
    verdict = 'good';
    const helpNoteRu =
      helpfulIngredients.length > 0
        ? ` Мягкая база (${formatList(helpfulIngredients, 4)}) очищает без ощущения «до скрипа».`
        : '';
    const helpNoteEn =
      helpfulIngredients.length > 0
        ? ` Gentle base (${formatList(helpfulIngredients, 4)}) cleanses without stripping.`
        : '';
    summary =
      language === 'ru'
        ? `Мягкое очищение без жёстких сульфатов и мыла — подходит сухой и обезвоженной коже.${helpNoteRu}`
        : `Gentle cleansing without harsh sulfates or alkaline soaps — well suited for dry skin.${helpNoteEn}`;
  } else if (
    allDryingAlcohol.length > 0 ||
    strongAcids.length > 0 ||
    trueRetinoids.length > 0 ||
    top6Clays.length > 0
  ) {
    verdict = 'caution';
    const triggers = dedupeNames([
      ...allDryingAlcohol,
      ...strongAcids,
      ...trueRetinoids,
      ...top6Clays,
    ]);
    const barrierNoteRu = hasRichBarrier
      ? ' В формуле есть смягчающие/барьерные компоненты, но сухой коже всё равно стоит закрывать средство насыщенным кремом.'
      : ' Сухой коже обязательно перекрывать средство плотным барьерным кремом и вводить постепенно.';
    const barrierNoteEn = hasRichBarrier
      ? ' Emollient/barrier support is present, yet dry skin should still layer a rich moisturizer on top.'
      : ' Layer a rich barrier cream on top and introduce gradually on dry skin.';
    summary =
      language === 'ru'
        ? `Есть подсушивающие или активные компоненты (${formatList(triggers)}).${barrierNoteRu}`
        : `Contains potentially drying or strong actives (${formatList(triggers)}).${barrierNoteEn}`;
  } else if (!rinseOff && !hasBarrierOrEmollient) {
    verdict = 'caution';
    summary =
      language === 'ru'
        ? `Водянистая формула без эмолентов и барьерных липидов${hasHumectants ? ` (увлажнители: ${formatList(hydrating.humectants, 3)})` : ''}: сама по себе не удержит влагу в сухой коже — обязательно закрывайте насыщенным кремом.`
        : `Watery, low-emollient formula${hasHumectants ? ` (humectants: ${formatList(hydrating.humectants, 3)})` : ''}: on dry skin, seal it with a richer barrier cream on top to prevent moisture loss.`;
  } else {
    verdict = 'good';
    const helpNoteRu =
      helpfulIngredients.length > 0 ? ` (${formatList(helpfulIngredients, 4)})` : '';
    const helpNoteEn =
      helpfulIngredients.length > 0 ? ` (${formatList(helpfulIngredients, 4)})` : '';
    summary =
      language === 'ru'
        ? `Хорошая поддержка сухой кожи: без подсушивающего спирта и жёстких ПАВ, с увлажняющей и барьерной базой${helpNoteRu}.`
        : `Well-suited for dry skin: free of drying alcohols and harsh surfactants, supported by humectants and barrier emollients${helpNoteEn}.`;
  }

  return {
    id: 'dry',
    label,
    verdict,
    summary,
    flaggedIngredients: verdict === 'good' ? [] : flaggedIngredients,
    helpfulIngredients,
  };
}

function evaluateOily(ctx: EvaluationContext): ContextLensItemResult {
  const { ingredients, norms, language, rinseOff, lipids, emollient } = ctx;
  const label = language === 'ru' ? ALL_OPTIONS_BY_ID.oily.labelRu : ALL_OPTIONS_BY_ID.oily.labelEn;

  const heavyTop5: string[] = [];
  const heavyMid: string[] = [];
  const richEmollientsTop8: string[] = [];
  const helpful: string[] = [];

  ingredients.forEach((ing, index) => {
    const norm = norms[index];
    if (!norm) return;

    if (matchesAny(norm, HEAVY_OCCLUSIVE_OR_RICH_OIL_PATTERNS)) {
      if (index < 5) heavyTop5.push(ing.name);
      else if (index < 10) heavyMid.push(ing.name);
    }

    if (
      index < 8 &&
      (lipids.carrierOils.some((o) => cleanName(o) === norm) ||
        emollient.fattyAlcohols.some((f) => cleanName(f) === norm))
    ) {
      richEmollientsTop8.push(ing.name);
    }

    if (matchesAny(norm, OILY_HELPFUL_PATTERNS)) {
      helpful.push(ing.name);
    }
  });

  const hasWaterInTop8 = norms
    .slice(0, 8)
    .some(
      (n) =>
        n === 'aqua' ||
        n === 'water' ||
        /\b(?:flower|leaf|bark|fruit|mineral|thermal|sea)\s+water\b/i.test(n),
    );
  const carrierOilNormSet = new Set(lipids.carrierOils.map((o) => cleanName(o)));
  const top3HasOilBase = norms
    .slice(0, 3)
    .some((n) => carrierOilNormSet.has(n) || matchesAny(n, HEAVY_OCCLUSIVE_OR_RICH_OIL_PATTERNS));
  const isAnhydrousOil = !hasWaterInTop8 && top3HasOilBase;
  const isModeratelyRichCream = !rinseOff && richEmollientsTop8.length >= 3;

  const helpfulIngredients = dedupeNames(helpful);
  let verdict: ContextLensVerdict;
  let flaggedIngredients: string[];
  let summary: string;

  if (!rinseOff && heavyTop5.length > 0) {
    verdict = 'avoid';
    flaggedIngredients = dedupeNames([...heavyTop5, ...heavyMid]);
    summary =
      language === 'ru'
        ? `Тяжёлая окклюзивная или масляная база в топ-5 (${formatList(heavyTop5)}): на жирной коже даст плотную плёнку, блеск и перегрузит поры.`
        : `Heavy occlusive, butter, or rich oil base in the top 5 (${formatList(heavyTop5)}): likely to feel greasy and overly heavy on oily skin.`;
  } else if (
    (!rinseOff && (heavyMid.length > 0 || isAnhydrousOil || isModeratelyRichCream)) ||
    (rinseOff && heavyTop5.length >= 2)
  ) {
    verdict = 'caution';
    flaggedIngredients = dedupeNames([
      ...heavyTop5,
      ...heavyMid,
      ...(isModeratelyRichCream || isAnhydrousOil ? richEmollientsTop8 : []),
    ]);
    summary =
      language === 'ru'
        ? `Довольно насыщенная эмолентная текстура${flaggedIngredients.length > 0 ? ` (${formatList(flaggedIngredients, 4)})` : ''}: для жирной кожи может оказаться плотноватой днём — лучше наносить тонким слоем или на ночь.`
        : `Moderately rich emollient texture${flaggedIngredients.length > 0 ? ` (${formatList(flaggedIngredients, 4)})` : ''}: may feel heavy on oily skin during the day — use sparingly or at night.`;
  } else {
    verdict = 'good';
    flaggedIngredients = [];
    const helpRu =
      helpfulIngredients.length > 0
        ? ` Полезная поддержка для жирной кожи: ${formatList(helpfulIngredients, 4)}.`
        : '';
    const helpEn =
      helpfulIngredients.length > 0
        ? ` Helpful lightweight / sebum-balancing ingredients: ${formatList(helpfulIngredients, 4)}.`
        : '';
    summary =
      language === 'ru'
        ? `Лёгкая, не перегружающая база без тяжёлых баттеров и минерального масла в основе — комфортно для жирной кожи.${helpRu}`
        : `Lightweight, non-heavy base without dense butters or mineral oil up front — comfortable for oily skin.${helpEn}`;
  }

  return {
    id: 'oily',
    label,
    verdict,
    summary,
    flaggedIngredients,
    helpfulIngredients,
  };
}

function evaluateRosacea(ctx: EvaluationContext): ContextLensItemResult {
  const {
    analysis,
    ingredients,
    norms,
    dbMap,
    language,
    rinseOff,
    cleansing,
    exfoliant,
    retinoid,
    uv,
  } = ctx;
  const label =
    language === 'ru' ? ALL_OPTIONS_BY_ID.rosacea.labelRu : ALL_OPTIONS_BY_ID.rosacea.labelEn;

  const total = ingredients.length;
  const majorTriggers: string[] = [];
  const mildTriggers: string[] = [];
  const helpful: string[] = [];
  let immediateAvoid = false;

  const allergenSet = new Set((analysis.allergens ?? []).map((a) => cleanName(a)));
  const strongAhaBhaSet = new Set([...exfoliant.aha, ...exfoliant.bha].map((a) => cleanName(a)));
  const phaSet = new Set(exfoliant.pha.map((a) => cleanName(a)));
  const trueRetinoidSet = new Set(retinoid.trueRetinoids.map((a) => cleanName(a)));
  const retinoidEsterSet = new Set(retinoid.retinoidEsters.map((a) => cleanName(a)));
  const harshSulfateSet = new Set(
    [...cleansing.harshSulfates, ...cleansing.alkalineSoaps].map((s) => cleanName(s)),
  );

  // Add mineral UV filters as soothing allies for rosacea
  for (const filter of uv.allFilters) {
    if (filter.type === 'mineral') {
      helpful.push(filter.name);
    }
  }

  const hasFragrance = norms.some((n) => matchesAny(n, FRAGRANCE_PATTERNS));

  ingredients.forEach((ing, index) => {
    const norm = norms[index];
    if (!norm) return;
    const dbEntry = lookupDb(ing.name, dbMap);
    const isTail = index >= 8 || (total >= 10 && index / total >= 0.55);

    if (matchesAny(norm, ROSACEA_HELPFUL_PATTERNS)) {
      helpful.push(ing.name);
    }

    // 1. Synthetic fragrance / parfum
    if (matchesAny(norm, FRAGRANCE_PATTERNS)) {
      if (!rinseOff && index < 10) {
        immediateAvoid = true;
        majorTriggers.push(ing.name);
      } else if (!rinseOff) {
        majorTriggers.push(ing.name);
      } else {
        mildTriggers.push(ing.name);
      }
      return;
    }

    // 2. Drying alcohol
    if (matchesAny(norm, DRYING_ALCOHOL_PATTERNS)) {
      if (!rinseOff && index < 6) {
        immediateAvoid = true;
      }
      majorTriggers.push(ing.name);
      return;
    }

    // 3. Harsh sulfates / alkaline soaps
    if (harshSulfateSet.has(norm)) {
      if (index < 5) {
        immediateAvoid = true;
      }
      majorTriggers.push(ing.name);
      return;
    }

    // 4. Strong AHA/BHA acids & gentle PHA
    if (strongAhaBhaSet.has(norm)) {
      if (!rinseOff && index < 6) {
        immediateAvoid = true;
        majorTriggers.push(ing.name);
      } else if (!rinseOff) {
        majorTriggers.push(ing.name);
      } else {
        mildTriggers.push(ing.name);
      }
      return;
    }
    if (phaSet.has(norm)) {
      mildTriggers.push(ing.name);
      return;
    }

    // 5. Retinoids
    if (trueRetinoidSet.has(norm)) {
      majorTriggers.push(ing.name);
      return;
    }
    if (retinoidEsterSet.has(norm)) {
      mildTriggers.push(ing.name);
      return;
    }

    // 6. Pure vasodilators (menthol, camphor, capsicum, cinnamon)
    if (matchesAny(norm, PURE_VASODILATOR_PATTERNS)) {
      if (!rinseOff) immediateAvoid = true;
      majorTriggers.push(ing.name);
      return;
    }

    // 7. Essential oils
    if (isEssentialOil(norm)) {
      if (!rinseOff && !isTail) {
        majorTriggers.push(ing.name);
      } else {
        mildTriggers.push(ing.name);
      }
      return;
    }

    // 8. Botanical vasodilator extracts (peppermint/ginger/eucalyptus/witch hazel)
    if (matchesAny(norm, BOTANICAL_VASODILATOR_EXTRACT_PATTERNS)) {
      if (!rinseOff && index < 8) {
        majorTriggers.push(ing.name);
      } else {
        mildTriggers.push(ing.name);
      }
      return;
    }

    // 9. Legacy chemical UV filters
    if (matchesAny(norm, LEGACY_CHEMICAL_UV_PATTERNS)) {
      if (!rinseOff) {
        majorTriggers.push(ing.name);
      } else {
        mildTriggers.push(ing.name);
      }
      return;
    }

    // 10. EU fragrance allergens
    const isAllergen =
      allergenSet.has(norm) ||
      dbEntry?.allergenFlag === true ||
      matchesAny(norm, EU_FRAGRANCE_ALLERGEN_PATTERNS);
    if (isAllergen) {
      if (hasFragrance || (!rinseOff && !isTail)) {
        majorTriggers.push(ing.name);
      } else {
        mildTriggers.push(ing.name);
      }
    }
  });

  // Include any pre-detected allergens missing from ingredients list
  for (const allergen of analysis.allergens ?? []) {
    const key = cleanName(allergen);
    if (!norms.includes(key)) {
      if (hasFragrance) majorTriggers.push(allergen);
      else mildTriggers.push(allergen);
    }
  }

  const dedupedMajor = dedupeNames(majorTriggers);
  const dedupedMild = dedupeNames(mildTriggers);
  const flaggedIngredients = dedupeNames([...dedupedMajor, ...dedupedMild]);
  const helpfulIngredients = dedupeNames(helpful);

  let verdict: ContextLensVerdict;
  if (immediateAvoid || dedupedMajor.length >= 2) {
    verdict = 'avoid';
  } else if (dedupedMajor.length === 1 || dedupedMild.length >= 1) {
    verdict = 'caution';
  } else {
    verdict = 'good';
  }

  let summary: string;
  if (verdict === 'avoid') {
    summary =
      language === 'ru'
        ? `Высокий риск покраснений и жжения при розацеа: в составе выраженные раздражители (${formatList(flaggedIngredients, 5)}). Реактивной коже лучше избегать.`
        : `High risk of flushing and stinging on rosacea-prone skin due to strong triggers (${formatList(flaggedIngredients, 5)}). Best avoided for reactive skin.`;
  } else if (verdict === 'caution') {
    const helpRu =
      helpfulIngredients.length > 0
        ? ` Успокаивающая база (${formatList(helpfulIngredients, 3)}) смягчает формулу, но при активной розацеа сделайте патч-тест.`
        : ' При розацеа и реактивности лучше начать с патч-теста.';
    const helpEn =
      helpfulIngredients.length > 0
        ? ` Soothing allies (${formatList(helpfulIngredients, 3)}) help buffer the formula, though patch-testing is still smart for active rosacea.`
        : ' Patch-test first if your skin flushes easily.';
    summary =
      language === 'ru'
        ? `Есть потенциальный триггер реактивности (${formatList(flaggedIngredients, 4)}), хотя жёстких раздражителей в основе нет.${helpRu}`
        : `Contains mild reactivity trigger(s) (${formatList(flaggedIngredients, 4)}) without harsh irritants in the core base.${helpEn}`;
  } else {
    const helpRu =
      helpfulIngredients.length > 0
        ? ` Успокаивающие союзники в составе: ${formatList(helpfulIngredients, 4)}.`
        : '';
    const helpEn =
      helpfulIngredients.length > 0
        ? ` Soothing allies present: ${formatList(helpfulIngredients, 4)}.`
        : '';
    summary =
      language === 'ru'
        ? `Без отдушек, эфирных масел, спирта, кислот и классических триггеров розацеа — спокойный выбор для реактивной кожи.${helpRu}`
        : `Free of fragrance, essential oils, drying alcohol, harsh acids, and classic rosacea triggers — calm option for reactive skin.${helpEn}`;
  }

  return {
    id: 'rosacea',
    label,
    verdict,
    summary,
    flaggedIngredients,
    helpfulIngredients,
  };
}

function evaluatePregnancy(ctx: EvaluationContext): ContextLensItemResult {
  const { analysis, ingredients, norms, dbMap, language } = ctx;
  const label =
    language === 'ru' ? ALL_OPTIONS_BY_ID.pregnancy.labelRu : ALL_OPTIONS_BY_ID.pregnancy.labelEn;

  const unsafeRaw: string[] = [
    ...(analysis.pregnancyUnsafeIngredients ?? []),
    ...(analysis.prohibited ?? []),
  ];
  const cautionRaw: string[] = [...(analysis.pregnancyCautionIngredients ?? [])];
  const helpful: string[] = [];

  for (const reg of analysis.regionalBanned ?? []) {
    const cls = classifyIngredientRegulatoryTier(null, reg.name);
    if (cls?.pregnancyOverride === 'unsafe') {
      unsafeRaw.push(reg.name);
    } else if (cls?.pregnancyOverride === 'caution') {
      cautionRaw.push(reg.name);
    }
  }

  for (const eco of analysis.ecoRestricted ?? []) {
    if (/\bcyclomethicone\b/i.test(cleanName(eco.name))) {
      cautionRaw.push(eco.name);
    }
  }

  ingredients.forEach((ing, index) => {
    const norm = norms[index];
    if (!norm) return;
    const dbEntry = lookupDb(ing.name, dbMap);

    if (isPregnancyUnsafeIngredient(ing.name, dbEntry)) {
      unsafeRaw.push(ing.name);
      return;
    }

    if (
      isPregnancyCautionIngredient(ing.name, dbEntry) ||
      /\b(?:alpha-|beta-)?arbutin\b/i.test(norm) ||
      isEssentialOil(norm)
    ) {
      cautionRaw.push(ing.name);
    }

    if (matchesAny(norm, PREGNANCY_SAFE_HELPFUL_PATTERNS)) {
      helpful.push(ing.name);
    }
  });

  const unsafeList = dedupeNames(unsafeRaw);
  const unsafeKeys = new Set(unsafeList.map((n) => cleanName(n)));
  const cautionList = dedupeNames(cautionRaw).filter((n) => !unsafeKeys.has(cleanName(n)));
  const helpfulIngredients = dedupeNames(helpful);

  if (unsafeList.length > 0 || analysis.pregnancySafety === 'unsafe') {
    const hasRetinoid = unsafeList.some((n) =>
      /\bretin|tretinoin|adapalene|tazarotene|isotretinoin|\bhpr\b/i.test(n),
    );
    const hasHydroquinone = unsafeList.some((n) => /\bhydroquinone\b/i.test(n));
    const hasProhibited = (analysis.prohibited?.length ?? 0) > 0;
    const hasLilialOrCmr = unsafeList.some((n) =>
      /\blilial\b|\bbutylphenyl methylpropional\b|\bcyclotetrasiloxane\b|\bdtpa\b|\bpentetic\b|\bpentasodium pentetate\b/i.test(
        n,
      ),
    );

    const reasonsRu: string[] = [];
    const reasonsEn: string[] = [];

    if (hasRetinoid) {
      reasonsRu.push('ретиноиды не рекомендованы при беременности');
      reasonsEn.push('retinoids are avoided during pregnancy');
    }
    if (hasHydroquinone) {
      reasonsRu.push('гидрохинон имеет высокую системную абсорбцию');
      reasonsEn.push('hydroquinone has high systemic absorption');
    }
    if (hasProhibited || hasLilialOrCmr) {
      reasonsRu.push('есть вещества из стоп-листа токсикологической безопасности (CMR / Annex II)');
      reasonsEn.push('contains substances from the toxicological stop-list (CMR / Annex II)');
    }
    if (reasonsRu.length === 0) {
      reasonsRu.push('компоненты противопоказаны или не рекомендованы во время беременности и ГВ');
      reasonsEn.push('ingredients are not recommended during pregnancy and nursing');
    }

    const summary =
      language === 'ru'
        ? `Не рекомендуется при беременности и ГВ: в составе ${formatList(unsafeList, 5)} (${reasonsRu.join('; ')}).`
        : `Avoid during pregnancy & nursing: contains ${formatList(unsafeList, 5)} (${reasonsEn.join('; ')}).`;

    return {
      id: 'pregnancy',
      label,
      verdict: 'avoid',
      summary,
      flaggedIngredients: dedupeNames([...unsafeList, ...cautionList]),
      helpfulIngredients,
    };
  }

  if (cautionList.length > 0) {
    const onlyCyclomethicone = cautionList.every((n) => /\bcyclomethicone\b/i.test(cleanName(n)));

    let summary: string;
    if (onlyCyclomethicone) {
      summary =
        language === 'ru'
          ? 'В составе Cyclomethicone (циклический силикон): острых запрещённых активов вроде ретинола нет, но при желании исключить даже следовые примеси D4 лучше выбрать средство без него.'
          : 'Contains Cyclomethicone (cyclic silicone): there are no strict pregnancy-banned actives like retinoids, though if you prefer to avoid even trace D4 impurities, pick a Cyclomethicone-free formula.';
    } else {
      const notesRu: string[] = [];
      const notesEn: string[] = [];

      if (cautionList.some((n) => /\bcyclomethicone\b/i.test(cleanName(n)))) {
        notesRu.push('Cyclomethicone — возможны следовые примеси D4');
        notesEn.push('Cyclomethicone may contain trace D4');
      }
      if (cautionList.some((n) => /\bsalicylic acid\b|\bbetaine salicylate\b/i.test(n))) {
        notesRu.push(
          'BHA/салициловая кислота в низкой дозе ≤2% обычно допустима точечно или в смываемых средствах, но избегайте высоких пилингов',
        );
        notesEn.push(
          'low-dose BHA/salicylic acid (≤2%) is usually acceptable locally or in rinse-off, avoid high-strength peels',
        );
      }
      if (cautionList.some((n) => /\b(?:alpha-|beta-)?arbutin\b/i.test(n))) {
        notesRu.push(
          'арбутин — производное гидрохинона, при беременности безопаснее заменить на ниацинамид или азелаиновую кислоту',
        );
        notesEn.push(
          'arbutin is a hydroquinone derivative — niacinamide or azelaic acid are safer swaps',
        );
      }
      if (cautionList.some((n) => matchesAny(cleanName(n), LEGACY_CHEMICAL_UV_PATTERNS))) {
        notesRu.push(
          'химические УФ-фильтры старого поколения часто меняют на минеральные (ZnO/TiO2) или современные фильтры',
        );
        notesEn.push(
          'legacy chemical UV filters are often swapped for mineral (ZnO/TiO2) or modern filters',
        );
      }
      if (cautionList.some((n) => /\bglycolic acid\b|\blactic acid\b|\bmandelic acid\b/i.test(n))) {
        notesRu.push('AHA-кислоты допустимы в мягких концентрациях, но избегайте сильных пилингов');
        notesEn.push(
          'AHA acids are generally fine at gentle cosmetic strengths, avoid strong peels',
        );
      }
      if (cautionList.some((n) => /\bbenzoyl peroxide\b/i.test(n))) {
        notesRu.push('бензоил пероксид применяют только точечно и по согласованию с врачом');
        notesEn.push(
          'benzoyl peroxide is best limited to spot use after checking with your doctor',
        );
      }
      if (cautionList.some((n) => isEssentialOil(cleanName(n)))) {
        notesRu.push('эфирные масла при беременности чаще ограничивают из-за риска реактивности');
        notesEn.push('essential oils are often limited during pregnancy due to sensitization risk');
      }

      const detailRu =
        notesRu.length > 0
          ? ` ${notesRu.join('; ')}.`
          : ' Острых тератогенов вроде ретинола или гидрохинона нет, но эти компоненты требуют умеренности или консультации врача.';
      const detailEn =
        notesEn.length > 0
          ? ` ${notesEn.join('; ')}.`
          : ' No strict teratogens like retinoids or hydroquinone are present, though these warrant caution or clinician review.';

      summary =
        language === 'ru'
          ? `С осторожностью при беременности и ГВ (${formatList(cautionList, 5)}): строгих запретов вроде ретинола нет.${detailRu}`
          : `Use with caution during pregnancy & nursing (${formatList(cautionList, 5)}): no strict stop-list actives like retinoids.${detailEn}`;
    }

    return {
      id: 'pregnancy',
      label,
      verdict: 'caution',
      summary,
      flaggedIngredients: cautionList,
      helpfulIngredients,
    };
  }

  const summary =
    language === 'ru'
      ? 'Запрещённых и спорных при беременности компонентов не найдено (ретиноидов, гидрохинона и т.д. нет).'
      : 'No pregnancy-prohibited or caution-flagged ingredients found (no retinoids, hydroquinone, or other stop-list actives).';

  return {
    id: 'pregnancy',
    label,
    verdict: 'good',
    summary,
    flaggedIngredients: [],
    helpfulIngredients,
  };
}

// ═══════════════════════════════════════════════════════════════
//  HAIR LENSES
// ═══════════════════════════════════════════════════════════════

function evaluateCgm(ctx: EvaluationContext): ContextLensItemResult {
  const { ingredients, norms, dbMap, language, cleansing, hairCond, hydrating } = ctx;
  const label = language === 'ru' ? ALL_OPTIONS_BY_ID.cgm.labelRu : ALL_OPTIONS_BY_ID.cgm.labelEn;

  const harshSulfates = dedupeNames([...cleansing.harshSulfates, ...cleansing.alkalineSoaps]);
  const nonSolubleSilicones: string[] = [];
  const highDryingAlcohols: string[] = [];
  const lateDryingAlcohols: string[] = [];
  const mineralOilsAndWaxes: string[] = [];

  ingredients.forEach((ing, index) => {
    const norm = norms[index];
    if (!norm) return;
    const dbEntry = lookupDb(ing.name, dbMap);

    if (isNonSolubleSilicone(norm, dbEntry)) {
      nonSolubleSilicones.push(ing.name);
    }
    if (matchesAny(norm, DRYING_ALCOHOL_PATTERNS)) {
      if (index < 8) highDryingAlcohols.push(ing.name);
      else lateDryingAlcohols.push(ing.name);
    }
    if (matchesAny(norm, CGM_MINERAL_OIL_AND_WAX_PATTERNS)) {
      mineralOilsAndWaxes.push(ing.name);
    }
  });

  const hardBlockers = dedupeNames([
    ...harshSulfates,
    ...nonSolubleSilicones,
    ...mineralOilsAndWaxes,
    ...highDryingAlcohols,
  ]);
  const flaggedIngredients = dedupeNames([...hardBlockers, ...lateDryingAlcohols]);
  const helpfulIngredients = dedupeNames([
    ...cleansing.mildSyndets,
    ...hairCond.cationics,
    ...hairCond.fattyAlcohols,
    ...hairCond.oilsAndButters,
    ...hydrating.humectants,
  ]);

  let verdict: ContextLensVerdict;
  let summary: string;

  if (hardBlockers.length > 0) {
    verdict = 'avoid';
    const catsRu: string[] = [];
    const catsEn: string[] = [];
    if (harshSulfates.length > 0) {
      catsRu.push('жёсткие сульфаты');
      catsEn.push('harsh sulfates');
    }
    if (nonSolubleSilicones.length > 0) {
      catsRu.push('неводорастворимые силиконы');
      catsEn.push('non-water-soluble silicones');
    }
    if (mineralOilsAndWaxes.length > 0) {
      catsRu.push('минеральные масла/воски');
      catsEn.push('mineral oil/waxes');
    }
    if (highDryingAlcohols.length > 0) {
      catsRu.push('подсушивающие спирты');
      catsEn.push('drying alcohols');
    }

    summary =
      language === 'ru'
        ? `Не подходит для кудрявого метода (CGM): в составе ${catsRu.join(', ')} (${formatList(hardBlockers, 5)}).`
        : `Not Curly Girl Method (CGM) approved: contains ${catsEn.join(', ')} (${formatList(hardBlockers, 5)}).`;
  } else if (lateDryingAlcohols.length > 0) {
    verdict = 'caution';
    summary =
      language === 'ru'
        ? `Почти по CGM, но в хвосте списка есть подсушивающий спирт (${formatList(lateDryingAlcohols)}): сульфатов и силиконов нет, но на сухих кудрях проверяйте ощущение мягкости.`
        : `Mostly CGM-friendly (no sulfates or non-soluble silicones), though a drying alcohol appears in the tail (${formatList(lateDryingAlcohols)}) — monitor moisture on dry curls.`;
  } else {
    verdict = 'good';
    const helpRu =
      helpfulIngredients.length > 0
        ? ` Дружественная кудрям база: ${formatList(helpfulIngredients, 4)}.`
        : '';
    const helpEn =
      helpfulIngredients.length > 0
        ? ` Curl-friendly support: ${formatList(helpfulIngredients, 4)}.`
        : '';
    summary =
      language === 'ru'
        ? `Одобрено для кудрявого метода (CGM): без жёстких сульфатов, неводорастворимых силиконов, восков и сушащих спиртов.${helpRu}`
        : `Curly Girl Method (CGM) approved: free of harsh sulfates, non-water-soluble silicones, mineral oils/waxes, and drying alcohols.${helpEn}`;
  }

  return {
    id: 'cgm',
    label,
    verdict,
    summary,
    flaggedIngredients,
    helpfulIngredients,
  };
}

function evaluateColor(ctx: EvaluationContext): ContextLensItemResult {
  const { ingredients, norms, language, cleansing, hairCond, uv, hydrating } = ctx;
  const label =
    language === 'ru' ? ALL_OPTIONS_BY_ID.color.labelRu : ALL_OPTIONS_BY_ID.color.labelEn;

  const highDryingAlcohols: string[] = [];
  const antioxidants: string[] = [];

  ingredients.forEach((ing, index) => {
    const norm = norms[index];
    if (!norm) return;
    if (index < 6 && matchesAny(norm, DRYING_ALCOHOL_PATTERNS)) {
      highDryingAlcohols.push(ing.name);
    }
    if (matchesAny(norm, COLOR_ANTIOXIDANT_PATTERNS)) {
      antioxidants.push(ing.name);
    }
  });

  const uvFilterNames = uv.allFilters.map((f) => f.name);
  const harshTop5 = cleansing.hasHarshSulfatesInTop5 || cleansing.alkalineSoaps.length > 0;
  const anyHarshSulfate = cleansing.harshSulfates.length > 0;

  const flaggedIngredients = dedupeNames([
    ...cleansing.harshSulfates,
    ...cleansing.alkalineSoaps,
    ...highDryingAlcohols,
  ]);

  const helpfulIngredients = dedupeNames([
    ...uvFilterNames,
    ...antioxidants,
    ...hairCond.silicones,
    ...hairCond.bondBuilders,
    ...hairCond.cationics,
    ...(anyHarshSulfate ? [] : cleansing.mildSyndets),
    ...hydrating.humectants.filter((h) => /\bpanthenol\b/i.test(cleanName(h))),
  ]);

  let verdict: ContextLensVerdict;
  let summary: string;

  if (harshTop5) {
    verdict = 'avoid';
    summary =
      language === 'ru'
        ? `Жёсткие сульфаты или мыльная база в начале состава (${formatList(flaggedIngredients, 4)}) будут быстро вымывать пигмент и тускнить окрашивание.`
        : `Harsh sulfates or alkaline soaps near the top (${formatList(flaggedIngredients, 4)}) will strip hair color quickly and dull the tone.`;
  } else if (anyHarshSulfate || highDryingAlcohols.length > 0) {
    verdict = 'caution';
    summary =
      language === 'ru'
        ? `Есть компоненты, ускоряющие вымывание или сухость окрашенных волос (${formatList(flaggedIngredients, 4)}). Лучше чередовать с более мягким уходом.`
        : `Contains color-fading or drying agents (${formatList(flaggedIngredients, 4)}). Use sparingly or alternate with color-safe formulas.`;
  } else {
    verdict = 'good';
    const protectRu =
      helpfulIngredients.length > 0
        ? ` Защита и сохранение блеска цвета: ${formatList(helpfulIngredients, 4)}.`
        : '';
    const protectEn =
      helpfulIngredients.length > 0
        ? ` Color-protecting support: ${formatList(helpfulIngredients, 4)}.`
        : '';
    summary =
      language === 'ru'
        ? `Бережно к окрашенным волосам: без жёстких сульфатов, которые вымывают пигмент.${protectRu}`
        : `Color-safe formula: free of harsh color-stripping sulfates.${protectEn}`;
  }

  return {
    id: 'color',
    label,
    verdict,
    summary,
    flaggedIngredients,
    helpfulIngredients,
  };
}

function evaluateOilyScalp(ctx: EvaluationContext): ContextLensItemResult {
  const { ingredients, norms, dbMap, language, rinseOff, lipids, cleansing } = ctx;
  const label =
    language === 'ru' ? ALL_OPTIONS_BY_ID.oily_scalp.labelRu : ALL_OPTIONS_BY_ID.oily_scalp.labelEn;

  const carrierOilNorms = new Set(lipids.carrierOils.map((o) => cleanName(o)));
  const heavyTop6: string[] = [];
  const helpfulActives: string[] = [];

  ingredients.forEach((ing, index) => {
    const norm = norms[index];
    if (!norm) return;
    const dbEntry = lookupDb(ing.name, dbMap);

    if (
      index < 6 &&
      (matchesAny(norm, HEAVY_OCCLUSIVE_OR_RICH_OIL_PATTERNS) ||
        carrierOilNorms.has(norm) ||
        isNonSolubleSilicone(norm, dbEntry))
    ) {
      heavyTop6.push(ing.name);
    }

    if (matchesAny(norm, OILY_SCALP_ACTIVE_PATTERNS)) {
      helpfulActives.push(ing.name);
    }
  });

  const flaggedIngredients = dedupeNames(heavyTop6);
  const helpfulIngredients = dedupeNames([
    ...helpfulActives,
    ...(cleansing.hasCleansingSurfactants
      ? [...cleansing.mildSyndets, ...cleansing.harshSulfates].slice(0, 2)
      : []),
  ]);

  let verdict: ContextLensVerdict;
  let summary: string;

  if (
    flaggedIngredients.length >= 2 ||
    (!rinseOff && flaggedIngredients.length >= 1) ||
    (flaggedIngredients.length >= 1 && helpfulActives.length === 0 && ctx.normType === 'shampoo')
  ) {
    verdict = 'avoid';
    summary =
      language === 'ru'
        ? `Тяжёлые масла, баттеры или силиконы в топ-6 (${formatList(flaggedIngredients, 4)}) быстро утяжелят корни и усилят жирность/наслоение на коже головы.`
        : `Heavy oils, butters, or non-soluble silicones in the top 6 (${formatList(flaggedIngredients, 4)}) can weigh down roots and worsen oily scalp buildup.`;
  } else if (flaggedIngredients.length === 1) {
    verdict = 'caution';
    summary =
      language === 'ru'
        ? `В основе есть плотный компонент (${formatList(flaggedIngredients)}): для жирной кожи головы наносите строго по длине и избегайте корней.`
        : `Contains a richer lipid/silicone up front (${formatList(flaggedIngredients)}): for an oily scalp, keep application strictly to mid-lengths and ends.`;
  } else {
    verdict = 'good';
    const actRu =
      helpfulActives.length > 0
        ? ` Работающие активы для свежести и контроля перхоти: ${formatList(helpfulActives, 4)}.`
        : '';
    const actEn =
      helpfulActives.length > 0
        ? ` Scalp-clearing / anti-dandruff actives: ${formatList(helpfulActives, 4)}.`
        : '';
    summary =
      language === 'ru'
        ? `Не утяжеляет кожу головы — тяжёлых масел, баттеров и силиконов в топ-6 нет.${actRu}`
        : `Won't weigh down an oily scalp — no heavy oils, butters, or non-soluble silicones in the top 6.${actEn}`;
  }

  return {
    id: 'oily_scalp',
    label,
    verdict,
    summary,
    flaggedIngredients,
    helpfulIngredients,
  };
}

function evaluateDamagedHair(ctx: EvaluationContext): ContextLensItemResult {
  const { ingredients, norms, language, cleansing, hairCond, emollient, hydrating } = ctx;
  const label =
    language === 'ru'
      ? ALL_OPTIONS_BY_ID.damaged_hair.labelRu
      : ALL_OPTIONS_BY_ID.damaged_hair.labelEn;

  const highDryingAlcohol: string[] = [];
  const lateDryingAlcohol: string[] = [];
  const top5Salts: string[] = [];
  const extraBondBuilders: string[] = [];

  ingredients.forEach((ing, index) => {
    const norm = norms[index];
    if (!norm) return;
    if (matchesAny(norm, DRYING_ALCOHOL_PATTERNS)) {
      if (index < 6) highDryingAlcohol.push(ing.name);
      else lateDryingAlcohol.push(ing.name);
    }
    if (index < 5 && matchesAny(norm, TEXTURE_DRYING_SALT_PATTERNS)) {
      top5Salts.push(ing.name);
    }
    if (
      /\bhydroxypropylgluconamide\b|\bhydroxypropylammonium gluconate\b|\bmaleic acid\b/i.test(norm)
    ) {
      extraBondBuilders.push(ing.name);
    }
  });

  const helpfulIngredients = dedupeNames([
    ...hairCond.bondBuilders,
    ...extraBondBuilders,
    ...hairCond.proteins,
    ...emollient.barrierLipids,
    ...hairCond.oilsAndButters,
    ...hairCond.cationics,
    ...hairCond.silicones,
    ...hydrating.humectants,
  ]);

  const hasStrongRepairCore =
    hairCond.bondBuilders.length + extraBondBuilders.length > 0 ||
    hairCond.proteins.length > 0 ||
    emollient.barrierLipids.length > 0 ||
    (hairCond.oilsAndButters.length > 0 && hairCond.cationics.length > 0);

  const hasAnySupport = helpfulIngredients.length > 0 || cleansing.mildSyndets.length > 0;
  const harshCleansers = dedupeNames([...cleansing.harshSulfates, ...cleansing.alkalineSoaps]);
  const allDryingAlcohol = dedupeNames([...highDryingAlcohol, ...lateDryingAlcohol]);
  const flaggedIngredients = dedupeNames([...harshCleansers, ...allDryingAlcohol, ...top5Salts]);

  let verdict: ContextLensVerdict;
  let summary: string;

  if (
    cleansing.alkalineSoaps.length > 0 ||
    (cleansing.hasHarshSulfatesInTop5 && !hasStrongRepairCore) ||
    (highDryingAlcohol.length > 0 && !hasStrongRepairCore)
  ) {
    verdict = 'avoid';
    const triggers = dedupeNames([...harshCleansers, ...highDryingAlcohol]);
    summary =
      language === 'ru'
        ? `Пересушит и усилит ломкость повреждённых волос: в составе ${formatList(triggers, 4)} без достаточной восстанавливающей базы.`
        : `Too stripping for dry or damaged hair: contains ${formatList(triggers, 4)} without strong repairing support.`;
  } else if (
    harshCleansers.length > 0 ||
    allDryingAlcohol.length > 0 ||
    top5Salts.length > 0 ||
    !hasAnySupport
  ) {
    verdict = 'caution';
    if (flaggedIngredients.length > 0) {
      const helpRu =
        helpfulIngredients.length > 0
          ? ` Уход смягчают ${formatList(helpfulIngredients, 3)}, но лучше дополнить питательной маской.`
          : ' Обязательно дополняйте питательным кондиционером или маской.';
      const helpEn =
        helpfulIngredients.length > 0
          ? ` Buffered partly by ${formatList(helpfulIngredients, 3)}, yet pairing with a rich mask is recommended.`
          : ' Follow up with a nourishing conditioner or mask.';
      summary =
        language === 'ru'
          ? `В составе есть подсушивающие компоненты (${formatList(flaggedIngredients, 4)}).${helpRu}`
          : `Contains potentially drying components (${formatList(flaggedIngredients, 4)}).${helpEn}`;
    } else {
      summary =
        language === 'ru'
          ? 'В формуле почти нет восстанавливающих активов (протеинов, церамидов, масел или катионных кондиционеров) — повреждённым волосам этого ухода будет недостаточно.'
          : 'Minimal repairing or conditioning actives (proteins, ceramides, oils, or cationics) — likely not nourishing enough on its own for damaged hair.';
    }
  } else {
    verdict = 'good';
    const helpNoteRu =
      helpfulIngredients.length > 0 ? ` (${formatList(helpfulIngredients, 4)})` : '';
    const helpNoteEn =
      helpfulIngredients.length > 0 ? ` (${formatList(helpfulIngredients, 4)})` : '';
    summary =
      language === 'ru'
        ? `Хороший уход для сухих и повреждённых волос: без жёстких сульфатов и сушащего спирта, с восстанавливающими и смягчающими компонентами${helpNoteRu}.`
        : `Great fit for dry/damaged hair: free of harsh sulfates and drying alcohol, supported by repairing and conditioning ingredients${helpNoteEn}.`;
  }

  return {
    id: 'damaged_hair',
    label,
    verdict,
    summary,
    flaggedIngredients,
    helpfulIngredients,
  };
}

// ═══════════════════════════════════════════════════════════════
//  GLOBAL SAFETY / CATEGORY-FIT RECONCILIATION
// ═══════════════════════════════════════════════════════════════

function applyGlobalSafetyGuards(
  item: ContextLensItemResult,
  analysis: AnalysisResult,
  language: 'ru' | 'en',
): ContextLensItemResult {
  let { verdict, summary, flaggedIngredients } = item;

  const prohibited = dedupeNames(analysis.prohibited ?? []);
  if (prohibited.length > 0 && item.id !== 'pregnancy') {
    verdict = 'avoid';
    flaggedIngredients = dedupeNames([...prohibited, ...flaggedIngredients]);
    const stopNote =
      language === 'ru'
        ? ` Внимание: в составе запрещённые по безопасности ЕС вещества (${formatList(prohibited, 4)}) — средство не рекомендуется к применению.`
        : ` Warning: contains EU health-prohibited substance(s) (${formatList(prohibited, 4)}) — do not use regardless of skin or hair context.`;
    summary = `${summary}${stopNote}`;
  }

  if (analysis.categoryFit?.status === 'mismatch') {
    if (verdict === 'good') {
      verdict = 'caution';
    }
    const catLabel =
      language === 'ru'
        ? analysis.categoryFit.titleRu || analysis.productTypeRu || analysis.productType
        : analysis.categoryFit.titleEn || analysis.productType;
    const mismatchNote =
      language === 'ru'
        ? ` Учтите: формула не соответствует выбранной категории (${catLabel}).`
        : ` Note: this formula does not match the selected category (${catLabel}).`;
    summary = `${summary}${mismatchNote}`;
  }

  return {
    ...item,
    verdict,
    summary,
    flaggedIngredients,
  };
}

// ═══════════════════════════════════════════════════════════════
//  MAIN ENTRY POINT
// ═══════════════════════════════════════════════════════════════

const EVALUATORS: Record<ContextLensId, (ctx: EvaluationContext) => ContextLensItemResult> = {
  acne: evaluateAcne,
  dry: evaluateDry,
  oily: evaluateOily,
  rosacea: evaluateRosacea,
  pregnancy: evaluatePregnancy,
  cgm: evaluateCgm,
  color: evaluateColor,
  oily_scalp: evaluateOilyScalp,
  damaged_hair: evaluateDamagedHair,
};

export function evaluateContextLenses(
  analysis: AnalysisResult,
  selectedIds: readonly ContextLensId[],
  language: 'ru' | 'en',
): ContextLensEvaluation {
  const uniqueIds: ContextLensId[] = [];
  const seen = new Set<ContextLensId>();
  for (const id of selectedIds) {
    if (!seen.has(id) && id in EVALUATORS) {
      seen.add(id);
      uniqueIds.push(id);
    }
  }

  if (uniqueIds.length === 0) {
    return { overallVerdict: 'good', items: [] };
  }

  const ctx = buildEvaluationContext(analysis, language);
  const items = uniqueIds.map((id) =>
    applyGlobalSafetyGuards(EVALUATORS[id](ctx), analysis, language),
  );

  return {
    overallVerdict: worstVerdict(items.map((item) => item.verdict)),
    items,
  };
}
