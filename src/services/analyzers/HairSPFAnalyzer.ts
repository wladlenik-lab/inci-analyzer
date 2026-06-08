/**
 * Hair SPF Analyzer — полная реализация.
 *
 * Солнцезащита для волос:
 * 1. Защищает от UV-A (старые волосы, выцветание) и UV-B (повреждение кутикулы)
 * 2. Предотвращает выцветание окрашенных волос
 * 3. Сохраняет влагу (солнце сушит)
 * 4. Часто содержит антиоксиданты и термозащиту
 * 5. Может быть в форме спрея, масла, крема или мусса
 */

import { Ingredient, UserProfile } from "../../types";
import { IngredientDBEntry } from "../../data/ingredientsDatabase";
import { DetailedProductAnalysis, RedFlag } from "../../types/productAnalysis";

const genId = () => Math.random().toString(36).substring(2, 15);

export interface HairSPFAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

// ===== UV-ФИЛЬТРЫ И ЗАЩИТНЫЕ ИНГРЕДИЕНТЫ =====

/** Химические UV-фильтры для волос */
const UV_FILTERS = [
  "ethylhexyl methoxycinnamate", "octinoxate", "octyl methoxycinnamate",
  "butyl methoxydibenzoylmethane", "avobenzone",
  "octocrylene", "ethylhexyl salicylate", "octisalate",
  "benzophenone-4", "benzophenone-3", "oxybenzone",
  "titanium dioxide", "zinc oxide"
];

/** Физические/минеральные блокираторы */
const PHYSICAL_UV_BLOCKERS = [
  "titanium dioxide", "zinc oxide"
];

/** Антиоксиданты для нейтрализации свободных радикалов от UV */
const UV_ANTIOXIDANTS = [
  "vitamin e", "tocopherol", "tocopheryl acetate",
  "vitamin c", "ascorbic acid", "ascorbyl palmitate",
  "green tea extract", "camellia sinensis",
  "grape seed extract", "resveratrol",
  "coenzyme q10", "ubiquinone"
];

/** Увлажнители (солнце сушит волосы) */
const MOISTURE_AGENTS = [
  "glycerin", "panthenol", "aloe vera", "sodium hyaluronate",
  "betaine", "honey", "sorbitol"
];

/** Термозащита (часто идёт вместе с UV-защитой) */
const HEAT_PROTECTANTS = [
  "silicone", "dimethicone", "cyclomethicone",
  "trimethylsiloxysilicate", "vp/va copolymer"
];

/** Ингредиенты для защиты цвета */
const COLOR_PROTECTANTS = [
  "sunflower seed extract", "helianthus annuus",
  "polyphenol", "quinoa protein", "hydrolyzed quinoa",
  "orchid extract", "camellia oil"
];

/** Anti-fade / UV-блокираторы специфично для цвета */
const ANTI_FADE_AGENTS = [
  "butyl methoxydibenzoylmethane", "avobenzone",
  "ethylhexyl methoxycinnamate", "octinoxate"
];

/** Водостойкие агенты */
const WATER_RESISTANT_AGENTS = [
  "dimethicone", "trimethylsiloxysilicate",
  "vp/va copolymer", "acrylates copolymer"
];

// ===== ХЕЛПЕРЫ =====

function normalize(name: string): string { return name.toLowerCase().trim(); }

function find(ingredients: Ingredient[], catalog: string[]): string[] {
  const found: string[] = [];
  for (const ing of ingredients) {
    const n = normalize(ing.name);
    if (catalog.some(cat => n.includes(cat))) found.push(ing.name);
  }
  return Array.from(new Set(found));
}

function analyzeUVProtection(ingredients: Ingredient[]) {
  const chemicalFilters = find(ingredients, UV_FILTERS);
  const physicalBlockers = find(ingredients, PHYSICAL_UV_BLOCKERS);
  const totalFilters = [...chemicalFilters, ...physicalBlockers];

  const hasBroadSpectrum = chemicalFilters.some(f =>
    f.includes("avobenzone") || f.includes("benzophenone") || f.includes("zinc oxide")
  );

  let score = 30;
  score += chemicalFilters.length * 15;
  score += physicalBlockers.length * 20;
  score = Math.min(100, score);

  return { chemicalFilters, physicalBlockers, totalFilters, hasBroadSpectrum, score };
}

function analyzeColorProtection(ingredients: Ingredient[]) {
  const colorProtectants = find(ingredients, COLOR_PROTECTANTS);
  const antiFade = find(ingredients, ANTI_FADE_AGENTS);

  let score = 25;
  score += colorProtectants.length * 12;
  score += antiFade.length * 15;
  score = Math.min(100, score);

  return { colorProtectants, antiFade, score };
}

function analyzeMoistureRetention(ingredients: Ingredient[]) {
  const moisture = find(ingredients, MOISTURE_AGENTS);
  const score = Math.min(100, 30 + moisture.length * 12);
  return { moisture, score };
}

function analyzeWaterResistance(ingredients: Ingredient[]) {
  const resistant = find(ingredients, WATER_RESISTANT_AGENTS);
  const score = Math.min(100, 20 + resistant.length * 20);
  return { resistant, isWaterResistant: resistant.length > 0, score };
}

function analyzeAntioxidantBoost(ingredients: Ingredient[]) {
  const antioxidants = find(ingredients, UV_ANTIOXIDANTS);
  const score = Math.min(100, 25 + antioxidants.length * 10);
  return { antioxidants, score };
}

function analyzeHeatProtection(ingredients: Ingredient[]) {
  const protectants = find(ingredients, HEAT_PROTECTANTS);
  const score = Math.min(100, 30 + protectants.length * 12);
  return { hasHeatProtection: protectants.length > 0, protectants, score };
}

function detectRedFlags(ingredients: Ingredient[], profile: UserProfile): RedFlag[] {
  const flags: RedFlag[] = [];

  const alcohol = ingredients.filter(i =>
    normalize(i.name) === "alcohol" ||
    normalize(i.name) === "ethanol" ||
    normalize(i.name).includes("sd alcohol")
  );
  if (alcohol.length > 0) {
    flags.push({
      id: genId(),
      type: "warning",
      severity: "medium",
      message: `Содержит сушащие спирты (${alcohol.map(a => a.name).join(", ")}). На солнце волосы и так пересушиваются.`,
      ingredient: alcohol[0].name,
      recommendation: "Выбирайте формулы без сушащих спиртов или используйте дополнительное увлажнение."
    });
  }

  const uv = analyzeUVProtection(ingredients);
  if (uv.totalFilters.length === 0) {
    flags.push({
      id: genId(),
      type: "warning",
      severity: "high",
      message: "В составе не обнаружены UV-фильтры. Продукт может не обеспечивать реальную защиту от солнца.",
      ingredient: undefined,
      recommendation: "Ищите продукты с указанными UV-фильтрами (avobenzone, octinoxate, zinc oxide)."
    });
  }

  if (!uv.hasBroadSpectrum) {
    flags.push({
      id: genId(),
      type: "info",
      severity: "low",
      message: "UV-фильтры есть, но возможно недостаточно защиты от UV-A (выцветание).",
      ingredient: uv.chemicalFilters[0],
      recommendation: "Для полной защиты нужны broad-spectrum фильтры (avobenzone, zinc oxide)."
    });
  }

  const silicones = find(ingredients, ["dimethicone", "silicone"]);
  if (silicones.length > 2 && profile.hairType === "coily") {
    flags.push({
      id: genId(),
      type: "info",
      severity: "low",
      message: "Много силиконов для водостойкости — могут накапливаться на кудрявых волосах.",
      ingredient: silicones[0],
      recommendation: "Используйте clarifying shampoo 1 раз в неделю."
    });
  }

  return flags;
}

function generateVerdict(
  overallScore: number,
  uv: ReturnType<typeof analyzeUVProtection>,
  color: ReturnType<typeof analyzeColorProtection>,
  moisture: ReturnType<typeof analyzeMoistureRetention>,
  waterRes: ReturnType<typeof analyzeWaterResistance>
) {
  let category: string;
  if (overallScore >= 85) category = "Профессиональная UV-защита для волос";
  else if (overallScore >= 70) category = "Хорошая солнцезащита для волос";
  else if (overallScore >= 55) category = "Базовая защита от солнца";
  else category = "Лёгкая защита (требует дополнения)";

  const oneLiner = uv.hasBroadSpectrum
    ? "Широкоспектральная UV-защита для волос"
    : uv.totalFilters.length > 0
      ? "UV-защита с фокусом на UV-B"
      : "Увлажняющий продукт с лёгкой защитой";

  const parts: string[] = [];
  if (uv.totalFilters.length > 0) parts.push(`${uv.totalFilters.length} UV-фильтров.`);
  if (uv.physicalBlockers.length > 0) parts.push(`${uv.physicalBlockers.length} минеральных блокираторов.`);
  if (color.antiFade.length > 0) parts.push(`${color.antiFade.length} антифейд-агентов.`);
  if (moisture.moisture.length > 0) parts.push(`${moisture.moisture.length} увлажняющих компонентов.`);
  if (waterRes.isWaterResistant) parts.push("Водостойкая формула.");

  const detailedExplanation = parts.join(" ") || "Продукт для базовой защиты волос от воздействия окружающей среды.";

  const bestFor = ["Защита от солнца", "Пляж", "Плавание"];
  if (color.colorProtectants.length > 0) bestFor.push("Окрашенные волосы");
  if (waterRes.isWaterResistant) bestFor.push("Водостойкость");

  const avoidIf: string[] = [];
  if (!uv.hasBroadSpectrum) avoidIf.push("Интенсивное UV-A воздействие (возможно выцветание)");

  return { category, oneLiner, detailedExplanation, bestFor, avoidIf };
}

// ===== ОСНОВНАЯ ФУНКЦИЯ =====

export function analyzeHairSPF(input: HairSPFAnalysisInput): DetailedProductAnalysis {
  const { ingredients, profile } = input;

  const uv = analyzeUVProtection(ingredients);
  const color = analyzeColorProtection(ingredients);
  const moisture = analyzeMoistureRetention(ingredients);
  const waterRes = analyzeWaterResistance(ingredients);
  const antioxidant = analyzeAntioxidantBoost(ingredients);
  const heat = analyzeHeatProtection(ingredients);

  const overallScore = Math.round(
    uv.score * 0.35 +
    color.score * 0.20 +
    moisture.score * 0.15 +
    waterRes.score * 0.10 +
    antioxidant.score * 0.10 +
    heat.score * 0.10
  );

  const redFlags = detectRedFlags(ingredients, profile);
  const verdict = generateVerdict(overallScore, uv, color, moisture, waterRes);

  return {
    productType: "hair_spf",
    overallScore,
    dimensions: [
      {
        id: "uv_protection",
        name: "UV-защита",
        score: uv.score,
        maxScore: 100,
        description: uv.totalFilters.length > 0
          ? `${uv.totalFilters.length} фильтров (${uv.chemicalFilters.length} химических, ${uv.physicalBlockers.length} физических)`
          : "UV-фильтры не обнаружены",
        impact: uv.score > 60 ? "positive" : uv.score > 30 ? "neutral" : "negative"
      },
      {
        id: "color_protection",
        name: "Защита цвета",
        score: color.score,
        maxScore: 100,
        description: color.antiFade.length > 0
          ? `${color.antiFade.length} антифейд-агентов`
          : "Без специфичных антифейд-компонентов",
        impact: color.score > 60 ? "positive" : "neutral"
      },
      {
        id: "moisture_retention",
        name: "Удержание влаги",
        score: moisture.score,
        maxScore: 100,
        description: moisture.moisture.length > 0
          ? `${moisture.moisture.length} увлажняющих агентов`
          : "Без увлажнителей",
        impact: moisture.score > 60 ? "positive" : "neutral"
      },
      {
        id: "water_resistance",
        name: "Водостойкость",
        score: waterRes.score,
        maxScore: 100,
        description: waterRes.isWaterResistant
          ? `Водостойкая формула (${waterRes.resistant.length} агентов)`
          : "Не водостойкая",
        impact: waterRes.isWaterResistant ? "positive" : "neutral"
      },
      {
        id: "heat_protection",
        name: "Термозащита",
        score: heat.score,
        maxScore: 100,
        description: heat.hasHeatProtection
          ? `${heat.protectants.length} термозащитных агентов`
          : "Без термозащиты",
        impact: heat.hasHeatProtection ? "positive" : "neutral"
      }
    ],
    redFlags,
    typeSpecificProfile: {
      uvProtection: {
        chemicalFilters: uv.chemicalFilters,
        physicalBlockers: uv.physicalBlockers,
        hasBroadSpectrum: uv.hasBroadSpectrum,
        totalFilters: uv.totalFilters.length
      },
      colorProtection: {
        antiFadeAgents: color.antiFade,
        colorProtectants: color.colorProtectants,
        score: color.score
      },
      moistureRetention: {
        moistureAgents: moisture.moisture,
        score: moisture.score
      },
      waterResistance: {
        isWaterResistant: waterRes.isWaterResistant,
        agents: waterRes.resistant,
        score: waterRes.score
      },
      antioxidantBoost: {
        antioxidants: antioxidant.antioxidants,
        score: antioxidant.score
      },
      heatProtection: {
        hasHeatProtection: heat.hasHeatProtection,
        protectants: heat.protectants,
        score: heat.score
      }
    },
    verdict,
    nextSteps: [
      "Наносите за 15-20 минут до выхода на солнце",
      "Распыляйте равномерно по всей длине волос",
      "Обновляйте каждые 2 часа на солнце или после плавания",
      "Сочетайте с шляпой/платком для максимальной защиты",
      "Вечером используйте восстанавливающую маску"
    ]
  };
}

