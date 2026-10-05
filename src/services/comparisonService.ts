import {
  ActiveOverlap,
  AnalysisResult,
  CosmeticBagItem,
  ProductAction,
  RoutineConflict,
  RoutineSynergy,
} from '../types';
import { normalizeIngredientName } from '../data/ingestRegistry';
import { isHairProductType } from './hair/curlAnalysisService';
import { getIngredientsCache } from './cosingResolver';
import { scoreActiveEvidence } from './scoring/activeEvidenceScoring';

export interface GoalVerdict {
  goal: string;
  labelRu: string;
  labelEn: string;
  winner: 'A' | 'B' | 'Tie';
  strengthA: number;
  strengthB: number;
  /** Rich verdict sentence in the user's language (RU by default). */
  verdictRu: string;
  verdictEn: string;
  /** Top contributing ingredients from the winning side. */
  contributorsA: string[];
  contributorsB: string[];
}

/**
 * Честный исход сравнения. «Что лучше» определено не всегда: средства разного
 * назначения не сравниваются впрямую, почти равные — эквивалентны, а при
 * нехватке данных честнее сказать «недостаточно сведений», чем выбрать победителя.
 */
export type ComparisonOutcome =
  | 'meaningfully_different'
  | 'practically_equivalent'
  | 'different_purposes'
  | 'insufficient_evidence';

/**
 * Совпадение составов по СПИСКУ INCI (Jaccard). Это НЕ «процент идентичности
 * формулы»: концентрации, источник и версия продукта по списку не определяются.
 */
export interface FormulaSimilarity {
  /** Доля общих канонических ингредиентов (0..1, Jaccard = общие / объединение). */
  overlapRatio: number;
  sharedCount: number;
  totalCount: number;
  /** Подсказка «составы почти совпадают» (высокий overlap), не гарантия идентичности. */
  likelySameFormula: boolean;
}

export interface ComparisonResult {
  // Overlap & Duplication
  duplicateActives: ActiveOverlap[];

  /**
   * Имеет ли смысл сравнивать «кожные» метрики (комедогенность, подход типу
   * кожи). Для средств для волос пора — не тот орган: шампунь не «забивает
   * поры», а тип кожи лица не характеризует средство для длины.
   */
  skinOnlyMetricsRelevant: boolean;

  // Layering Compatibility
  layeringConflicts: RoutineConflict[];
  layeringSynergies: RoutineSynergy[];

  // Direct side-by-side metric comparison
  sideBySide: {
    comedogenic: {
      a: { score: number; level: string; label: string };
      b: { score: number; level: string; label: string };
      winner: 'A' | 'B' | 'Tie';
    };
    skinTypeFit: {
      a: { score: number; label: string };
      b: { score: number; label: string };
      winner: 'A' | 'B' | 'Tie';
    };
    safety: {
      a: { score: number; endocrineRisk: boolean; fungalAcneRisk: boolean };
      b: { score: number; endocrineRisk: boolean; fungalAcneRisk: boolean };
      winner: 'A' | 'B' | 'Tie';
    };
    overallScore: {
      a: number;
      b: number;
      winner: 'A' | 'B' | 'Tie';
    };
    activeSupport: {
      a: { score: number; label: string; topActives: string[] };
      b: { score: number; label: string; topActives: string[] };
      winner: 'A' | 'B' | 'Tie';
    };
    // Type specific metrics (e.g. UV for SPFs)
    uvProtection?: {
      a: { coverage: string; stability: string; label: string };
      b: { coverage: string; stability: string; label: string };
      winner: 'A' | 'B' | 'Tie';
    };
  };

  // Functional comparison based on productProfile.actions
  functionalComparison: {
    axis: string;
    labelRu: string;
    strengthA: number;
    strengthB: number;
    winner: 'A' | 'B' | 'Tie';
    contributorsA: string[];
    contributorsB: string[];
  }[];

  activeEffectiveness: {
    winner: 'A' | 'B' | 'Tie';
    reason: string;
    activesA: {
      name: string;
      concentration: string;
      verdict: string;
      score: number;
    }[];
    activesB: {
      name: string;
      concentration: string;
      verdict: string;
      score: number;
    }[];
  };

  goalWinners: {
    axis: string;
    labelRu: string;
    winner: 'A' | 'B' | 'Tie';
    strengthA: number;
    strengthB: number;
    reason: string;
  }[];

  // Recommendation logic
  recommendation: {
    winner: 'A' | 'B' | 'Tie';
    reason: string;
    prosA: string[];
    prosB: string[];
    consA: string[];
    consB: string[];
  };

  // Goal-based verdicts: rich per-goal recommendations (24+ goals)
  goalVerdicts: GoalVerdict[];

  // Best-for quick reference: maps goal -> product name
  bestFor: { goal: string; labelRu: string; winner: 'A' | 'B' | 'Tie'; reason: string }[];

  /** Честный исход сравнения (см. ComparisonOutcome). */
  outcome: ComparisonOutcome;
  /** Совпадение составов по списку INCI (не идентичность формулы). */
  formulaMatch: FormulaSimilarity;

  // Summary text generated dynamically based on the comparison
  summary: string;
}

const cleanName = normalizeIngredientName;

const ACTIVE_KEYWORDS = [
  {
    class: 'retinoid',
    pattern:
      /retinol|tretinoin|adapalene|retinal|retinyl|retinoic acid|hydroxypinacolone retinoate|granactive|hpr/i,
    name: 'Ретиноиды',
  },
  { class: 'acid_aha', pattern: /glycolic|lactic|mandelic|malic acid/i, name: 'AHA кислоты' },
  { class: 'acid_bha', pattern: /salicylic|betaine salicylate/i, name: 'BHA кислоты' },
  { class: 'vitamin_c', pattern: /ascorbic|ascorbyl|vitamin c/i, name: 'Витамин С' },
  { class: 'niacinamide', pattern: /niacinamide/i, name: 'Ниацинамид' },
  { class: 'peptide', pattern: /peptide|copper/i, name: 'Пептиды' },
  { class: 'benzoyl_peroxide', pattern: /benzoyl peroxide/i, name: 'Бензоил пероксид' },
];

const ACTION_LABELS: Record<string, string> = {
  hydration: 'Увлажнение',
  barrier: 'Барьер',
  antioxidant: 'Антиоксиданты',
  soothing: 'Успокаивающее действие',
  brightening: 'Осветление',
  exfoliation: 'Обновление',
  anti_aging: 'Антивозрастной уход',
  sebum_control: 'Контроль себума',
  sun_protection: 'Солнцезащита',
  anti_acne: 'Против акне',
  // Extended goals (detected from ingredient patterns)
  deep_hydration: 'Глубокое увлажнение',
  pore_minimizing: 'Сужение пор',
  firming: 'Упругость',
  anti_inflammation: 'Противовоспалительное',
  wound_healing: 'Заживление',
  oil_control: 'Контроль жирности',
  sensitivity_relief: 'Снятие чувствительности',
  redness_reduction: 'Уменьшение покраснений',
  texture_smoothing: 'Выравнивание текстуры',
  hyperpigmentation: 'Пигментация',
  dark_circles: 'Тёмные круги',
  puffiness: 'Отёчность',
  scalp_health: 'Здоровье кожи головы',
  moisturizing: 'Питание',
};

const ACTION_LABELS_EN: Record<string, string> = {
  hydration: 'Hydration',
  barrier: 'Barrier repair',
  antioxidant: 'Antioxidant',
  soothing: 'Soothing',
  brightening: 'Brightening',
  exfoliation: 'Exfoliation',
  anti_aging: 'Anti-aging',
  sebum_control: 'Sebum control',
  sun_protection: 'Sun protection',
  anti_acne: 'Anti-acne',
  deep_hydration: 'Deep hydration',
  pore_minimizing: 'Pore minimizing',
  firming: 'Firming',
  anti_inflammation: 'Anti-inflammation',
  wound_healing: 'Wound healing',
  oil_control: 'Oil control',
  sensitivity_relief: 'Sensitivity relief',
  redness_reduction: 'Redness reduction',
  texture_smoothing: 'Texture smoothing',
  hyperpigmentation: 'Hyperpigmentation',
  dark_circles: 'Dark circles',
  puffiness: 'Puffiness',
  scalp_health: 'Scalp health',
  moisturizing: 'Moisturizing',
};

/** Goal patterns detected from ingredient names (beyond action axes). */
const GOAL_PATTERNS: { goal: string; pattern: RegExp; contributors: string[] }[] = [
  {
    goal: 'deep_hydration',
    pattern: /hyaluron|sodium hyaluronate|hydrolyzed hyaluronic|trehalose|betaine/i,
    contributors: ['Hyaluronic Acid', 'Trehalose'],
  },
  {
    goal: 'pore_minimizing',
    pattern: /salicylic|niacinamide|zinc pca|witch hazel/i,
    contributors: ['Salicylic Acid', 'Niacinamide'],
  },
  {
    goal: 'firming',
    pattern: /peptide|copper|collagen|elastin|adeno/i,
    contributors: ['Peptides', 'Collagen'],
  },
  {
    goal: 'anti_inflammation',
    pattern: /centella|madecassoside|asiaticoside|allantoin|bisabolol|licorice/i,
    contributors: ['Centella', 'Allantoin'],
  },
  {
    goal: 'wound_healing',
    pattern: /panthenol|allantoin|centella|madecassoside|zinc oxide/i,
    contributors: ['Panthenol', 'Centella'],
  },
  {
    goal: 'oil_control',
    pattern: /zinc pca|niacinamide|salicylic|sulfur|kaolin|charcoal/i,
    contributors: ['Zinc PCA', 'Niacinamide'],
  },
  {
    goal: 'sensitivity_relief',
    pattern: /centella|allantoin|bisabolol|oat|colloidal|panthenol|madecassoside/i,
    contributors: ['Centella', 'Bisabolol'],
  },
  {
    goal: 'redness_reduction',
    pattern: /azelaic|niacinamide|centella|licorice|green tea|tranexamic/i,
    contributors: ['Azelaic Acid', 'Niacinamide'],
  },
  {
    goal: 'texture_smoothing',
    pattern: /glycolic|lactic|salicylic|retinol|retinal|urea|papain/i,
    contributors: ['AHA/BHA', 'Retinol'],
  },
  {
    goal: 'hyperpigmentation',
    pattern: /arbutin|tranexamic|kojic|azelaic|vitamin c|ascorbic|niacinamide|alpha.arbutin/i,
    contributors: ['Arbutin', 'Vitamin C'],
  },
  {
    goal: 'dark_circles',
    pattern: /caffeine|vitamin k|retinol|peptide|niacinamide/i,
    contributors: ['Caffeine', 'Vitamin K'],
  },
  {
    goal: 'puffiness',
    pattern: /caffeine|green tea|horse chestnut|escin|dextran/i,
    contributors: ['Caffeine', 'Green Tea'],
  },
  {
    goal: 'scalp_health',
    pattern: /salicylic|zinc pyrithione|ketoconazole|piroctone|tea tree|menthol|climbazole/i,
    contributors: ['Zinc Pyrithione', 'Tea Tree'],
  },
  {
    goal: 'moisturizing',
    pattern: /squalane|shea|jojoba|ceramide|fatty acid|triglyceride|cocoa butter/i,
    contributors: ['Squalane', 'Ceramides'],
  },
];

type ActiveSignal = {
  name: string;
  concentration: string;
  verdict: string;
  score: number;
  normalizedName: string;
};

function buildActionMap(analysis: AnalysisResult): Map<string, ProductAction> {
  return new Map((analysis.productProfile?.actions || []).map((action) => [action.axis, action]));
}

function buildActiveSignals(analysis: AnalysisResult): ActiveSignal[] {
  const db = getIngredientsCache();
  const evidence = analysis.concentrationAnalysis?.keyActives || [];

  return evidence
    .filter(
      (item) =>
        item.source === 'declared_by_brand' ||
        item.minEffectivePct != null ||
        item.verdict !== 'insufficient_data',
    )
    .map((item) => {
      const dbEntry = db.get(cleanName(item.name));
      const scored = scoreActiveEvidence(item, dbEntry);

      return {
        name: dbEntry?.name || item.name,
        concentration: item.concentrationLabel,
        verdict:
          item.verdict === 'above_effective_threshold'
            ? 'выше порога'
            : item.verdict === 'possible_working_range'
              ? 'рабочий диапазон возможен'
              : item.verdict === 'below_likely_threshold'
                ? 'вероятно ниже порога'
                : 'данных мало',
        score: scored.points,
        normalizedName: cleanName(item.name),
      };
    })
    .sort((a, b) => b.score - a.score);
}

function buildActiveOverlap(
  productA: CosmeticBagItem,
  productB: CosmeticBagItem,
  signalsA: ActiveSignal[],
  signalsB: ActiveSignal[],
): ActiveOverlap[] {
  const duplicateActives: ActiveOverlap[] = [];
  const seen = new Set<string>();

  const signalNamesB = new Set(signalsB.map((item) => item.normalizedName));

  for (const item of signalsA) {
    if (signalNamesB.has(item.normalizedName) && !seen.has(item.normalizedName)) {
      seen.add(item.normalizedName);
      duplicateActives.push({
        activeClass: item.normalizedName,
        labelRu: item.name,
        products: [productA.name, productB.name],
        severity: 'high',
        adviceRu: `Оба средства содержат ${item.name} с заметным функциональным сигналом. Наслаивание может дать дублирование эффекта и ухудшить переносимость.`,
      });
    }
  }

  const namesA = productA.ingredients.map((i) => i.name.toLowerCase());
  const namesB = productB.ingredients.map((i) => i.name.toLowerCase());

  ACTIVE_KEYWORDS.forEach((kw) => {
    const inA = namesA.some((n) => kw.pattern.test(n));
    const inB = namesB.some((n) => kw.pattern.test(n));
    if (inA && inB && !seen.has(kw.class)) {
      seen.add(kw.class);
      duplicateActives.push({
        activeClass: kw.class,
        labelRu: kw.name,
        products: [productA.name, productB.name],
        severity: 'high',
        adviceRu: `Оба средства содержат ${kw.name}. Использование их вместе может вызвать передозировку актива и раздражение кожи.`,
      });
    }
  });

  return duplicateActives;
}

function buildCrossProductInteractions(
  productA: CosmeticBagItem,
  productB: CosmeticBagItem,
  signalsA: ActiveSignal[],
  signalsB: ActiveSignal[],
): {
  layeringConflicts: RoutineConflict[];
  layeringSynergies: RoutineSynergy[];
} {
  const db = getIngredientsCache();
  const namesA = new Set([
    ...productA.ingredients.map((item) => cleanName(item.name)),
    ...signalsA.map((item) => item.normalizedName),
  ]);
  const namesB = new Set([
    ...productB.ingredients.map((item) => cleanName(item.name)),
    ...signalsB.map((item) => item.normalizedName),
  ]);
  const conflictKeys = new Set<string>();
  const synergyKeys = new Set<string>();
  const layeringConflicts: RoutineConflict[] = [];
  const layeringSynergies: RoutineSynergy[] = [];

  for (const left of namesA) {
    const dbEntry = db.get(left);
    if (!dbEntry) continue;

    for (const conflict of dbEntry.conflicts || []) {
      const normalizedConflict = cleanName(conflict);
      if (!namesB.has(normalizedConflict)) continue;
      const key = [left, normalizedConflict].sort().join('::');
      if (conflictKeys.has(key)) continue;
      conflictKeys.add(key);

      layeringConflicts.push({
        severity: 'warning',
        products: [productA.name, productB.name],
        reason: `${dbEntry.name} + ${conflict}`,
        recommendation: `В одной связке встречается конфликт ${dbEntry.name} и ${conflict}. Лучше разнести средства по времени использования.`,
      });
    }

    for (const synergy of dbEntry.synergies || []) {
      const normalizedSynergy = cleanName(synergy);
      if (!namesB.has(normalizedSynergy)) continue;
      const key = [left, normalizedSynergy].sort().join('::');
      if (synergyKeys.has(key)) continue;
      synergyKeys.add(key);

      layeringSynergies.push({
        products: [productA.name, productB.name],
        benefit: `${dbEntry.name} + ${synergy}`,
        mechanism:
          'В базе есть указание, что эти компоненты усиливают общий эффект при грамотном наслаивании.',
      });
    }
  }

  const namesALegacy = Array.from(namesA);
  const namesBLegacy = Array.from(namesB);
  const hasRetinolA = namesALegacy.some((n) => /retinol|tretinoin|adapalene|retinal/.test(n));
  const hasRetinolB = namesBLegacy.some((n) => /retinol|tretinoin|adapalene|retinal/.test(n));
  const hasAcidA = namesALegacy.some((n) => /glycolic|salicylic|lactic|mandelic|aha|bha/.test(n));
  const hasAcidB = namesBLegacy.some((n) => /glycolic|salicylic|lactic|mandelic|aha|bha/.test(n));
  const hasVitCA = namesALegacy.some((n) => /ascorbic/.test(n));
  const hasVitCB = namesBLegacy.some((n) => /ascorbic/.test(n));
  const hasPeptideA = namesALegacy.some((n) => /copper|peptide/.test(n));
  const hasPeptideB = namesBLegacy.some((n) => /copper|peptide/.test(n));
  const hasCeramideA = namesALegacy.some((n) => /ceramide/.test(n));
  const hasCeramideB = namesBLegacy.some((n) => /ceramide/.test(n));

  if ((hasRetinolA && hasAcidB) || (hasRetinolB && hasAcidA)) {
    layeringConflicts.push({
      severity: 'warning',
      products: [productA.name, productB.name],
      reason: 'Ретиноид + кислоты',
      recommendation:
        'Одновременное наслаивание ретиноида и кислот повышает риск раздражения. Разнесите по разным дням или рутинам.',
    });
  }

  if ((hasVitCA && hasPeptideB) || (hasVitCB && hasPeptideA)) {
    layeringConflicts.push({
      severity: 'info',
      products: [productA.name, productB.name],
      reason: 'Кислый витамин C + пептиды',
      recommendation:
        'Кислая форма витамина C может конфликтовать с частью пептидов, особенно медных. Лучше разнести использование.',
    });
  }

  if ((hasRetinolA && hasCeramideB) || (hasRetinolB && hasCeramideA)) {
    layeringSynergies.push({
      products: [productA.name, productB.name],
      benefit: 'Ретиноид + восстановление барьера',
      mechanism:
        'Церамиды помогают компенсировать нагрузку на барьер, которую может давать ретиноидный уход.',
    });
  }

  return {
    layeringConflicts,
    layeringSynergies,
  };
}

function getActiveSupportScore(signals: ActiveSignal[]): {
  score: number;
  label: string;
  topActives: string[];
} {
  const topSignals = signals.slice(0, 4);
  const maxPossible = 4 * 32;
  const raw = topSignals.reduce((sum, item) => sum + item.score, 0);
  const score = maxPossible > 0 ? Math.round((raw / maxPossible) * 100) : 0;

  return {
    score,
    label: `${score}/100`,
    topActives: topSignals.map((item) => item.name),
  };
}

function buildGoalWinners(
  analysisA: AnalysisResult,
  analysisB: AnalysisResult,
): ComparisonResult['goalWinners'] {
  const actionsA = buildActionMap(analysisA);
  const actionsB = buildActionMap(analysisB);
  const allAxes = new Set([...actionsA.keys(), ...actionsB.keys()]);

  return Array.from(allAxes)
    .map((axis) => {
      const actionA = actionsA.get(axis);
      const actionB = actionsB.get(axis);
      const strengthA = actionA?.strength || 0;
      const strengthB = actionB?.strength || 0;
      const winner: ComparisonResult['goalWinners'][number]['winner'] =
        strengthA > strengthB ? 'A' : strengthB > strengthA ? 'B' : 'Tie';
      const leader = winner === 'A' ? actionA : actionB;

      return {
        axis,
        labelRu: actionA?.labelRu || actionB?.labelRu || ACTION_LABELS[axis] || axis,
        winner,
        strengthA,
        strengthB,
        reason:
          winner === 'Tie'
            ? 'Оба продукта закрывают эту задачу примерно на одном уровне.'
            : `Побеждает за счет более выраженного профиля по оси "${actionA?.labelRu || actionB?.labelRu || ACTION_LABELS[axis] || axis}"${leader?.contributors?.[0] ? `: ключевой вклад дает ${leader.contributors[0]}` : '.'}`,
      };
    })
    .filter((item) => item.strengthA > 0 || item.strengthB > 0)
    .sort((a, b) => Math.max(b.strengthA, b.strengthB) - Math.max(a.strengthA, a.strengthB));
}

/**
 * Build rich goal-based verdicts combining action axes + ingredient pattern detection.
 * Produces 24+ goal verdicts with concrete recommendations.
 */
function buildGoalVerdicts(
  analysisA: AnalysisResult,
  analysisB: AnalysisResult,
  nameA: string,
  nameB: string,
): GoalVerdict[] {
  const verdicts: GoalVerdict[] = [];
  const actionsA = buildActionMap(analysisA);
  const actionsB = buildActionMap(analysisB);
  const namesA = analysisA.ingredients.map((i) => i.name.toLowerCase());
  const namesB = analysisB.ingredients.map((i) => i.name.toLowerCase());

  // 1. Action-based goals (from productProfile.actions)
  const allActionAxes = new Set([...actionsA.keys(), ...actionsB.keys()]);
  for (const axis of allActionAxes) {
    const actionA = actionsA.get(axis);
    const actionB = actionsB.get(axis);
    const strengthA = actionA?.strength || 0;
    const strengthB = actionB?.strength || 0;
    if (strengthA === 0 && strengthB === 0) continue;

    const winner: 'A' | 'B' | 'Tie' =
      strengthA > strengthB ? 'A' : strengthB > strengthA ? 'B' : 'Tie';
    const labelRu = ACTION_LABELS[axis] || actionA?.labelRu || actionB?.labelRu || axis;
    const labelEn = ACTION_LABELS_EN[axis] || axis;
    const contribsA = actionA?.contributors || [];
    const contribsB = actionB?.contributors || [];

    const verdictRu = buildVerdictText(
      winner,
      nameA,
      nameB,
      labelRu,
      contribsA,
      contribsB,
      strengthA,
      strengthB,
      'ru',
    );
    const verdictEn = buildVerdictText(
      winner,
      nameA,
      nameB,
      labelEn,
      contribsA,
      contribsB,
      strengthA,
      strengthB,
      'en',
    );

    verdicts.push({
      goal: axis,
      labelRu,
      labelEn,
      winner,
      strengthA,
      strengthB,
      verdictRu,
      verdictEn,
      contributorsA: contribsA,
      contributorsB: contribsB,
    });
  }

  // 2. Pattern-based goals (detected from ingredient lists)
  for (const gp of GOAL_PATTERNS) {
    // Skip if already covered by action axes
    if (allActionAxes.has(gp.goal)) continue;

    const matchedA = namesA.filter((n) => gp.pattern.test(n));
    const matchedB = namesB.filter((n) => gp.pattern.test(n));
    const strengthA = matchedA.length > 0 ? Math.min(3, matchedA.length) : 0;
    const strengthB = matchedB.length > 0 ? Math.min(3, matchedB.length) : 0;
    if (strengthA === 0 && strengthB === 0) continue;

    const winner: 'A' | 'B' | 'Tie' =
      strengthA > strengthB ? 'A' : strengthB > strengthA ? 'B' : 'Tie';
    const labelRu = ACTION_LABELS[gp.goal] || gp.goal;
    const labelEn = ACTION_LABELS_EN[gp.goal] || gp.goal;

    // Find actual matched ingredient names for contributors
    const contribsA = matchedA.map((n) => {
      const ing = analysisA.ingredients.find((i) => i.name.toLowerCase() === n);
      return ing?.name || n;
    });
    const contribsB = matchedB.map((n) => {
      const ing = analysisB.ingredients.find((i) => i.name.toLowerCase() === n);
      return ing?.name || n;
    });

    const verdictRu = buildVerdictText(
      winner,
      nameA,
      nameB,
      labelRu,
      contribsA,
      contribsB,
      strengthA,
      strengthB,
      'ru',
    );
    const verdictEn = buildVerdictText(
      winner,
      nameA,
      nameB,
      labelEn,
      contribsA,
      contribsB,
      strengthA,
      strengthB,
      'en',
    );

    verdicts.push({
      goal: gp.goal,
      labelRu,
      labelEn,
      winner,
      strengthA,
      strengthB,
      verdictRu,
      verdictEn,
      contributorsA: contribsA,
      contributorsB: contribsB,
    });
  }

  // Sort: highest max strength first, then non-tie first
  verdicts.sort((a, b) => {
    const maxA = Math.max(a.strengthA, a.strengthB);
    const maxB = Math.max(b.strengthA, b.strengthB);
    if (maxB !== maxA) return maxB - maxA;
    // Non-tie first
    if (a.winner !== 'Tie' && b.winner === 'Tie') return -1;
    if (a.winner === 'Tie' && b.winner !== 'Tie') return 1;
    return 0;
  });

  return verdicts;
}

/** Generate a rich verdict sentence for a single goal. */
function buildVerdictText(
  winner: 'A' | 'B' | 'Tie',
  nameA: string,
  nameB: string,
  label: string,
  contribsA: string[],
  contribsB: string[],
  strengthA: number,
  strengthB: number,
  lang: 'ru' | 'en',
): string {
  if (winner === 'Tie') {
    return lang === 'ru'
      ? `Оба средства одинаково закрывают задачу «${label}». Выбирайте по другим критериям.`
      : `Both products equally address "${label}". Choose based on other criteria.`;
  }

  const winnerName = winner === 'A' ? nameA : nameB;
  const loserName = winner === 'A' ? nameB : nameA;
  const winnerContribs = winner === 'A' ? contribsA : contribsB;
  const loserContribs = winner === 'A' ? contribsB : contribsA;
  const winnerStrength = winner === 'A' ? strengthA : strengthB;
  const loserStrength = winner === 'A' ? strengthB : strengthA;

  const contribText =
    winnerContribs.length > 0
      ? lang === 'ru'
        ? ` за счёт ${winnerContribs.slice(0, 2).join(', ')}`
        : ` thanks to ${winnerContribs.slice(0, 2).join(', ')}`
      : '';

  const loserContribText =
    loserContribs.length > 0 && loserStrength > 0
      ? lang === 'ru'
        ? `, тогда как ${loserName} опирается на ${loserContribs.slice(0, 2).join(', ')}`
        : `, while ${loserName} relies on ${loserContribs.slice(0, 2).join(', ')}`
      : loserStrength === 0
        ? lang === 'ru'
          ? `, тогда как ${loserName} не имеет выраженных активов для этой задачи`
          : `, while ${loserName} lacks significant actives for this goal`
        : '';

  if (lang === 'ru') {
    if (winnerStrength >= 3) {
      return `Для задачи «${label}» однозначно берите ${winnerName}${contribText}${loserContribText}. Сильный профиль — ${strengthLabelRu(winnerStrength)}.`;
    }
    return `Если ваша цель — ${label.toLowerCase()}, ${winnerName} подойдёт лучше${contribText}${loserContribText}.`;
  }

  // English
  if (winnerStrength >= 3) {
    return `For ${label.toLowerCase()}, go with ${winnerName}${contribText}${loserContribText}. Strong profile — ${strengthLabelEn(winnerStrength)}.`;
  }
  return `If your goal is ${label.toLowerCase()}, ${winnerName} is the better choice${contribText}${loserContribText}.`;
}

function strengthLabelRu(s: number): string {
  if (s >= 3) return 'выраженный эффект';
  if (s === 2) return 'умеренный эффект';
  return 'лёгкий эффект';
}

function strengthLabelEn(s: number): string {
  if (s >= 3) return 'strong effect';
  if (s === 2) return 'moderate effect';
  return 'mild effect';
}

/** Классы назначения: нельзя честно сравнивать «что лучше» между разными классами.
 *  productType в AnalysisResult типизирован как string, поэтому наборы строковые. */
const HAIR_TYPES = new Set<string>([
  'shampoo',
  'conditioner',
  'hair_mask',
  'hair_oil',
  'hair_serum',
  'leave_in',
  'scalp_care',
  'scalp_scrub',
  'hair_spf',
  'styling',
]);
const WASH_OFF_TYPES = new Set<string>(['cleanser', 'mask', 'pads']);
const LEAVE_ON_TREAT_TYPES = new Set<string>([
  'serum',
  'cream',
  'eye_cream',
  'essence',
  'ampoule',
  'toner',
]);

type PurposeClass = 'hair' | 'spf' | 'wash_off' | 'leave_on' | 'other';

function purposeClass(t: string | undefined): PurposeClass {
  if (!t) return 'other';
  if (HAIR_TYPES.has(t)) return 'hair';
  if (t === 'spf') return 'spf';
  if (WASH_OFF_TYPES.has(t)) return 'wash_off';
  if (LEAVE_ON_TREAT_TYPES.has(t)) return 'leave_on';
  return 'other';
}

/**
 * Разное назначение: волосы vs лицо, SPF vs уход, смываемое vs несмываемое.
 * Консервативно: если класс одного из средств не определён ('other'), НЕ
 * утверждаем «разные цели» — нет данных, чтобы так говорить.
 */
function isDifferentPurposes(a?: string, b?: string): boolean {
  const ca = purposeClass(a);
  const cb = purposeClass(b);
  if (ca === 'other' || cb === 'other') return false;
  return ca !== cb;
}

/** Совпадение составов по списку INCI (Jaccard). Честно: не идентичность формулы. */
function computeFormulaMatch(a: CosmeticBagItem, b: CosmeticBagItem): FormulaSimilarity {
  const setA = new Set(
    (a.ingredients ?? []).map((i) => cleanName(i.name)).filter((n): n is string => !!n),
  );
  const setB = new Set(
    (b.ingredients ?? []).map((i) => cleanName(i.name)).filter((n): n is string => !!n),
  );
  let shared = 0;
  for (const x of setA) if (setB.has(x)) shared++;
  const union = new Set([...setA, ...setB]).size;
  const overlapRatio = union > 0 ? shared / union : 0;
  return {
    overlapRatio: Math.round(overlapRatio * 100) / 100,
    sharedCount: shared,
    totalCount: union,
    likelySameFormula: overlapRatio >= 0.85 && shared >= 5,
  };
}

export function compareTwoProducts(
  productA: CosmeticBagItem,
  analysisA: AnalysisResult,
  productB: CosmeticBagItem,
  analysisB: AnalysisResult,
): ComparisonResult {
  const signalsA = buildActiveSignals(analysisA);
  const signalsB = buildActiveSignals(analysisB);
  const duplicateActives = buildActiveOverlap(productA, productB, signalsA, signalsB);
  const { layeringConflicts, layeringSynergies } = buildCrossProductInteractions(
    productA,
    productB,
    signalsA,
    signalsB,
  );

  // 3. Side-by-side comparison
  const getSafetyScore = (analysis: AnalysisResult) =>
    analysis.scales?.find((s) => s.id === 'safety')?.score ?? 0;

  // Calculate average skin fit score from all valid skin types
  const getAvgSkinFit = (analysis: AnalysisResult) => {
    if (!analysis.skinTypeFit) return 0;
    const scores = [
      analysis.skinTypeFit.oily?.score,
      analysis.skinTypeFit.dry?.score,
      analysis.skinTypeFit.sensitive?.score,
      analysis.skinTypeFit.acne?.score,
    ].filter((s) => s !== undefined && s !== null) as number[];
    if (scores.length === 0) return 0;
    return scores.reduce((a, b) => a + b, 0) / scores.length;
  };

  const getComedogenicScore = (analysis: AnalysisResult) => {
    // 0 is best, 5 is worst. We invert it for "higher is better" comparison (100 = best)
    const index = analysis.comedogenicAnalysis?.productIndex ?? analysis.comedogenicIndex ?? 0;
    return Math.max(0, 100 - index * 20);
  };

  const aSkinFit = getAvgSkinFit(analysisA);
  const bSkinFit = getAvgSkinFit(analysisB);
  const aComedogenic = getComedogenicScore(analysisA);
  const bComedogenic = getComedogenicScore(analysisB);
  const activeSupportA = getActiveSupportScore(signalsA);
  const activeSupportB = getActiveSupportScore(signalsB);

  const sideBySide: ComparisonResult['sideBySide'] = {
    comedogenic: {
      a: {
        score: aComedogenic,
        level: analysisA.comedogenicAnalysis?.riskLevel ?? analysisA.comedogenicRisk ?? 'unknown',
        label: `${Math.round(aComedogenic)}/100`,
      },
      b: {
        score: bComedogenic,
        level: analysisB.comedogenicAnalysis?.riskLevel ?? analysisB.comedogenicRisk ?? 'unknown',
        label: `${Math.round(bComedogenic)}/100`,
      },
      winner: 'Tie' as 'A' | 'B' | 'Tie',
    },
    skinTypeFit: {
      a: {
        score: aSkinFit,
        label: `${Math.round((aSkinFit + 1) * 50)}/100`, // Map -1..1 to 0..100
      },
      b: {
        score: bSkinFit,
        label: `${Math.round((bSkinFit + 1) * 50)}/100`,
      },
      winner: 'Tie' as 'A' | 'B' | 'Tie',
    },
    safety: {
      a: {
        score: getSafetyScore(analysisA),
        endocrineRisk: analysisA.endocrine?.hasDisruptors ?? false,
        fungalAcneRisk: !(analysisA.fungalAcne?.isSafe ?? true),
      },
      b: {
        score: getSafetyScore(analysisB),
        endocrineRisk: analysisB.endocrine?.hasDisruptors ?? false,
        fungalAcneRisk: !(analysisB.fungalAcne?.isSafe ?? true),
      },
      winner: 'Tie' as 'A' | 'B' | 'Tie',
    },
    overallScore: {
      a: analysisA.overallScore,
      b: analysisB.overallScore,
      winner: 'Tie' as 'A' | 'B' | 'Tie',
    },
    activeSupport: {
      a: activeSupportA,
      b: activeSupportB,
      winner: 'Tie' as 'A' | 'B' | 'Tie',
    },
  };

  // Determine winners (higher is better for scores)
  if (sideBySide.comedogenic.a.score > sideBySide.comedogenic.b.score)
    sideBySide.comedogenic.winner = 'A';
  else if (sideBySide.comedogenic.b.score > sideBySide.comedogenic.a.score)
    sideBySide.comedogenic.winner = 'B';

  if (sideBySide.skinTypeFit.a.score > sideBySide.skinTypeFit.b.score)
    sideBySide.skinTypeFit.winner = 'A';
  else if (sideBySide.skinTypeFit.b.score > sideBySide.skinTypeFit.a.score)
    sideBySide.skinTypeFit.winner = 'B';

  if (sideBySide.overallScore.a > sideBySide.overallScore.b) sideBySide.overallScore.winner = 'A';
  else if (sideBySide.overallScore.b > sideBySide.overallScore.a)
    sideBySide.overallScore.winner = 'B';

  if (sideBySide.activeSupport.a.score > sideBySide.activeSupport.b.score)
    sideBySide.activeSupport.winner = 'A';
  else if (sideBySide.activeSupport.b.score > sideBySide.activeSupport.a.score)
    sideBySide.activeSupport.winner = 'B';

  // 4. UV Protection comparison if both are SPFs
  const isSpfA = analysisA.productType === 'spf' || analysisA.uvProtection?.hasUVFilters;
  const isSpfB = analysisB.productType === 'spf' || analysisB.uvProtection?.hasUVFilters;

  if (isSpfA && isSpfB && analysisA.uvProtection && analysisB.uvProtection) {
    const coverageScore = (c: string) =>
      c === 'broad_spectrum_mineral'
        ? 4
        : c === 'broad_spectrum'
          ? 3
          : c === 'uva_only' || c === 'uvb_only'
            ? 2
            : 1;
    const stabilityScore = (s: string) => (s === 'stable' ? 3 : s === 'mixed' ? 2 : 1);

    const aUvScore =
      coverageScore(analysisA.uvProtection.coverage) +
      stabilityScore(analysisA.uvProtection.stability);
    const bUvScore =
      coverageScore(analysisB.uvProtection.coverage) +
      stabilityScore(analysisB.uvProtection.stability);

    const getCoverageLabel = (c: string) => {
      if (c === 'broad_spectrum_mineral') return 'Широкий спектр (Мин.)';
      if (c === 'broad_spectrum') return 'Широкий спектр';
      if (c === 'uva_only') return 'Только UVA';
      if (c === 'uvb_only') return 'Только UVB';
      return 'Слабая';
    };

    sideBySide.uvProtection = {
      a: {
        coverage: analysisA.uvProtection.coverage,
        stability: analysisA.uvProtection.stability,
        label: getCoverageLabel(analysisA.uvProtection.coverage),
      },
      b: {
        coverage: analysisB.uvProtection.coverage,
        stability: analysisB.uvProtection.stability,
        label: getCoverageLabel(analysisB.uvProtection.coverage),
      },
      winner: aUvScore > bUvScore ? 'A' : bUvScore > aUvScore ? 'B' : 'Tie',
    };
  }

  // 5. Generate Pros and Cons
  const prosA: string[] = [];
  const prosB: string[] = [];
  const consA: string[] = [];
  const consB: string[] = [];

  // Overall Score
  if (sideBySide.overallScore.a - sideBySide.overallScore.b >= 10) {
    prosA.push('Значительно более чистый и безопасный состав');
    consB.push('Состав хуже, чем у аналога');
  } else if (sideBySide.overallScore.b - sideBySide.overallScore.a >= 10) {
    prosB.push('Значительно более чистый и безопасный состав');
    consA.push('Состав хуже, чем у аналога');
  } else if (sideBySide.overallScore.a > sideBySide.overallScore.b) {
    prosA.push('Немного более высокий рейтинг состава');
  } else if (sideBySide.overallScore.b > sideBySide.overallScore.a) {
    prosB.push('Немного более высокий рейтинг состава');
  }

  // Skin Fit
  if (sideBySide.skinTypeFit.winner === 'A') {
    prosA.push('Лучше подходит для вашего типа кожи');
    if (sideBySide.skinTypeFit.a.score > 0.5 && sideBySide.skinTypeFit.b.score < -0.2) {
      consB.push('Может не подойти вашему типу кожи');
    }
  }
  if (sideBySide.skinTypeFit.winner === 'B') {
    prosB.push('Лучше подходит для вашего типа кожи');
    if (sideBySide.skinTypeFit.b.score > 0.5 && sideBySide.skinTypeFit.a.score < -0.2) {
      consA.push('Может не подойти вашему типу кожи');
    }
  }

  // Comedogenic
  if (sideBySide.comedogenic.winner === 'A' && sideBySide.comedogenic.b.score < 80) {
    prosA.push('Меньше риск забивания пор');
    if (sideBySide.comedogenic.b.score <= 40)
      consB.push('Высокий риск забивания пор (комедогенно)');
  }
  if (sideBySide.comedogenic.winner === 'B' && sideBySide.comedogenic.a.score < 80) {
    prosB.push('Меньше риск забивания пор');
    if (sideBySide.comedogenic.a.score <= 40)
      consA.push('Высокий риск забивания пор (комедогенно)');
  }

  // Endocrine & Fungal
  if (!sideBySide.safety.a.endocrineRisk && sideBySide.safety.b.endocrineRisk) {
    prosA.push('Нет эндокринных разрушителей');
    consB.push('Содержит потенциальные эндокринные разрушители');
  }
  if (!sideBySide.safety.b.endocrineRisk && sideBySide.safety.a.endocrineRisk) {
    prosB.push('Нет эндокринных разрушителей');
    consA.push('Содержит потенциальные эндокринные разрушители');
  }

  if (!sideBySide.safety.a.fungalAcneRisk && sideBySide.safety.b.fungalAcneRisk) {
    prosA.push('Безопасно при грибковом акне');
    consB.push('Не рекомендуется при грибковом акне');
  }
  if (!sideBySide.safety.b.fungalAcneRisk && sideBySide.safety.a.fungalAcneRisk) {
    prosB.push('Безопасно при грибковом акне');
    consA.push('Не рекомендуется при грибковом акне');
  }

  // UV Protection
  if (sideBySide.uvProtection) {
    if (sideBySide.uvProtection.winner === 'A') {
      prosA.push('Более современные и стабильные УФ-фильтры');
      if (
        sideBySide.uvProtection.b.coverage !== 'broad_spectrum' &&
        sideBySide.uvProtection.b.coverage !== 'broad_spectrum_mineral'
      ) {
        consB.push('Слабая защита от всех типов лучей');
      }
    }
    if (sideBySide.uvProtection.winner === 'B') {
      prosB.push('Более современные и стабильные УФ-фильтры');
      if (
        sideBySide.uvProtection.a.coverage !== 'broad_spectrum' &&
        sideBySide.uvProtection.a.coverage !== 'broad_spectrum_mineral'
      ) {
        consA.push('Слабая защита от всех типов лучей');
      }
    }
  }

  // 6. Functional Comparison
  const functionalComparison: ComparisonResult['functionalComparison'] = [];
  const actionsA = analysisA.productProfile?.actions || [];
  const actionsB = analysisB.productProfile?.actions || [];

  const allAxes = new Set([...actionsA.map((a) => a.axis), ...actionsB.map((b) => b.axis)]);

  allAxes.forEach((axis) => {
    const actA = actionsA.find((a) => a.axis === axis);
    const actB = actionsB.find((b) => b.axis === axis);

    const strengthA = actA?.strength || 0;
    const strengthB = actB?.strength || 0;

    // Only include if at least one product has a meaningful strength (>= 1)
    if (strengthA >= 1 || strengthB >= 1) {
      let winner: 'A' | 'B' | 'Tie' = 'Tie';
      if (strengthA > strengthB) winner = 'A';
      else if (strengthB > strengthA) winner = 'B';

      functionalComparison.push({
        axis,
        labelRu: actA?.labelRu || actB?.labelRu || axis,
        strengthA,
        strengthB,
        winner,
        contributorsA: actA?.contributors || [],
        contributorsB: actB?.contributors || [],
      });
    }
  });

  // Sort functional comparison by max strength
  functionalComparison.sort(
    (x, y) => Math.max(y.strengthA, y.strengthB) - Math.max(x.strengthA, x.strengthB),
  );

  // Add functional pros based on strengths
  functionalComparison.forEach((func) => {
    if (func.winner === 'A' && func.strengthA >= 2) {
      prosA.push(`Мощнее действие: ${func.labelRu.toLowerCase()}`);
    } else if (func.winner === 'B' && func.strengthB >= 2) {
      prosB.push(`Мощнее действие: ${func.labelRu.toLowerCase()}`);
    }
  });

  const goalWinners = buildGoalWinners(analysisA, analysisB);
  const activeEffectiveness: ComparisonResult['activeEffectiveness'] = {
    winner:
      activeSupportA.score > activeSupportB.score
        ? 'A'
        : activeSupportB.score > activeSupportA.score
          ? 'B'
          : 'Tie',
    reason:
      activeSupportA.score === activeSupportB.score
        ? 'Оба продукта показывают сопоставимую поддержку активов по текущим данным о концентрациях.'
        : activeSupportA.score > activeSupportB.score
          ? `${productA.name} показывает более сильную поддержку рабочих концентраций активов.`
          : `${productB.name} показывает более сильную поддержку рабочих концентраций активов.`,
    activesA: signalsA.slice(0, 4).map(({ normalizedName: _normalizedName, ...item }) => item),
    activesB: signalsB.slice(0, 4).map(({ normalizedName: _normalizedName, ...item }) => item),
  };

  // 7. Goal verdicts + best-for (нужны до вычисления честного исхода сравнения)
  const goalVerdicts = buildGoalVerdicts(analysisA, analysisB, productA.name, productB.name);
  const bestFor = goalVerdicts
    .filter((v) => v.winner !== 'Tie')
    .slice(0, 8)
    .map((v) => ({
      goal: v.goal,
      labelRu: v.labelRu,
      winner: v.winner,
      reason: v.verdictRu,
    }));

  const tieCount = goalVerdicts.filter((v) => v.winner === 'Tie').length;
  const totalGoals = goalVerdicts.length;
  const similarityRatio = totalGoals > 0 ? tieCount / totalGoals : 0;

  // Совпадение составов по списку INCI (Jaccard) — честно: не идентичность формулы.
  const formulaMatch = computeFormulaMatch(productA, productB);

  // 8. Честный исход: почти равные / разные цели / мало данных / есть различия.
  const scoreDiff = Math.abs(sideBySide.overallScore.a - sideBySide.overallScore.b);
  const activeSupportClose = Math.abs(activeSupportA.score - activeSupportB.score) <= 5;
  const aGoalWins = bestFor.filter((b) => b.winner === 'A').length;
  const bGoalWins = bestFor.filter((b) => b.winner === 'B').length;
  // Каждое средство сильнее под разные задачи → взаимодополняющие, не эквивалент.
  const complementary = aGoalWins > 0 && bGoalWins > 0;
  const insufficientEvidence =
    totalGoals === 0 &&
    functionalComparison.length === 0 &&
    signalsA.length === 0 &&
    signalsB.length === 0;

  let outcome: ComparisonOutcome;
  if (isDifferentPurposes(analysisA.productType, analysisB.productType)) {
    outcome = 'different_purposes';
  } else if (insufficientEvidence) {
    outcome = 'insufficient_evidence';
  } else if (!complementary && similarityRatio >= 0.6 && scoreDiff <= 1 && activeSupportClose) {
    outcome = 'practically_equivalent';
  } else {
    outcome = 'meaningfully_different';
  }

  // 9. Recommendation Logic
  let overallWinner: 'A' | 'B' | 'Tie' = 'Tie';
  let reason = '';

  const goalsWonByA = goalWinners.filter((item) => item.winner === 'A').length;
  const goalsWonByB = goalWinners.filter((item) => item.winner === 'B').length;

  if (
    sideBySide.activeSupport.winner === 'A' &&
    sideBySide.activeSupport.a.score >= sideBySide.activeSupport.b.score + 10
  ) {
    prosA.push('Лучше подтверждены рабочие концентрации активов');
    consB.push('Активы выглядят менее убедительно по концентрационному слою');
  }
  if (
    sideBySide.activeSupport.winner === 'B' &&
    sideBySide.activeSupport.b.score >= sideBySide.activeSupport.a.score + 10
  ) {
    prosB.push('Лучше подтверждены рабочие концентрации активов');
    consA.push('Активы выглядят менее убедительно по концентрационному слою');
  }

  const primaryGoalWinner = goalWinners.find((item) => item.winner !== 'Tie');
  if (primaryGoalWinner?.winner === 'A') {
    prosA.push(`Сильнее под задачу: ${primaryGoalWinner.labelRu.toLowerCase()}`);
  }
  if (primaryGoalWinner?.winner === 'B') {
    prosB.push(`Сильнее под задачу: ${primaryGoalWinner.labelRu.toLowerCase()}`);
  }

  const scoreA =
    prosA.length +
    goalsWonByA +
    (sideBySide.overallScore.winner === 'A' ? 1 : 0) +
    (sideBySide.activeSupport.winner === 'A' ? 1 : 0);
  const scoreB =
    prosB.length +
    goalsWonByB +
    (sideBySide.overallScore.winner === 'B' ? 1 : 0) +
    (sideBySide.activeSupport.winner === 'B' ? 1 : 0);

  if (outcome === 'different_purposes') {
    overallWinner = 'Tie';
    reason = `Это средства разного назначения (${productA.name} и ${productB.name}). Прямое сравнение «что лучше» некорректно: они решают разные задачи и обычно дополняют друг друга, а не заменяют.`;
  } else if (outcome === 'insufficient_evidence') {
    overallWinner = 'Tie';
    reason =
      'Данных слишком мало, чтобы уверенно сравнить эти средства: нет ни сопоставимых задач, ни рабочих активов. Любой вывод был бы догадкой.';
  } else if (outcome === 'practically_equivalent') {
    overallWinner = 'Tie';
    reason = `Различия между ${productA.name} и ${productB.name} — в пределах погрешности оценки: сопоставимый профиль качества и одни и те же задачи. Существенного преимущества ни у одного нет.`;
  } else if (scoreA > scoreB + 1) {
    overallWinner = 'A';
    reason = `Средство ${productA.name} выигрывает по сумме сигналов: лучше поддержка активов, сильнее соответствие ключевым задачам и более уверенный профиль формулы.`;
  } else if (scoreB > scoreA + 1) {
    overallWinner = 'B';
    reason = `Средство ${productB.name} выигрывает по сумме сигналов: лучше поддержка активов, сильнее соответствие ключевым задачам и более уверенный профиль формулы.`;
  } else if (sideBySide.overallScore.a > sideBySide.overallScore.b) {
    overallWinner = 'A';
    reason = `Оба средства хороши, но ${productA.name} имеет небольшое преимущество по чистоте состава.`;
  } else if (sideBySide.overallScore.b > sideBySide.overallScore.a) {
    overallWinner = 'B';
    reason = `Оба средства хороши, но ${productB.name} имеет небольшое преимущество по чистоте состава.`;
  } else {
    reason =
      'Оба средства имеют практически идентичный профиль качества. Выбирайте, исходя из предпочтительной текстуры или цены.';
  }

  // 10. Generate summary (outcome-aware; честная семантика «совпадения»)
  let summary = '';
  if (outcome === 'different_purposes') {
    summary = `Средства разного назначения — прямое сравнение «что лучше» здесь некорректно. ${productA.name} и ${productB.name} решают разные задачи; оценивайте их по своей роли в уходе, а не друг против друга. `;
  } else if (outcome === 'insufficient_evidence') {
    summary =
      'Недостаточно данных для уверенного сравнения: слишком мало сопоставимых сигналов. Сверите составы вручную или добавьте больше сведений о средствах. ';
  } else if (outcome === 'practically_equivalent') {
    const overlapPct = Math.round(formulaMatch.overlapRatio * 100);
    summary = `Средства практически эквивалентны по эффекту: различия оценок в пределах погрешности, задачи совпадают. Совпадение составов по списку ингредиентов — ${overlapPct}% (это не гарантия идентичной формулы: концентрации и версия по INCI не определяются). Выбирайте по текстуре, цене или переносимости. `;
  } else if (duplicateActives.length > 0) {
    summary = `Внимание: Оба средства содержат схожие активы (${duplicateActives.map((d) => d.labelRu).join(', ')}). Их совместное использование может перегрузить кожу. `;
  } else if (layeringConflicts.length > 0) {
    summary = `Средства имеют конфликтующие компоненты и не рекомендуются к наслаиванию в одной рутине. `;
  } else if (bestFor.length >= 2) {
    const topA = bestFor.find((b) => b.winner === 'A');
    const topB = bestFor.find((b) => b.winner === 'B');
    if (topA && topB) {
      summary = `Зависит от ваших целей: для ${topA.labelRu.toLowerCase()} лучше ${productA.name}, а для ${topB.labelRu.toLowerCase()} — ${productB.name}. `;
    } else {
      summary = reason;
    }
  } else if (activeEffectiveness.winner !== 'Tie') {
    summary = `${activeEffectiveness.reason} `;
  } else {
    summary = reason;
  }

  return {
    duplicateActives,
    skinOnlyMetricsRelevant:
      !isHairProductType(analysisA.productType) && !isHairProductType(analysisB.productType),
    layeringConflicts,
    layeringSynergies,
    sideBySide,
    functionalComparison,
    activeEffectiveness,
    goalWinners,
    goalVerdicts,
    bestFor,
    outcome,
    formulaMatch,
    recommendation: {
      winner: overallWinner,
      reason,
      prosA,
      prosB,
      consA,
      consB,
    },
    summary,
  };
}
