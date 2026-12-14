/**
 * Protein/Moisture & Humectant Analysis Service — волосная часть разбора
 *
 * Баланс протеин/увлажнение и поведение humectant-базы считаются ТОЛЬКО по
 * составу (плюс погода). Сюда нельзя добавлять профильные типы волос/завитка:
 * разбор обязан быть одинаковым для пользователя с анкетой и без неё.
 * Раньше здесь жил curl-type анализ (2A-4C) по profile.curlType/hairType — он
 * удалён, потому что при незаполненном профиле давал выдуманный «ваш тип».
 */

import { Ingredient } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { cleanIngredientName } from '../productActions';
import type { HumectantAnalysis, ProteinMoistureAnalysis } from '../../types/productAnalysis';
import { checkProductWeatherCompatibility } from './dewPointService';
import type { WeatherData } from './weatherService';

export interface ProteinMoistureResult {
  proteinScore: number; // 0-100
  moistureScore: number; // 0-100
  ratio: number; // protein/moisture ratio
  category: 'protein_heavy' | 'balanced' | 'moisture_heavy' | 'sealing_only';
  risk: 'low' | 'medium' | 'high';
  proteinIngredients: string[];
  moistureIngredients: string[];
  explanation: string;
}

// ═══════════════════════════════════════════════════════════════
// PROTEIN INGREDIENTS DETECTION
// ═══════════════════════════════════════════════════════════════

const PROTEIN_KEYWORDS = [
  'keratin',
  'collagen',
  'silk',
  'wheat',
  'soy',
  'oat',
  'quinoa',
  'protein',
  'amino acid',
  'peptide',
  'hydrolyzed',
];

const MOISTURE_KEYWORDS = [
  'glycerin',
  'panthenol',
  'aloe',
  'honey',
  'sorbitol',
  'beta-glucan',
  'sodium pca',
  'hyaluronic',
  'glycerol',
  'butylene glycol',
  'propylene glycol',
  'sodium lactate',
  'trehalose',
];

// ═══════════════════════════════════════════════════════════════
// ANALYSIS FUNCTIONS
// ═══════════════════════════════════════════════════════════════

/**
 * Analyze protein/moisture balance in product
 */
export function analyzeProteinMoistureBalance(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): ProteinMoistureResult {
  let proteinScore = 0;
  let moistureScore = 0;
  const proteinIngredients: string[] = [];
  const moistureIngredients: string[] = [];

  for (const ingredient of ingredients) {
    const name = ingredient.name.toLowerCase();
    const dbEntry = dbMap.get(cleanIngredientName(ingredient.name));

    // Check for proteins
    if (PROTEIN_KEYWORDS.some((kw) => name.includes(kw))) {
      proteinScore += 20;
      proteinIngredients.push(ingredient.name);

      // Check if protein is film-forming (lighter)
      if (name.includes('silk') || name.includes('wheat') || name.includes('amino')) {
        proteinScore -= 5; // Lighter proteins
      }
      if (name.includes('keratin') || name.includes('collagen')) {
        proteinScore += 10; // Heavier proteins
      }
    }

    // Check for humectants/moisture
    if (MOISTURE_KEYWORDS.some((kw) => name.includes(kw))) {
      moistureScore += 15;
      moistureIngredients.push(ingredient.name);
    }

    // Check database for hair functions
    if (dbEntry && 'hairFunctions' in dbEntry) {
      const hairEntry = dbEntry as IngredientDBEntry & {
        hairFunctions?: string[];
        proteinSensitive?: boolean;
      };

      if (hairEntry.hairFunctions?.includes('protein_treatment')) {
        proteinScore += 25;
        if (!proteinIngredients.includes(ingredient.name)) {
          proteinIngredients.push(ingredient.name);
        }
      }
      if (
        hairEntry.hairFunctions?.includes('moisturizing') ||
        hairEntry.hairFunctions?.includes('humectant')
      ) {
        moistureScore += 20;
        if (!moistureIngredients.includes(ingredient.name)) {
          moistureIngredients.push(ingredient.name);
        }
      }
    }
  }

  // Normalize scores (max 100)
  proteinScore = Math.min(100, proteinScore);
  moistureScore = Math.min(100, moistureScore);

  // Calculate ratio
  const ratio = moistureScore === 0 ? 10 : proteinScore / moistureScore;

  // Determine category
  let category: ProteinMoistureResult['category'];
  if (proteinScore < 10 && moistureScore < 10) {
    category = 'sealing_only';
  } else if (ratio > 1.5) {
    category = 'protein_heavy';
  } else if (ratio < 0.5) {
    category = 'moisture_heavy';
  } else {
    category = 'balanced';
  }

  // Risk assessment
  let risk: ProteinMoistureResult['risk'] = 'low';
  if (category === 'protein_heavy' && proteinScore > 60) {
    risk = 'high';
  } else if (category === 'moisture_heavy' && moistureScore > 80) {
    risk = 'medium';
  } else if (proteinScore > 0 && moistureScore > 0 && ratio >= 0.8 && ratio <= 1.2) {
    risk = 'low';
  }

  // Generate explanation
  let explanation: string;
  switch (category) {
    case 'protein_heavy':
      explanation = `High protein content (${proteinScore}/100) vs moisture (${moistureScore}/100). Risk of protein overload with repeated use.`;
      break;
    case 'moisture_heavy':
      explanation = `Moisture-dominant formula (${moistureScore}/100). Good for dry lengths that need water rather than weight.`;
      break;
    case 'balanced':
      explanation = `Well-balanced protein (${proteinScore}/100) and moisture (${moistureScore}/100). Suitable for regular use.`;
      break;
    case 'sealing_only':
      explanation = `No significant protein or moisture actives. Pure sealing/occlusive product.`;
      break;
  }

  return {
    proteinScore,
    moistureScore,
    ratio,
    category,
    risk,
    proteinIngredients,
    moistureIngredients,
    explanation,
  };
}

// ═══════════════════════════════════════════════════════════════
// PHASE 5 — Router integration (all hair product types)
// ═══════════════════════════════════════════════════════════════

export const HAIR_PRODUCT_TYPES = [
  'shampoo',
  'conditioner',
  'hair_mask',
  'hair_oil',
  'hair_serum',
  'leave_in',
  'scalp_care',
  'hair_spf',
  'styling',
  'scalp_scrub',
] as const;

export function isHairProductType(productTypeId: string): boolean {
  return (HAIR_PRODUCT_TYPES as readonly string[]).includes(productTypeId);
}

const HUMECTANT_KEYWORDS_INTEGRATION = [
  'glycerin',
  'panthenol',
  'aloe',
  'honey',
  'sorbitol',
  'hyaluronic',
  'propylene glycol',
  'butylene glycol',
  'sodium pca',
  'beta-glucan',
  'trehalose',
];

export function detectHumectantNames(ingredients: Ingredient[]): string[] {
  return ingredients
    .filter((i) => HUMECTANT_KEYWORDS_INTEGRATION.some((kw) => i.name.toLowerCase().includes(kw)))
    .map((i) => i.name);
}

function toProteinMoistureAnalysis(result: ProteinMoistureResult): ProteinMoistureAnalysis {
  const category = result.category === 'sealing_only' ? 'balanced' : result.category;
  return {
    ratio: result.ratio,
    category,
    risk: result.risk,
    proteinIngredients: result.proteinIngredients,
    moistureIngredients: result.moistureIngredients,
  };
}

function buildHumectantAnalysisForRouter(
  humectantNames: string[],
  weatherData?: WeatherData,
  language: 'ru' | 'en' = 'ru',
): HumectantAnalysis {
  if (!weatherData) {
    return {
      totalHumectantPct: Math.min(15, humectantNames.length * 2),
      dewPointFit: true,
      riskOfFrizz: humectantNames.length > 4 ? 'medium' : 'low',
      humectantsFound: humectantNames,
    };
  }

  const compat = checkProductWeatherCompatibility(
    humectantNames,
    weatherData.tempF,
    weatherData.humidity,
    language,
  );

  return {
    totalHumectantPct: Math.min(15, humectantNames.length * 2),
    dewPointFit: compat.warnings.length === 0,
    currentDewPoint: weatherData.dewPoint,
    riskOfFrizz: weatherData.dewPointAnalysis.frizzRisk,
    humectantsFound: humectantNames,
    weatherContext: {
      tempF: weatherData.tempF,
      humidity: weatherData.humidity,
      dewPoint: weatherData.dewPoint,
      category: weatherData.dewPointAnalysis.category,
      warnings: compat.warnings,
      recommendations: compat.recommendations,
    },
  };
}

/**
 * График ввода средства — по балансу самой формулы. Прошлая версия брала
 * частоту из «типа завитка пользователя», чего в разборе больше нет.
 */
export function getProteinMoistureSchedule(category: ProteinMoistureResult['category']): string {
  switch (category) {
    case 'protein_heavy':
      return 'Формула протеиновая: следующие 1-2 недели делайте упор на увлажнение, протеин — не чаще 1-2 раз в неделю.';
    case 'moisture_heavy':
      return 'Формула увлажняющая: протеиновое средство можно добавлять раз в 7-10 дней, чтобы баланс не ушёл в воду без опоры.';
    default:
      return 'Баланс протеин/увлажнение в формуле спокойный: поддерживайте обычный график мытья и меняйте частоту по ощущению волос.';
  }
}

export interface HairPhase5Extras {
  proteinMoisture: ProteinMoistureAnalysis;
  proteinMoistureExplanation: string;
  humectantAnalysis: HumectantAnalysis;
  schedule?: string;
  extraWarnings: string[];
}

export function buildHairPhase5Extras(params: {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  weatherData?: WeatherData;
  humectantNames?: string[];
  language?: 'ru' | 'en';
}): HairPhase5Extras {
  const { ingredients, dbMap, weatherData } = params;
  const language = params.language ?? 'ru';
  const humectantNames = params.humectantNames ?? detectHumectantNames(ingredients);

  const rawPm = analyzeProteinMoistureBalance(ingredients, dbMap);
  const proteinMoisture = toProteinMoistureAnalysis(rawPm);

  const extraWarnings: string[] = [];

  if (rawPm.risk === 'high' && rawPm.category === 'protein_heavy') {
    extraWarnings.push(
      'Высокое содержание протеинов — риск protein overload при частом использовании',
    );
  }

  const humectantAnalysis = buildHumectantAnalysisForRouter(humectantNames, weatherData, language);
  if (humectantAnalysis.weatherContext) {
    extraWarnings.push(...humectantAnalysis.weatherContext.warnings);
  }

  return {
    proteinMoisture,
    proteinMoistureExplanation: rawPm.explanation,
    humectantAnalysis,
    schedule: getProteinMoistureSchedule(rawPm.category),
    extraWarnings,
  };
}
