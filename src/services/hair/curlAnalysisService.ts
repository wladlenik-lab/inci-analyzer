/**
 * Curl Type & Protein/Moisture Analysis Service — Phase 5 Professional Hair Analysis
 *
 * Определяет совместимость продуктов с типами кудрей (2A-4C) и
 * анализирует баланс протеин/увлажнение.
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { cleanIngredientName } from '../productActions';
import type {
  CurlTypeCompatibility,
  HumectantAnalysis,
  ProteinMoistureAnalysis,
} from '../../types/productAnalysis';
import { checkProductWeatherCompatibility } from './dewPointService';
import type { WeatherData } from './weatherService';

export type CurlType = '2a' | '2b' | '2c' | '3a' | '3b' | '3c' | '4a' | '4b' | '4c';

export interface CurlTypeAnalysis {
  userCurlType: CurlType;
  compatibleCurlTypes: CurlType[];
  score: number; // 0-100
  warnings: string[];
  recommendations: string[];
}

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
// CURL TYPE CHARACTERISTICS
// ═══════════════════════════════════════════════════════════════

const CURL_TYPE_PROFILES: Record<
  CurlType,
  {
    porosity: 'low' | 'medium' | 'high';
    density: 'fine' | 'medium' | 'thick';
    proteinNeed: 'low' | 'medium' | 'high' | 'very_high';
    moistureNeed: 'medium' | 'high' | 'very_high';
    oilTolerance: 'low' | 'medium' | 'high' | 'very_high';
    siliconePreference: 'water_soluble' | 'light' | 'any';
    washFrequency: 'daily' | '2-3_days' | 'weekly';
  }
> = {
  '2a': {
    porosity: 'low',
    density: 'fine',
    proteinNeed: 'low',
    moistureNeed: 'medium',
    oilTolerance: 'low',
    siliconePreference: 'water_soluble',
    washFrequency: '2-3_days',
  },
  '2b': {
    porosity: 'low',
    density: 'medium',
    proteinNeed: 'low',
    moistureNeed: 'medium',
    oilTolerance: 'low',
    siliconePreference: 'light',
    washFrequency: '2-3_days',
  },
  '2c': {
    porosity: 'medium',
    density: 'medium',
    proteinNeed: 'medium',
    moistureNeed: 'medium',
    oilTolerance: 'medium',
    siliconePreference: 'light',
    washFrequency: '2-3_days',
  },
  '3a': {
    porosity: 'medium',
    density: 'medium',
    proteinNeed: 'medium',
    moistureNeed: 'high',
    oilTolerance: 'medium',
    siliconePreference: 'any',
    washFrequency: '2-3_days',
  },
  '3b': {
    porosity: 'medium',
    density: 'thick',
    proteinNeed: 'medium',
    moistureNeed: 'high',
    oilTolerance: 'medium',
    siliconePreference: 'any',
    washFrequency: 'weekly',
  },
  '3c': {
    porosity: 'high',
    density: 'thick',
    proteinNeed: 'high',
    moistureNeed: 'high',
    oilTolerance: 'high',
    siliconePreference: 'any',
    washFrequency: 'weekly',
  },
  '4a': {
    porosity: 'high',
    density: 'thick',
    proteinNeed: 'high',
    moistureNeed: 'very_high',
    oilTolerance: 'high',
    siliconePreference: 'any',
    washFrequency: 'weekly',
  },
  '4b': {
    porosity: 'high',
    density: 'thick',
    proteinNeed: 'high',
    moistureNeed: 'very_high',
    oilTolerance: 'very_high',
    siliconePreference: 'any',
    washFrequency: 'weekly',
  },
  '4c': {
    porosity: 'high',
    density: 'thick',
    proteinNeed: 'very_high',
    moistureNeed: 'very_high',
    oilTolerance: 'very_high',
    siliconePreference: 'any',
    washFrequency: 'weekly',
  },
};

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
      explanation = `Moisture-dominant formula (${moistureScore}/100). Excellent for dry or low porosity hair.`;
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

/**
 * Analyze curl type compatibility
 */
export function analyzeCurlTypeCompatibility(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  userCurlType: CurlType,
): CurlTypeAnalysis {
  const profile = CURL_TYPE_PROFILES[userCurlType];
  const warnings: string[] = [];
  const recommendations: string[] = [];
  let score = 100;

  // Determine compatible curl types based on ingredients
  const compatibleCurlTypes: CurlType[] = [];

  for (const [curlType, curlProfile] of Object.entries(CURL_TYPE_PROFILES)) {
    let typeScore = 100;

    for (const ingredient of ingredients) {
      const name = ingredient.name.toLowerCase();
      const dbEntry = dbMap.get(cleanIngredientName(ingredient.name)) as
        | (IngredientDBEntry & {
            hairPorosityFit?: { low: number; medium: number; high: number };
            waterSoluble?: boolean;
            filmForming?: boolean;
          })
        | undefined;

      if (dbEntry) {
        // Check porosity fit
        if (dbEntry.hairPorosityFit) {
          const porosityFit = dbEntry.hairPorosityFit[curlProfile.porosity];
          if (porosityFit === -1) {
            typeScore -= 20; // Not suitable for this porosity
          } else if (porosityFit === 1) {
            typeScore += 10; // Great fit
          }
        }

        // NOTE: density/«fine hair» tolerance is intentionally not scored here —
        // the ingredient model carries curl-pattern fit (hairTypeFit:
        // straight/wavy/curly/coily) and porosity fit, but NO hair-density fit
        // field. A previous check read hairTypeFit.fine, a key that never exists
        // in HairTypeFit, so it was permanently dead code that falsely claimed to
        // penalize heavy ingredients on fine hair. Adding real density data would
        // require a curated source-verified field, not a guess.

        // Check silicone preferences
        if (curlProfile.siliconePreference === 'water_soluble') {
          if (name.includes('dimethicone') && !name.includes('amodi')) {
            if (!dbEntry.waterSoluble) {
              typeScore -= 10; // Non-water-soluble silicone
            }
          }
        }
      }
    }

    if (typeScore >= 70) {
      compatibleCurlTypes.push(curlType as CurlType);
    }
  }

  // Generate specific warnings for user curl type
  if (profile.oilTolerance === 'low') {
    const heavyOils = ingredients.filter((i) =>
      ['coconut oil', 'cocos nucifera', 'castor oil', 'olive oil'].some((oil) =>
        i.name.toLowerCase().includes(oil),
      ),
    );
    if (heavyOils.length > 0) {
      warnings.push(
        `Heavy oils (${heavyOils.map((i) => i.name).join(', ')}) may weigh down fine waves`,
      );
      score -= 15;
    }
  }

  if (profile.proteinNeed === 'low') {
    const proteins = ingredients.filter((i) =>
      PROTEIN_KEYWORDS.some((kw) => i.name.toLowerCase().includes(kw)),
    );
    if (proteins.length > 2) {
      warnings.push('Multiple proteins may cause overload for low-porosity waves');
      score -= 10;
    }
  }

  if (profile.porosity === 'high' && profile.moistureNeed === 'very_high') {
    const hasHumectants = ingredients.some((i) =>
      MOISTURE_KEYWORDS.some((kw) => i.name.toLowerCase().includes(kw)),
    );
    if (!hasHumectants) {
      recommendations.push('Add humectants (glycerin, panthenol) for high porosity hydration');
    }
  }

  // Wash frequency recommendations
  if (profile.washFrequency === 'weekly') {
    const mildSurfactants = ingredients.some(
      (i) =>
        i.name.toLowerCase().includes('sulfate') || i.name.toLowerCase().includes('coco-glucoside'),
    );
    if (!mildSurfactants) {
      recommendations.push('Consider gentle/low-poo cleansing for weekly washing');
    }
  }

  return {
    userCurlType,
    compatibleCurlTypes,
    score: Math.max(0, Math.min(100, score)),
    warnings,
    recommendations,
  };
}

/**
 * Get protein/moisture schedule recommendation
 */
export function getProteinMoistureSchedule(
  curlType: CurlType,
  currentBalance: ProteinMoistureResult['category'],
): {
  schedule: string;
  proteinFrequency: string;
  moistureFrequency: string;
} {
  const profile = CURL_TYPE_PROFILES[curlType];

  let proteinFrequency: string;
  let moistureFrequency: string;

  switch (profile.proteinNeed) {
    case 'low':
      proteinFrequency = 'Every 2-3 weeks or as needed';
      break;
    case 'medium':
      proteinFrequency = 'Weekly to every 10 days';
      break;
    case 'high':
    case 'very_high':
      proteinFrequency = '2-3 times per week (light proteins)';
      break;
  }

  switch (profile.moistureNeed) {
    case 'medium':
      moistureFrequency = 'Weekly deep conditioning';
      break;
    case 'high':
      moistureFrequency = '2-3 times per week';
      break;
    case 'very_high':
      moistureFrequency = 'Daily or every wash';
      break;
  }

  let schedule: string;
  if (currentBalance === 'protein_heavy') {
    schedule = `Focus on moisture next ${moistureFrequency.toLowerCase()}. Hold protein for 1-2 weeks.`;
  } else if (currentBalance === 'moisture_heavy') {
    schedule = `Add light protein ${proteinFrequency.toLowerCase()} to restore balance.`;
  } else {
    schedule = `Maintain current balance. Protein: ${proteinFrequency}, Moisture: ${moistureFrequency}`;
  }

  return {
    schedule,
    proteinFrequency,
    moistureFrequency,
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

export function resolveCurlType(profile: UserProfile): CurlType | undefined {
  if (profile.curlType) return profile.curlType;
  switch (profile.hairType) {
    case 'wavy':
      if (profile.hairPorosity === 'low') return '2a';
      if (profile.hairPorosity === 'high') return '2c';
      return '2b';
    case 'curly':
      if (profile.hairPorosity === 'low') return '3a';
      if (profile.hairPorosity === 'high') return '3c';
      return '3b';
    case 'coily':
      return profile.hairPorosity === 'high' ? '4c' : '4b';
    default:
      return undefined;
  }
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

export interface HairPhase5Extras {
  proteinMoisture: ProteinMoistureAnalysis;
  proteinMoistureExplanation: string;
  curlCompatibility?: CurlTypeCompatibility & {
    userCurlType: CurlType;
    warnings: string[];
    recommendations: string[];
  };
  humectantAnalysis: HumectantAnalysis;
  schedule?: string;
  extraWarnings: string[];
}

export function buildHairPhase5Extras(params: {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  weatherData?: WeatherData;
  humectantNames?: string[];
}): HairPhase5Extras {
  const { ingredients, dbMap, profile, weatherData } = params;
  const humectantNames = params.humectantNames ?? detectHumectantNames(ingredients);

  const rawPm = analyzeProteinMoistureBalance(ingredients, dbMap);
  const proteinMoisture = toProteinMoistureAnalysis(rawPm);

  const curlType = resolveCurlType(profile);
  let curlCompatibility: HairPhase5Extras['curlCompatibility'];
  const extraWarnings: string[] = [];

  if (curlType) {
    const curl = analyzeCurlTypeCompatibility(ingredients, dbMap, curlType);
    curlCompatibility = {
      compatibleTypes: curl.compatibleCurlTypes,
      score: curl.score,
      userCurlType: curlType,
      warnings: curl.warnings,
      recommendations: curl.recommendations,
    };
    extraWarnings.push(...curl.warnings);
  }

  if (rawPm.risk === 'high' && rawPm.category === 'protein_heavy') {
    extraWarnings.push(
      'Высокое содержание протеинов — риск protein overload при частом использовании',
    );
  }

  const humectantAnalysis = buildHumectantAnalysisForRouter(humectantNames, weatherData);
  if (humectantAnalysis.weatherContext) {
    extraWarnings.push(...humectantAnalysis.weatherContext.warnings);
  }

  const schedule = curlType
    ? getProteinMoistureSchedule(curlType, rawPm.category).schedule
    : undefined;

  return {
    proteinMoisture,
    proteinMoistureExplanation: rawPm.explanation,
    curlCompatibility,
    humectantAnalysis,
    schedule,
    extraWarnings,
  };
}
