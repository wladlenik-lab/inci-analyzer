import {
  ActiveOverlap,
  AnalysisResult,
  CosmeticBagItem,
  ProductAction,
  RoutineConflict,
  RoutineSynergy,
  SkinType,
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
      a: { score: number | null; level: string; label: string };
      b: { score: number | null; level: string; label: string };
      winner: 'A' | 'B' | 'Tie';
    };
    skinTypeFit: {
      a: { score: number | null; label: string };
      b: { score: number | null; label: string };
      winner: 'A' | 'B' | 'Tie';
    };
    safety: {
      a: { score: number | null; endocrineRisk: boolean | null; fungalAcneRisk: boolean | null };
      b: { score: number | null; endocrineRisk: boolean | null; fungalAcneRisk: boolean | null };
      winner: 'A' | 'B' | 'Tie';
    };
    overallScore: {
      a: number | null;
      b: number | null;
      winner: 'A' | 'B' | 'Tie';
    };
    activeSupport: {
      a: { score: number | null; label: string; topActives: string[] };
      b: { score: number | null; label: string; topActives: string[] };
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

export type ComparisonLanguage = 'ru' | 'en';
const pick = (lang: ComparisonLanguage, ru: string, en: string) => (lang === 'en' ? en : ru);

const ACTIVE_KEYWORDS = [
  {
    class: 'retinoid',
    pattern:
      /retinol|tretinoin|adapalene|retinal|retinyl|retinoic acid|hydroxypinacolone retinoate|granactive|hpr/i,
    name: 'Ретиноиды',
    nameEn: 'Retinoids',
  },
  {
    class: 'acid_aha',
    pattern: /glycolic|lactic|mandelic|malic acid/i,
    name: 'AHA кислоты',
    nameEn: 'AHA acids',
  },
  {
    class: 'acid_bha',
    pattern: /salicylic|betaine salicylate/i,
    name: 'BHA кислоты',
    nameEn: 'BHA acids',
  },
  {
    class: 'vitamin_c',
    pattern: /ascorbic|ascorbyl|vitamin c/i,
    name: 'Витамин С',
    nameEn: 'Vitamin C',
  },
  { class: 'niacinamide', pattern: /niacinamide/i, name: 'Ниацинамид', nameEn: 'Niacinamide' },
  { class: 'peptide', pattern: /peptide|copper/i, name: 'Пептиды', nameEn: 'Peptides' },
  {
    class: 'benzoyl_peroxide',
    pattern: /benzoyl peroxide/i,
    name: 'Бензоил пероксид',
    nameEn: 'Benzoyl peroxide',
  },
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

function buildActiveSignals(
  analysis: AnalysisResult,
  language: ComparisonLanguage = 'ru',
): ActiveSignal[] {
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
            ? pick(language, 'выше порога', 'above threshold')
            : item.verdict === 'possible_working_range'
              ? pick(language, 'рабочий диапазон возможен', 'possible working range')
              : item.verdict === 'below_likely_threshold'
                ? pick(language, 'вероятно ниже порога', 'likely below threshold')
                : pick(language, 'данных мало', 'limited data'),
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
  language: ComparisonLanguage = 'ru',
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
        adviceRu: pick(
          language,
          `Оба средства содержат ${item.name} с заметным функциональным сигналом. Наслаивание может дать дублирование эффекта и ухудшить переносимость.`,
          `Both products contain ${item.name} with a meaningful functional signal. Layering them may duplicate the effect and reduce tolerance.`,
        ),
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
        labelRu: pick(language, kw.name, kw.nameEn),
        products: [productA.name, productB.name],
        severity: 'high',
        adviceRu: pick(
          language,
          `Оба средства содержат ${kw.name}. Использование их вместе может вызвать передозировку актива и раздражение кожи.`,
          `Both products contain ${kw.nameEn}. Using them together may overdose the active and irritate the skin.`,
        ),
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
  language: ComparisonLanguage = 'ru',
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
        recommendation: pick(
          language,
          `В одной связке встречается конфликт ${dbEntry.name} и ${conflict}. Лучше разнести средства по времени использования.`,
          `This pair contains a conflict between ${dbEntry.name} and ${conflict}. Separate them by time of use.`,
        ),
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
        mechanism: pick(
          language,
          'В базе есть указание, что эти компоненты усиливают общий эффект при грамотном наслаивании.',
          'The database indicates these components can reinforce the overall effect when layered properly.',
        ),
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
      reason: pick(language, 'Ретиноид + кислоты', 'Retinoid + acids'),
      recommendation: pick(
        language,
        'Одновременное наслаивание ретиноида и кислот повышает риск раздражения. Разнесите по разным дням или рутинам.',
        'Layering a retinoid with acids raises irritation risk. Separate them into different days or routines.',
      ),
    });
  }

  if ((hasVitCA && hasPeptideB) || (hasVitCB && hasPeptideA)) {
    layeringConflicts.push({
      severity: 'info',
      products: [productA.name, productB.name],
      reason: pick(language, 'Кислый витамин C + пептиды', 'Acidic vitamin C + peptides'),
      recommendation: pick(
        language,
        'Кислая форма витамина C может конфликтовать с частью пептидов, особенно медных. Лучше разнести использование.',
        'Acidic vitamin C may conflict with some peptides, especially copper peptides. Separate their use.',
      ),
    });
  }

  if ((hasRetinolA && hasCeramideB) || (hasRetinolB && hasCeramideA)) {
    layeringSynergies.push({
      products: [productA.name, productB.name],
      benefit: pick(language, 'Ретиноид + восстановление барьера', 'Retinoid + barrier support'),
      mechanism: pick(
        language,
        'Церамиды помогают компенсировать нагрузку на барьер, которую может давать ретиноидный уход.',
        'Ceramides help offset the barrier stress that retinoid care can introduce.',
      ),
    });
  }

  return {
    layeringConflicts,
    layeringSynergies,
  };
}

function compareScores(a: number | null, b: number | null): 'A' | 'B' | 'Tie' {
  if (a === null || b === null) return 'Tie';
  return a > b ? 'A' : b > a ? 'B' : 'Tie';
}

function getActiveSupportScore(
  signals: ActiveSignal[],
  language: ComparisonLanguage = 'ru',
): {
  score: number | null;
  label: string;
  topActives: string[];
} {
  const topSignals = signals.slice(0, 4);
  if (topSignals.length === 0)
    return { score: null, label: pick(language, 'Нет данных', 'No data'), topActives: [] };
  const maxPossible = 4 * 32;
  const raw = topSignals.reduce((sum, item) => sum + item.score, 0);
  const score = Math.round((raw / maxPossible) * 100);

  return {
    score,
    label: `${score}/100`,
    topActives: topSignals.map((item) => item.name),
  };
}

function buildGoalWinners(
  analysisA: AnalysisResult,
  analysisB: AnalysisResult,
  language: ComparisonLanguage = 'ru',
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

      const label =
        actionA?.labelRu ||
        actionB?.labelRu ||
        (language === 'en' ? ACTION_LABELS_EN[axis] : ACTION_LABELS[axis]) ||
        axis;
      return {
        axis,
        labelRu: label,
        winner,
        strengthA,
        strengthB,
        reason:
          winner === 'Tie'
            ? pick(
                language,
                'Оба продукта закрывают эту задачу примерно на одном уровне.',
                'Both products address this goal at roughly the same level.',
              )
            : pick(
                language,
                `Побеждает за счет более выраженного профиля по оси "${label}"${leader?.contributors?.[0] ? `: ключевой вклад дает ${leader.contributors[0]}` : '.'}`,
                `Wins with a stronger profile for "${label}"${leader?.contributors?.[0] ? `: key contribution from ${leader.contributors[0]}` : '.'}`,
              ),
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
    return `По доступным данным для задачи «${label}» лучше подходит ${winnerName}${contribText}${loserContribText}.`;
  }

  return `Based on the available data, ${winnerName} is the better fit for ${label.toLowerCase()}${contribText}${loserContribText}.`;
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
  skinType?: SkinType,
  language: ComparisonLanguage = 'ru',
): ComparisonResult {
  const signalsA = buildActiveSignals(analysisA, language);
  const signalsB = buildActiveSignals(analysisB, language);
  const duplicateActives = buildActiveOverlap(productA, productB, signalsA, signalsB, language);
  const { layeringConflicts, layeringSynergies } = buildCrossProductInteractions(
    productA,
    productB,
    signalsA,
    signalsB,
    language,
  );

  // Шкала безопасности приходит из разных веток анализа с разным maxScore
  // (офлайн — 0..100, роутер — 0..10): приводим к 0..100, иначе сравнение
  // показывало «Нет данных» или несопоставимые числа (бета-аудит 11.12.2026).
  const getSafetyScore = (analysis: AnalysisResult) => {
    const scale = analysis.safetyScale ?? analysis.scales?.find((s) => s.id === 'safety');
    if (!scale || scale.score === null || scale.score === undefined) return null;
    const max = scale.maxScore || 100;
    return Math.round((scale.score / max) * 100);
  };

  const getSkinFit = (analysis: AnalysisResult) => {
    if (skinType !== 'oily' && skinType !== 'dry' && skinType !== 'sensitive') return null;
    return analysis.skinTypeFit?.[skinType]?.score ?? null;
  };

  const getComedogenicScore = (analysis: AnalysisResult) => {
    const index = analysis.comedogenicAnalysis?.productIndex ?? analysis.comedogenicIndex;
    return index === undefined || index === null ? null : Math.max(0, 100 - index * 20);
  };

  const aSkinFit = getSkinFit(analysisA);
  const bSkinFit = getSkinFit(analysisB);
  const aComedogenic = getComedogenicScore(analysisA);
  const bComedogenic = getComedogenicScore(analysisB);
  const activeSupportA = getActiveSupportScore(signalsA, language);
  const activeSupportB = getActiveSupportScore(signalsB, language);

  const sideBySide: ComparisonResult['sideBySide'] = {
    comedogenic: {
      a: {
        score: aComedogenic,
        level: analysisA.comedogenicAnalysis?.riskLevel ?? analysisA.comedogenicRisk ?? 'unknown',
        label:
          aComedogenic === null
            ? pick(language, 'Нет данных', 'No data')
            : `${Math.round(aComedogenic)}/100`,
      },
      b: {
        score: bComedogenic,
        level: analysisB.comedogenicAnalysis?.riskLevel ?? analysisB.comedogenicRisk ?? 'unknown',
        label:
          bComedogenic === null
            ? pick(language, 'Нет данных', 'No data')
            : `${Math.round(bComedogenic)}/100`,
      },
      winner: compareScores(aComedogenic, bComedogenic),
    },
    skinTypeFit: {
      a: {
        score: aSkinFit,
        label:
          aSkinFit === null
            ? pick(language, 'Нет данных', 'No data')
            : `${Math.round((aSkinFit + 1) * 50)}/100`,
      },
      b: {
        score: bSkinFit,
        label:
          bSkinFit === null
            ? pick(language, 'Нет данных', 'No data')
            : `${Math.round((bSkinFit + 1) * 50)}/100`,
      },
      winner: compareScores(aSkinFit, bSkinFit),
    },
    safety: {
      a: {
        score: getSafetyScore(analysisA),
        endocrineRisk: analysisA.endocrine?.hasDisruptors ?? null,
        fungalAcneRisk: analysisA.fungalAcne ? !analysisA.fungalAcne.isSafe : null,
      },
      b: {
        score: getSafetyScore(analysisB),
        endocrineRisk: analysisB.endocrine?.hasDisruptors ?? null,
        fungalAcneRisk: analysisB.fungalAcne ? !analysisB.fungalAcne.isSafe : null,
      },
      winner: compareScores(getSafetyScore(analysisA), getSafetyScore(analysisB)),
    },
    overallScore: {
      a: analysisA.scoreWithheld ? null : analysisA.overallScore,
      b: analysisB.scoreWithheld ? null : analysisB.overallScore,
      winner: compareScores(
        analysisA.scoreWithheld ? null : analysisA.overallScore,
        analysisB.scoreWithheld ? null : analysisB.overallScore,
      ),
    },
    activeSupport: {
      a: activeSupportA,
      b: activeSupportB,
      winner: compareScores(activeSupportA.score, activeSupportB.score),
    },
  };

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
      if (c === 'broad_spectrum_mineral')
        return pick(language, 'Широкий спектр (Мин.)', 'Broad spectrum (mineral)');
      if (c === 'broad_spectrum') return pick(language, 'Широкий спектр', 'Broad spectrum');
      if (c === 'uva_only') return pick(language, 'Только UVA', 'UVA only');
      if (c === 'uvb_only') return pick(language, 'Только UVB', 'UVB only');
      return pick(language, 'Слабая', 'Weak');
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
  if (
    sideBySide.overallScore.a !== null &&
    sideBySide.overallScore.b !== null &&
    sideBySide.overallScore.a - sideBySide.overallScore.b >= 2
  ) {
    prosA.push(
      pick(language, 'Заметно более высокий рейтинг состава', 'Noticeably higher formula rating'),
    );
    consB.push(
      pick(
        language,
        'Рейтинг состава ниже, чем у аналога',
        'Lower formula rating than the alternative',
      ),
    );
  } else if (
    sideBySide.overallScore.a !== null &&
    sideBySide.overallScore.b !== null &&
    sideBySide.overallScore.b - sideBySide.overallScore.a >= 2
  ) {
    prosB.push(
      pick(language, 'Заметно более высокий рейтинг состава', 'Noticeably higher formula rating'),
    );
    consA.push(
      pick(
        language,
        'Рейтинг состава ниже, чем у аналога',
        'Lower formula rating than the alternative',
      ),
    );
  } else if (
    sideBySide.overallScore.a !== null &&
    sideBySide.overallScore.b !== null &&
    sideBySide.overallScore.a > sideBySide.overallScore.b
  ) {
    prosA.push(
      pick(language, 'Немного более высокий рейтинг состава', 'Slightly higher formula rating'),
    );
  } else if (
    sideBySide.overallScore.a !== null &&
    sideBySide.overallScore.b !== null &&
    sideBySide.overallScore.b > sideBySide.overallScore.a
  ) {
    prosB.push(
      pick(language, 'Немного более высокий рейтинг состава', 'Slightly higher formula rating'),
    );
  }

  // Skin Fit
  const skinFitA = sideBySide.skinTypeFit.a.score;
  const skinFitB = sideBySide.skinTypeFit.b.score;
  if (sideBySide.skinTypeFit.winner === 'A' && skinFitA !== null && skinFitB !== null) {
    prosA.push(
      pick(language, 'Лучше подходит для вашего типа кожи', 'Better fit for your skin type'),
    );
    if (skinFitA > 0.5 && skinFitB < -0.2)
      consB.push(
        pick(language, 'Может не подойти вашему типу кожи', 'May not suit your skin type'),
      );
  }
  if (sideBySide.skinTypeFit.winner === 'B' && skinFitA !== null && skinFitB !== null) {
    prosB.push(
      pick(language, 'Лучше подходит для вашего типа кожи', 'Better fit for your skin type'),
    );
    if (skinFitB > 0.5 && skinFitA < -0.2)
      consA.push(
        pick(language, 'Может не подойти вашему типу кожи', 'May not suit your skin type'),
      );
  }

  // Comedogenic
  const comedogenicA = sideBySide.comedogenic.a.score;
  const comedogenicB = sideBySide.comedogenic.b.score;
  if (sideBySide.comedogenic.winner === 'A' && comedogenicB !== null && comedogenicB < 80) {
    prosA.push(pick(language, 'Меньше риск забивания пор', 'Lower pore-clogging risk'));
    if (comedogenicB <= 40)
      consB.push(
        pick(
          language,
          'Высокий риск забивания пор (комедогенно)',
          'High pore-clogging risk (comedogenic)',
        ),
      );
  }
  if (sideBySide.comedogenic.winner === 'B' && comedogenicA !== null && comedogenicA < 80) {
    prosB.push(pick(language, 'Меньше риск забивания пор', 'Lower pore-clogging risk'));
    if (comedogenicA <= 40)
      consA.push(
        pick(
          language,
          'Высокий риск забивания пор (комедогенно)',
          'High pore-clogging risk (comedogenic)',
        ),
      );
  }

  // Endocrine & Fungal
  if (sideBySide.safety.a.endocrineRisk === false && sideBySide.safety.b.endocrineRisk === true) {
    prosA.push(
      pick(language, 'Эндокринные разрушители не обнаружены', 'No endocrine disruptors detected'),
    );
    consB.push(
      pick(
        language,
        'Содержит потенциальные эндокринные разрушители',
        'Contains potential endocrine disruptors',
      ),
    );
  }
  if (sideBySide.safety.b.endocrineRisk === false && sideBySide.safety.a.endocrineRisk === true) {
    prosB.push(
      pick(language, 'Эндокринные разрушители не обнаружены', 'No endocrine disruptors detected'),
    );
    consA.push(
      pick(
        language,
        'Содержит потенциальные эндокринные разрушители',
        'Contains potential endocrine disruptors',
      ),
    );
  }

  if (sideBySide.safety.a.fungalAcneRisk === false && sideBySide.safety.b.fungalAcneRisk === true) {
    prosA.push(
      pick(language, 'Триггеров грибкового акне не обнаружено', 'No fungal-acne triggers detected'),
    );
    consB.push(
      pick(language, 'Не рекомендуется при грибковом акне', 'Not recommended for fungal acne'),
    );
  }
  if (sideBySide.safety.b.fungalAcneRisk === false && sideBySide.safety.a.fungalAcneRisk === true) {
    prosB.push(
      pick(language, 'Триггеров грибкового акне не обнаружено', 'No fungal-acne triggers detected'),
    );
    consA.push(
      pick(language, 'Не рекомендуется при грибковом акне', 'Not recommended for fungal acne'),
    );
  }

  // UV Protection
  if (sideBySide.uvProtection) {
    if (sideBySide.uvProtection.winner === 'A') {
      prosA.push(
        pick(
          language,
          'Выше оценка UV-фильтров по составу',
          'Higher INCI-based UV filter estimate',
        ),
      );
      if (
        sideBySide.uvProtection.b.coverage !== 'broad_spectrum' &&
        sideBySide.uvProtection.b.coverage !== 'broad_spectrum_mineral'
      ) {
        consB.push(
          pick(language, 'Слабая защита от всех типов лучей', 'Weak protection across ray types'),
        );
      }
    }
    if (sideBySide.uvProtection.winner === 'B') {
      prosB.push(
        pick(
          language,
          'Выше оценка UV-фильтров по составу',
          'Higher INCI-based UV filter estimate',
        ),
      );
      if (
        sideBySide.uvProtection.a.coverage !== 'broad_spectrum' &&
        sideBySide.uvProtection.a.coverage !== 'broad_spectrum_mineral'
      ) {
        consA.push(
          pick(language, 'Слабая защита от всех типов лучей', 'Weak protection across ray types'),
        );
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
      prosA.push(
        pick(
          language,
          `Мощнее действие: ${func.labelRu.toLowerCase()}`,
          `Stronger action: ${func.labelRu.toLowerCase()}`,
        ),
      );
    } else if (func.winner === 'B' && func.strengthB >= 2) {
      prosB.push(
        pick(
          language,
          `Мощнее действие: ${func.labelRu.toLowerCase()}`,
          `Stronger action: ${func.labelRu.toLowerCase()}`,
        ),
      );
    }
  });

  const goalWinners = buildGoalWinners(analysisA, analysisB, language);
  const activeEffectiveness: ComparisonResult['activeEffectiveness'] = {
    winner: sideBySide.activeSupport.winner,
    reason:
      activeSupportA.score === null || activeSupportB.score === null
        ? pick(
            language,
            'Недостаточно данных о рабочих концентрациях активов для сравнения.',
            'Not enough working-concentration data to compare actives.',
          )
        : activeSupportA.score === activeSupportB.score
          ? pick(
              language,
              'Оба продукта показывают сопоставимую поддержку активов по текущим данным о концентрациях.',
              'Both products show comparable active support based on current concentration data.',
            )
          : activeSupportA.score > activeSupportB.score
            ? pick(
                language,
                `${productA.name} показывает более сильную поддержку рабочих концентраций активов.`,
                `${productA.name} shows stronger support for working active concentrations.`,
              )
            : pick(
                language,
                `${productB.name} показывает более сильную поддержку рабочих концентраций активов.`,
                `${productB.name} shows stronger support for working active concentrations.`,
              ),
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
      labelRu: language === 'en' ? v.labelEn : v.labelRu,
      winner: v.winner,
      reason: language === 'en' ? v.verdictEn : v.verdictRu,
    }));

  const tieCount = goalVerdicts.filter((v) => v.winner === 'Tie').length;
  const totalGoals = goalVerdicts.length;
  const similarityRatio = totalGoals > 0 ? tieCount / totalGoals : 0;

  // Совпадение составов по списку INCI (Jaccard) — честно: не идентичность формулы.
  const formulaMatch = computeFormulaMatch(productA, productB);

  // 8. Честный исход: почти равные / разные цели / мало данных / есть различия.
  const scoreDiff =
    sideBySide.overallScore.a === null || sideBySide.overallScore.b === null
      ? null
      : Math.abs(sideBySide.overallScore.a - sideBySide.overallScore.b);
  const activeSupportClose =
    activeSupportA.score === activeSupportB.score ||
    (activeSupportA.score !== null &&
      activeSupportB.score !== null &&
      Math.abs(activeSupportA.score - activeSupportB.score) <= 5);
  const aGoalWins = bestFor.filter((b) => b.winner === 'A').length;
  const bGoalWins = bestFor.filter((b) => b.winner === 'B').length;
  // Каждое средство сильнее под разные задачи → взаимодополняющие, не эквивалент.
  const complementary = aGoalWins > 0 && bGoalWins > 0;
  const insufficientEvidence =
    analysisA.scoreWithheld === true ||
    analysisB.scoreWithheld === true ||
    (totalGoals === 0 &&
      functionalComparison.length === 0 &&
      signalsA.length === 0 &&
      signalsB.length === 0);

  let outcome: ComparisonOutcome;
  if (isDifferentPurposes(analysisA.productType, analysisB.productType)) {
    outcome = 'different_purposes';
  } else if (insufficientEvidence) {
    outcome = 'insufficient_evidence';
  } else if (
    !complementary &&
    similarityRatio >= 0.6 &&
    scoreDiff !== null &&
    scoreDiff <= 1 &&
    activeSupportClose
  ) {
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
    activeSupportA.score !== null &&
    activeSupportB.score !== null &&
    activeSupportA.score >= activeSupportB.score + 10
  ) {
    prosA.push(
      pick(
        language,
        'Лучше подтверждены рабочие концентрации активов',
        'Better-supported working active concentrations',
      ),
    );
    consB.push(
      pick(
        language,
        'Активы выглядят менее убедительно по концентрационному слою',
        'Actives look less convincing on the concentration layer',
      ),
    );
  }
  if (
    sideBySide.activeSupport.winner === 'B' &&
    activeSupportA.score !== null &&
    activeSupportB.score !== null &&
    activeSupportB.score >= activeSupportA.score + 10
  ) {
    prosB.push(
      pick(
        language,
        'Лучше подтверждены рабочие концентрации активов',
        'Better-supported working active concentrations',
      ),
    );
    consA.push(
      pick(
        language,
        'Активы выглядят менее убедительно по концентрационному слою',
        'Actives look less convincing on the concentration layer',
      ),
    );
  }

  const primaryGoalWinner = goalWinners.find((item) => item.winner !== 'Tie');
  if (primaryGoalWinner?.winner === 'A') {
    prosA.push(
      pick(
        language,
        `Сильнее под задачу: ${primaryGoalWinner.labelRu.toLowerCase()}`,
        `Stronger for: ${primaryGoalWinner.labelRu.toLowerCase()}`,
      ),
    );
  }
  if (primaryGoalWinner?.winner === 'B') {
    prosB.push(
      pick(
        language,
        `Сильнее под задачу: ${primaryGoalWinner.labelRu.toLowerCase()}`,
        `Stronger for: ${primaryGoalWinner.labelRu.toLowerCase()}`,
      ),
    );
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
    reason = pick(
      language,
      `Это средства разного назначения (${productA.name} и ${productB.name}). Прямое сравнение «что лучше» некорректно: они решают разные задачи и обычно дополняют друг друга, а не заменяют.`,
      `These products serve different purposes (${productA.name} and ${productB.name}). A direct "which is better" comparison is invalid: they solve different tasks and usually complement rather than replace each other.`,
    );
  } else if (outcome === 'insufficient_evidence') {
    overallWinner = 'Tie';
    reason = pick(
      language,
      'Данных слишком мало, чтобы уверенно сравнить эти средства: нет ни сопоставимых задач, ни рабочих активов. Любой вывод был бы догадкой.',
      'There is too little data to compare these products confidently: no comparable goals or working actives. Any verdict would be a guess.',
    );
  } else if (outcome === 'practically_equivalent') {
    overallWinner = 'Tie';
    reason = pick(
      language,
      `Различия между ${productA.name} и ${productB.name} — в пределах погрешности оценки: сопоставимый профиль качества и одни и те же задачи. Существенного преимущества ни у одного нет.`,
      `Differences between ${productA.name} and ${productB.name} are within scoring tolerance: comparable quality profile and the same goals. Neither has a meaningful advantage.`,
    );
  } else if (scoreA > scoreB + 1) {
    overallWinner = 'A';
    reason = pick(
      language,
      `Средство ${productA.name} выигрывает по сумме доступных сигналов сравнения. Основания преимущества перечислены в критериях ниже.`,
      `${productA.name} wins on the available comparison signals. The grounds are listed in the criteria below.`,
    );
  } else if (scoreB > scoreA + 1) {
    overallWinner = 'B';
    reason = pick(
      language,
      `Средство ${productB.name} выигрывает по сумме доступных сигналов сравнения. Основания преимущества перечислены в критериях ниже.`,
      `${productB.name} wins on the available comparison signals. The grounds are listed in the criteria below.`,
    );
  } else if (
    sideBySide.overallScore.a !== null &&
    sideBySide.overallScore.b !== null &&
    sideBySide.overallScore.a > sideBySide.overallScore.b
  ) {
    overallWinner = 'A';
    reason = pick(
      language,
      `${productA.name} имеет небольшое преимущество по общей оценке формулы.`,
      `${productA.name} has a small advantage in overall formula rating.`,
    );
  } else if (
    sideBySide.overallScore.a !== null &&
    sideBySide.overallScore.b !== null &&
    sideBySide.overallScore.b > sideBySide.overallScore.a
  ) {
    overallWinner = 'B';
    reason = pick(
      language,
      `${productB.name} имеет небольшое преимущество по общей оценке формулы.`,
      `${productB.name} has a small advantage in overall formula rating.`,
    );
  } else {
    reason = pick(
      language,
      'По доступным метрикам существенного преимущества ни у одного средства нет. Выбирайте, исходя из предпочтительной текстуры или цены.',
      'Available metrics show no meaningful advantage for either product. Choose by preferred texture or price.',
    );
  }

  // 10. Generate summary (outcome-aware; честная семантика «совпадения»)
  let summary = '';
  if (outcome === 'different_purposes') {
    summary = pick(
      language,
      `Средства разного назначения — прямое сравнение «что лучше» здесь некорректно. ${productA.name} и ${productB.name} решают разные задачи; оценивайте их по своей роли в уходе, а не друг против друга. `,
      `Different-purpose products — a direct "which is better" comparison is invalid here. ${productA.name} and ${productB.name} solve different tasks; judge them by their role in care, not against each other. `,
    );
  } else if (outcome === 'insufficient_evidence') {
    summary = pick(
      language,
      'Недостаточно данных для уверенного сравнения: слишком мало сопоставимых сигналов. Сверите составы вручную или добавьте больше сведений о средствах. ',
      'Not enough data for a confident comparison: too few comparable signals. Check the formulas manually or add more product details. ',
    );
  } else if (outcome === 'practically_equivalent') {
    const overlapPct = Math.round(formulaMatch.overlapRatio * 100);
    summary = pick(
      language,
      `Средства практически эквивалентны по эффекту: различия оценок в пределах погрешности, задачи совпадают. Совпадение составов по списку ингредиентов — ${overlapPct}% (это не гарантия идентичной формулы: концентрации и версия по INCI не определяются). Выбирайте по текстуре, цене или переносимости. `,
      `The products are practically equivalent in effect: score differences are within tolerance and goals match. INCI-list overlap is ${overlapPct}% (not a guarantee of identical formula: concentrations and INCI version are unknown). Choose by texture, price, or tolerance. `,
    );
  } else if (duplicateActives.length > 0) {
    summary = pick(
      language,
      `Внимание: Оба средства содержат схожие активы (${duplicateActives.map((d) => d.labelRu).join(', ')}). Их совместное использование может перегрузить кожу. `,
      `Caution: both products contain similar actives (${duplicateActives.map((d) => d.labelRu).join(', ')}). Using them together may overload the skin. `,
    );
  } else if (layeringConflicts.length > 0) {
    summary = pick(
      language,
      'Средства имеют конфликтующие компоненты и не рекомендуются к наслаиванию в одной рутине. ',
      'The products have conflicting components and are not recommended for layering in one routine. ',
    );
  } else if (bestFor.length >= 2) {
    const topA = bestFor.find((b) => b.winner === 'A');
    const topB = bestFor.find((b) => b.winner === 'B');
    if (topA && topB) {
      summary = pick(
        language,
        `Зависит от ваших целей: для ${topA.labelRu.toLowerCase()} лучше ${productA.name}, а для ${topB.labelRu.toLowerCase()} — ${productB.name}. `,
        `It depends on your goals: for ${topA.labelRu.toLowerCase()}, ${productA.name} is better; for ${topB.labelRu.toLowerCase()}, ${productB.name}. `,
      );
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
