/**
 * Scalp Care Analyzer — полная реализация.
 *
 * Средства для ухода за кожей головы:
 * 1. Успокаивающие — для чувствительной кожи, раздражения
 * 2. Антимикробные — против перхоти, грибка, бактерий
 * 3. Отшелушивающие — для очищения от отмерших клеток
 * 4. Стимулирующие рост — улучшение микроциркуляции
 * 5. pH-баланс — для здоровой микрофлоры
 */

import { Ingredient, UserProfile } from "../../types";
import { IngredientDBEntry } from "../../data/ingredientsDatabase";
import { DetailedProductAnalysis, RedFlag } from "../../types/productAnalysis";

const genId = () => Math.random().toString(36).substring(2, 15);

export interface ScalpCareAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

// ===== КАТЕГОРИИ ИНГРЕДИЕНТОВ =====

const SOOTHING_AGENTS = [
  "aloe vera", "aloe barbadensis", "bisabolol", "allantoin",
  "panthenol", "vitamin b5", "chamomile", "matricaria",
  "oat extract", "avena sativa", "centella asiatica",
  "gotu kola", "green tea", "camellia sinensis"
];

const ANTIMICROBIAL_AGENTS = [
  "tea tree oil", "melaleuca alternifolia leaf oil",
  "rosemary oil", "rosmarinus officinalis",
  "peppermint oil", "mentha piperita",
  "eucalyptus oil", "eucalyptus globulus",
  "zinc pyrithione", "pyrithione zinc",
  "ketoconazole", "climbazole", "selenium sulfide",
  "salicylic acid", "benzoyl peroxide"
];

const EXFOLIATING_AGENTS = [
  "salicylic acid", "beta hydroxy acid", "bha",
  "glycolic acid", "alpha hydroxy acid", "aha",
  "lactic acid", "citric acid", "enzyme", "papaya extract",
  "pineapple extract", "bromelain"
];

const GROWTH_STIMULANTS = [
  "caffeine", "coffee extract", "peptide",
  "biotin", "vitamin h", "rosemary oil",
  "ginger extract", "zanthoxylum"
];

const MOISTURIZING_AGENTS = [
  "glycerin", "hyaluronic acid", "sodium hyaluronate",
  "urea", "panthenol", "aloe vera", "betaine"
];

const IRRITANTS = [
  "sulfate", "sodium lauryl sulfate", "sls",
  "fragrance", "parfum", "essential oil",
  "menthol", "camphor", "eucalyptus",
  "limonene", "linalool", "cinnamon"
];

const PH_ADJUSTERS = [
  "citric acid", "sodium citrate", "lactic acid",
  "malic acid", "triethanolamine"
];

// ===== ХЕЛПЕРЫ =====

function n(name: string): string { return name.toLowerCase().trim(); }

function find(ingredients: Ingredient[], catalog: string[]): string[] {
  const found: string[] = [];
  for (const ing of ingredients) {
    const name = n(ing.name);
    if (catalog.some(cat => name.includes(cat))) found.push(ing.name);
  }
  return Array.from(new Set(found));
}

function _analyzeScalpCareIngredients(ingredients: Ingredient[]) {
  const soothing = find(ingredients, SOOTHING_AGENTS);
  const antimicrobial = find(ingredients, ANTIMICROBIAL_AGENTS);
  const exfoliating = find(ingredients, EXFOLIATING_AGENTS);
  const growthStimulants = find(ingredients, GROWTH_STIMULANTS);
  const moisturizing = find(ingredients, MOISTURIZING_AGENTS);
  const irritants = find(ingredients, IRRITANTS);
  const phAdjusters = find(ingredients, PH_ADJUSTERS);

  const soothingScore = Math.min(100, 30 + soothing.length * 12);
  const antimicrobialScore = Math.min(100, 25 + antimicrobial.length * 15);
  const exfoliatingScore = Math.min(100, 20 + exfoliating.length * 15);
  const growthScore = Math.min(100, 20 + growthStimulants.length * 12);
  const moisturizingScore = Math.min(100, 25 + moisturizing.length * 10);

  return {
    soothing, antimicrobial, exfoliating, growthStimulants, moisturizing, irritants, phAdjusters,
    soothingScore, antimicrobialScore, exfoliatingScore, growthScore, moisturizingScore
  };
}

function detectRedFlags(analysis: ReturnType<typeof _analyzeScalpCareIngredients>, profile: UserProfile): RedFlag[] {
  const flags: RedFlag[] = [];

  if (profile.scalpType === "sensitive" && analysis.irritants.length > 0) {
    flags.push({
      id: genId(),
      type: "warning",
      severity: "medium",
      message: `Потенциальные раздражители для чувствительной кожи: ${analysis.irritants.slice(0, 3).join(", ")}.`,
      ingredient: analysis.irritants[0],
      recommendation: "Если кожа чувствительная, выбирайте формулы без парфюма, ментола и сульфатов."
    });
  }

  if (profile.scalpType === "dry" && analysis.exfoliating.length > 2) {
    flags.push({
      id: genId(),
      type: "warning",
      severity: "low",
      message: "Много отшелушивающих кислот — может усилить сухость кожи головы.",
      ingredient: analysis.exfoliating[0],
      recommendation: "Используйте не чаще 1 раза в неделю и сочетайте с увлажняющими средствами."
    });
  }

  if (profile.scalpType === "oily" && analysis.moisturizing.length > 3) {
    flags.push({
      id: genId(),
      type: "info",
      severity: "low",
      message: "Много увлажняющих компонентов для жирной кожи — может утяжелять.",
      recommendation: "Для жирной кожи головы выбирайте более лёгкие, не комедогенные формулы."
    });
  }

  if (analysis.antimicrobial.length === 0 && profile.scalpType === "dandruff") {
    flags.push({
      id: genId(),
      type: "warning",
      severity: "high",
      message: "Для перхоти рекомендуются антимикробные/противогрибковые компоненты (цинк, кетоконазол, салициловая кислота).",
      recommendation: "Выбирайте средства с pyrithione zinc, ketoconazole или tea tree oil."
    });
  }

  return flags;
}

function generateVerdict(analysis: ReturnType<typeof _analyzeScalpCareIngredients>, _profile: UserProfile) {
  const parts: string[] = [];
  if (analysis.soothing.length > 0) parts.push(`${analysis.soothing.length} успокаивающих ингредиентов.`);
  if (analysis.antimicrobial.length > 0) parts.push(`${analysis.antimicrobial.length} антимикробных агентов.`);
  if (analysis.exfoliating.length > 0) parts.push(`${analysis.exfoliating.length} отшелушивающих компонентов.`);
  if (analysis.growthStimulants.length > 0) parts.push(`${analysis.growthStimulants.length} стимуляторов роста.`);

  const category = analysis.antimicrobial.length > 0 ? "Терапевтический уход за кожей головы" : "Базовый уход за кожей головы";
  const oneLiner = analysis.exfoliating.length > 0
    ? "Отшелушивающий уход для обновления кожи головы"
    : analysis.antimicrobial.length > 0
      ? "Антимикробный уход для проблемной кожи головы"
      : "Успокаивающий уход для кожи головы";

  const bestFor = ["Здоровье кожи головы"];
  if (analysis.soothing.length > 0) bestFor.push("Чувствительная кожа");
  if (analysis.antimicrobial.length > 0) bestFor.push("Перхоть");
  if (analysis.exfoliating.length > 0) bestFor.push("Очищение");
  if (analysis.growthStimulants.length > 0) bestFor.push("Стимуляция роста");

  const avoidIf: string[] = [];
  if (analysis.irritants.length > 2) avoidIf.push("Чувствительная кожа (много раздражителей)");

  return {
    category,
    oneLiner,
    detailedExplanation: parts.join(" ") || "Базовый уход для поддержания здоровья кожи головы.",
    bestFor,
    avoidIf
  };
}

// ===== ОСНОВНАЯ ФУНКЦИЯ =====

export function analyzeScalpCare(input: ScalpCareAnalysisInput): DetailedProductAnalysis {
  const { ingredients, profile } = input;
  const analysis = _analyzeScalpCareIngredients(ingredients);

  const overallScore = Math.round(
    analysis.soothingScore * 0.25 +
    analysis.antimicrobialScore * 0.25 +
    analysis.exfoliatingScore * 0.15 +
    analysis.growthScore * 0.15 +
    analysis.moisturizingScore * 0.20
  );

  const redFlags = detectRedFlags(analysis, profile);
  const verdict = generateVerdict(analysis, profile);

  return {
    productType: "scalp_care",
    overallScore,
    dimensions: [
      {
        id: "scalp_soothing",
        name: "Успокоение кожи",
        score: analysis.soothingScore,
        maxScore: 100,
        description: analysis.soothing.length > 0 ? `Успокаивающие: ${analysis.soothing.join(", ")}` : "Без успокаивающих компонентов",
        impact: analysis.soothingScore > 60 ? "positive" : "neutral"
      },
      {
        id: "antimicrobial",
        name: "Антимикробный эффект",
        score: analysis.antimicrobialScore,
        maxScore: 100,
        description: analysis.antimicrobial.length > 0 ? `Антимикробные: ${analysis.antimicrobial.join(", ")}` : "Без антимикробных агентов",
        impact: analysis.antimicrobialScore > 60 ? "positive" : "neutral"
      },
      {
        id: "exfoliation",
        name: "Отшелушивание",
        score: analysis.exfoliatingScore,
        maxScore: 100,
        description: analysis.exfoliating.length > 0 ? `Отшелушивающие: ${analysis.exfoliating.join(", ")}` : "Без отшелушивания",
        impact: analysis.exfoliatingScore > 60 ? "positive" : "neutral"
      },
      {
        id: "growth_stimulation",
        name: "Стимуляция роста",
        score: analysis.growthScore,
        maxScore: 100,
        description: analysis.growthStimulants.length > 0 ? `Стимуляторы: ${analysis.growthStimulants.join(", ")}` : "Без стимуляторов роста",
        impact: analysis.growthScore > 60 ? "positive" : "neutral"
      },
      {
        id: "moisturizing",
        name: "Увлажнение",
        score: analysis.moisturizingScore,
        maxScore: 100,
        description: analysis.moisturizing.length > 0 ? `Увлажнители: ${analysis.moisturizing.join(", ")}` : "Без увлажнителей",
        impact: analysis.moisturizingScore > 50 ? "positive" : "neutral"
      }
    ],
    redFlags,
    typeSpecificProfile: {
      scalpCompatibility: {
        type: profile.scalpType || 'normal',
        phBalance: analysis.phAdjusters.length > 0,
        fungalSafe: analysis.antimicrobial.some(a =>
          a.includes("zinc") || a.includes("ketoconazole") || a.includes("tea tree")
        ),
        irritantsFound: analysis.irritants,
        soothingIngredients: analysis.soothing,
        score: analysis.soothingScore
      },
      porosityFit: { low: 0, medium: 0, high: 0 },
      curlCompatibility: { compatibleTypes: ['2a', '2b', '2c', '3a', '3b', '3c', '4a', '4b', '4c'], score: 90 },
      proteinMoisture: { ratio: 0.3, category: 'balanced', risk: 'low', proteinIngredients: [], moistureIngredients: analysis.moisturizing },
      humectantAnalysis: { totalHumectantPct: Math.min(10, analysis.moisturizing.length * 2), dewPointFit: true, riskOfFrizz: 'low', humectantsFound: analysis.moisturizing },
      buildup: { filmFormers: [], waterSoluble: true, needClarifying: false, buildupRisk: 'none' },
      deepConditioningScore: 60
    },
    verdict,
    nextSteps: [
      "Наносите непосредственно на кожу головы, а не на волосы",
      "Массируйте круговыми движениями 2-3 минуты",
      "Оставьте на 5-10 минут перед смыванием (если требуется)",
      "Используйте 1-3 раза в неделю в зависимости от состояния",
      "Для максимального эффекта используйте регулярно 4-6 недель"
    ]
  };
}
