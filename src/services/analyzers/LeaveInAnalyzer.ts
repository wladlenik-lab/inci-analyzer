/**
 * Leave-in Analyzer — полная реализация.
 *
 * Leave-in кондиционеры — это лёгкие несмываемые средства:
 * 1. Более лёгкая текстура чем обычный кондиционер
 * 2. Не требуют смывания — остаются на волосах
 * 3. Для ежедневного использования между мытьями
 * 4. Могут быть в спрее, креме или муссе
 * 5. Основная задача — увлажнение, распутывание, термозащита
 */

import { Ingredient, UserProfile } from "../../types";
import { IngredientDBEntry } from "../../data/ingredientsDatabase";
import { DetailedProductAnalysis, RedFlag } from "../../types/productAnalysis";
import { WeatherData } from "../../services/hair/weatherService";
import { checkProductWeatherCompatibility } from "../../services/hair/dewPointService";

const genId = () => Math.random().toString(36).substring(2, 15);

export interface LeaveInAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
  weatherData?: WeatherData;
}

// ===== КАТЕГОРИИ ИНГРЕДИЕНТОВ =====

const LEAVE_IN_CATIONICS = [
  "behentrimonium methosulfate", "cetrimonium chloride",
  "polyquaternium-7", "polyquaternium-10", "guar hydroxypropyltrimonium chloride"
];

const LIGHT_SILICONES = [
  "dimethicone", "amodimethicone", "dimethiconol",
  "cyclopentasiloxane", "cyclomethicone"
];

const HUMECTANTS = [
  "glycerin", "panthenol", "sodium hyaluronate", "aloe",
  "betaine", "honey", "sorbitol", "propylene glycol"
];

const HEAT_PROTECTANTS = [
  "dimethicone", "trimethylsiloxysilicate", "vp/va copolymer",
  "quaternium-70", "hydrolyzed wheat protein", "hydrolyzed silk"
];

const PROTEINS = [
  "hydrolyzed keratin", "hydrolyzed wheat protein", "hydrolyzed silk",
  "silk protein", "amino acids"
];

const ANTISTATIC = [
  "polyquaternium", "guar hydroxypropyltrimonium", "cetrimonium"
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

function _analyzeLeaveInIngredients(ingredients: Ingredient[]) {
  const cationics = find(ingredients, LEAVE_IN_CATIONICS);
  const silicones = find(ingredients, LIGHT_SILICONES);
  const humectants = find(ingredients, HUMECTANTS);
  const heatProtectants = find(ingredients, HEAT_PROTECTANTS);
  const proteins = find(ingredients, PROTEINS);
  const antistatic = find(ingredients, ANTISTATIC);

  const detanglingScore = Math.min(100, 40 + (cationics.length + silicones.length) * 12);
  const moistureScore = Math.min(100, 35 + humectants.length * 10 + proteins.length * 5);
  const heatProtectionScore = Math.min(100, 30 + heatProtectants.length * 12);
  const antiFrizzScore = Math.min(100, 40 + silicones.length * 10 + antistatic.length * 8);
  const lightweightScore = Math.min(100, 70 - (silicones.length > 2 ? 15 : 0) - (proteins.length > 2 ? 10 : 0));

  return {
    cationics, silicones, humectants, heatProtectants, proteins, antistatic,
    detanglingScore, moistureScore, heatProtectionScore, antiFrizzScore, lightweightScore
  };
}

function detectRedFlags(
  analysis: ReturnType<typeof _analyzeLeaveInIngredients>,
  profile: UserProfile,
  weatherData?: WeatherData
): RedFlag[] {
  const flags: RedFlag[] = [];
  if (profile.hairThickness === "fine" && analysis.silicones.length > 2) {
    flags.push({
      id: genId(),
      type: "warning",
      severity: "low",
      message: "Много силиконов для тонких волос — может утяжелять.",
      ingredient: analysis.silicones[0],
      recommendation: "Используйте минимальное количество или выбирайте более лёгкую формулу."
    });
  }
  if (profile.hairPorosity === "low" && analysis.humectants.length > 3) {
    flags.push({
      id: genId(),
      type: "info",
      severity: "low",
      message: "Много увлажнителей для низкой пористости — может вызывать пушистость в высокой влажности.",
      recommendation: "В damp weather используйте меньшее количество."
    });
  }
  // Weather-based dew point warnings
  if (weatherData && analysis.humectants.length > 0) {
    const weatherCompat = checkProductWeatherCompatibility(
      analysis.humectants,
      weatherData.tempF,
      weatherData.humidity
    );
    if (weatherCompat.warnings.length > 0) {
      flags.push({
        id: genId(),
        type: "warning",
        severity: "medium",
        message: weatherCompat.warnings[0],
        recommendation: weatherCompat.recommendations[0] || "Проверьте погоду перед применением.",
      });
    }
  }

  return flags;
}

function generateVerdict(
  analysis: ReturnType<typeof _analyzeLeaveInIngredients>,
  weatherData?: WeatherData
) {
  const parts: string[] = [];
  if (analysis.cationics.length > 0) parts.push(`${analysis.cationics.length} катионных ПАВ для распутывания.`);
  if (analysis.heatProtectants.length > 0) parts.push(`${analysis.heatProtectants.length} термозащитных агентов.`);
  if (analysis.humectants.length > 0) parts.push(`${analysis.humectants.length} увлажняющих компонентов.`);

  return {
    category: "Leave-in кондиционер",
    oneLiner: analysis.heatProtectants.length > 0 ? "Увлажняющий leave-in с термозащитой" : "Лёгкий увлажняющий leave-in",
    detailedExplanation: parts.join(" ") || "Базовый leave-in для ежедневного ухода.",
    bestFor: ["Ежедневное увлажнение", "Распутывание"],
    avoidIf: [] as string[]
  };
}

// ===== ОСНОВНАЯ ФУНКЦИЯ =====

export function analyzeLeaveIn(input: LeaveInAnalysisInput): DetailedProductAnalysis {
  const { ingredients, profile, weatherData } = input;
  const analysis = _analyzeLeaveInIngredients(ingredients);

  const overallScore = Math.round(
    analysis.detanglingScore * 0.25 +
    analysis.moistureScore * 0.30 +
    analysis.heatProtectionScore * 0.20 +
    analysis.antiFrizzScore * 0.15 +
    analysis.lightweightScore * 0.10
  );

  const redFlags = detectRedFlags(analysis, profile, weatherData);
  const verdict = generateVerdict(analysis, weatherData);

  return {
    productType: "leave_in",
    overallScore,
    dimensions: [
      {
        id: "detangling",
        name: "Распутывание",
        score: analysis.detanglingScore,
        maxScore: 100,
        description: analysis.cationics.length > 0 ? `Катионные ПАВ: ${analysis.cationics.join(", ")}` : "Без катионных ПАВ",
        impact: analysis.detanglingScore > 60 ? "positive" : "neutral"
      },
      {
        id: "moisture",
        name: "Увлажнение",
        score: analysis.moistureScore,
        maxScore: 100,
        description: analysis.humectants.length > 0 ? `Увлажнители: ${analysis.humectants.join(", ")}` : "Без увлажнителей",
        impact: analysis.moistureScore > 60 ? "positive" : "neutral"
      },
      {
        id: "heat_protection",
        name: "Термозащита",
        score: analysis.heatProtectionScore,
        maxScore: 100,
        description: analysis.heatProtectants.length > 0 ? `Защита: ${analysis.heatProtectants.join(", ")}` : "Без термозащиты",
        impact: analysis.heatProtectants.length > 0 ? "positive" : "neutral"
      },
      {
        id: "anti_frizz",
        name: "Анти-пушистость",
        score: analysis.antiFrizzScore,
        maxScore: 100,
        description: analysis.silicones.length > 0 ? `${analysis.silicones.length} силиконов для гладкости` : "Без силиконов",
        impact: analysis.antiFrizzScore > 60 ? "positive" : "neutral"
      },
      {
        id: "lightweight",
        name: "Лёгкость",
        score: analysis.lightweightScore,
        maxScore: 100,
        description: "Насколько продукт лёгкий и не утяжеляет",
        impact: analysis.lightweightScore > 60 ? "positive" : "neutral"
      }
    ],
    redFlags,
    typeSpecificProfile: {
      detanglingPower: { cationicSurfactants: analysis.cationics, silicones: analysis.silicones, score: analysis.detanglingScore },
      porosityFit: { low: 0, medium: 1, high: 1 },
      hairTypeFit: { straight: 1, wavy: 1, curly: 0.5, coily: 0 },
      proteinMoisture: { ratio: analysis.proteins.length / Math.max(1, analysis.proteins.length + analysis.humectants.length), category: "balanced", risk: "low", proteinIngredients: analysis.proteins, moistureIngredients: analysis.humectants },
      humectantAnalysis: (() => {
        if (weatherData) {
          const compat = checkProductWeatherCompatibility(
            analysis.humectants,
            weatherData.tempF,
            weatherData.humidity
          );
          return {
            totalHumectantPct: Math.min(15, analysis.humectants.length * 2),
            dewPointFit: compat.warnings.length === 0,
            riskOfFrizz: weatherData.dewPointAnalysis.frizzRisk,
            humectantsFound: analysis.humectants,
            weatherContext: {
              tempF: weatherData.tempF,
              humidity: weatherData.humidity,
              dewPoint: weatherData.dewPoint,
              category: weatherData.dewPointAnalysis.category,
              warnings: compat.warnings,
              recommendations: compat.recommendations,
            }
          };
        }
        return {
          totalHumectantPct: Math.min(15, analysis.humectants.length * 2),
          dewPointFit: true,
          riskOfFrizz: analysis.humectants.length > 4 ? "medium" : "low",
          humectantsFound: analysis.humectants,
        };
      })(),
      buildup: { filmFormers: analysis.silicones, waterSoluble: analysis.silicones.length === 0, needClarifying: analysis.silicones.length > 2, buildupRisk: analysis.silicones.length > 2 ? "moderate" : "light" },
      heatProtection: { hasHeatProtection: analysis.heatProtectants.length > 0, protectorsFound: analysis.heatProtectants, score: analysis.heatProtectionScore }
    },
    verdict,
    nextSteps: [
      "Наносите на влажные или сухие волосы",
      "Распределяйте от середины длины к кончикам",
      "Не смывайте — продукт остаётся на волосах",
      "Можно использовать ежедневно между мытьями",
      "Перед термоукладкой дайте впитаться 5 минут"
    ]
  };
}

