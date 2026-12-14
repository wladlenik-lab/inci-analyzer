/**
 * Dew Point Analysis Service — Phase 5 Professional Hair Analysis
 *
 * Анализирует влияние точки росы (dew point) на эффективность humectants
 * и риск фризз (frizz) для кудрявых волос.
 *
 * Key Concepts:
 * - Dew point < 35°F (1.7°C): Very dry — humectants release moisture TO air (avoid glycerin)
 * - Dew point 35-50°F (1.7-10°C): Optimal — humectants work perfectly
 * - Dew point 50-60°F (10-15.5°C): High humidity — risk of over-hydration
 * - Dew point > 60°F (15.5°C): Very humid — humectants absorb TOO much (frizz)
 */

export interface DewPointAnalysis {
  currentDewPoint: number; // in Fahrenheit
  humidity: number; // percentage
  temperature: number; // in Fahrenheit
  category: 'very_dry' | 'optimal' | 'high_humidity' | 'very_humid';
  humectantRecommendation: 'avoid' | 'caution' | 'optimal' | 'excellent';
  frizzRisk: 'low' | 'medium' | 'high' | 'very_high';
  recommendedHumectants: string[];
  avoidHumectants: string[];
  explanation: string;
}

export type DewPointLanguage = 'ru' | 'en';
const pick = (lang: DewPointLanguage, ru: string, en: string) => (lang === 'en' ? en : ru);

// Humectant categories based on dew point behavior
const STRONG_HUMECTANTS = ['glycerin', 'sorbitol', 'honey', 'molasses'];
const MODERATE_HUMECTANTS = ['panthenol', 'sodium pca', 'hyaluronic acid', 'aloe vera'];
const LIGHT_HUMECTANTS = ['propylene glycol', 'butylene glycol', 'sorbitan oleate'];
const FILM_FORMING_HUMECTANTS = ['hydrolyzed wheat protein', 'hydrolyzed silk', 'polyquaternium'];

/**
 * Calculate dew point from temperature and humidity
 * Uses simplified Magnus formula
 */
export function calculateDewPoint(tempF: number, humidity: number): number {
  // Convert F to C
  const tempC = ((tempF - 32) * 5) / 9;

  // Magnus formula constants
  const a = 17.271;
  const b = 237.7;

  // Calculate gamma
  const gamma = (a * tempC) / (b + tempC) + Math.log(humidity / 100);

  // Calculate dew point in C
  const dewPointC = (b * gamma) / (a - gamma);

  // Convert back to F
  return (dewPointC * 9) / 5 + 32;
}

/**
 * Analyze dew point and provide recommendations
 */
export function analyzeDewPoint(
  tempF: number,
  humidity: number,
  _userLocation?: string,
  language: DewPointLanguage = 'ru',
): DewPointAnalysis {
  const dewPoint = calculateDewPoint(tempF, humidity);

  let category: DewPointAnalysis['category'];
  let humectantRec: DewPointAnalysis['humectantRecommendation'];
  let frizzRisk: DewPointAnalysis['frizzRisk'];
  let explanation: string;
  let recommended: string[] = [];
  let avoid: string[] = [];

  if (dewPoint < 35) {
    // Very dry — humectants work AGAINST you
    category = 'very_dry';
    humectantRec = 'avoid';
    frizzRisk = 'low';
    explanation = pick(
      language,
      `Точка росы ${dewPoint.toFixed(1)}°F — очень сухо. Сильные увлажнители (глицерин) будут вытягивать влагу ИЗ волос в воздух. Используйте эмоленты/окклюзивы вместо них.`,
      `Dew point ${dewPoint.toFixed(1)}°F — Very dry conditions. Strong humectants (glycerin) will pull moisture OUT of hair into air. Use emollients/occlusives instead.`,
    );
    recommended = [...FILM_FORMING_HUMECTANTS, ...LIGHT_HUMECTANTS];
    avoid = STRONG_HUMECTANTS;
  } else if (dewPoint < 50) {
    // Optimal range
    category = 'optimal';
    humectantRec = 'excellent';
    frizzRisk = 'low';
    explanation = pick(
      language,
      `Точка росы ${dewPoint.toFixed(1)}°F — оптимальный диапазон. Увлажнители работают отлично, балансируя влагу между волосами и воздухом.`,
      `Dew point ${dewPoint.toFixed(1)}°F — Optimal range. Humectants work perfectly, balancing moisture between hair and air.`,
    );
    recommended = [...STRONG_HUMECTANTS, ...MODERATE_HUMECTANTS, ...LIGHT_HUMECTANTS];
    avoid = [];
  } else if (dewPoint < 60) {
    // High humidity — caution
    category = 'high_humidity';
    humectantRec = 'caution';
    frizzRisk = 'medium';
    explanation = pick(
      language,
      `Точка росы ${dewPoint.toFixed(1)}°F — высокая влажность. Увлажнители впитывают лишнюю влагу, вызывая временное набухание и пушение. Используйте плёнкообразующие увлажнители или антигумектанты.`,
      `Dew point ${dewPoint.toFixed(1)}°F — High humidity. Humectants absorb excess moisture, causing temporary swelling and frizz. Use film-forming humectants or anti-humectants.`,
    );
    recommended = [...FILM_FORMING_HUMECTANTS, ...LIGHT_HUMECTANTS];
    avoid = STRONG_HUMECTANTS.slice(0, 2); // Avoid glycerin, sorbitol
  } else {
    // Very humid — humectants cause frizz
    category = 'very_humid';
    humectantRec = 'avoid';
    frizzRisk = 'very_high';
    explanation = pick(
      language,
      `Точка росы ${dewPoint.toFixed(1)}°F — очень влажно. Сильные увлажнители впитывают слишком много влаги, вызывая сильное пушение и набухание. Полностью избегайте глицерина.`,
      `Dew point ${dewPoint.toFixed(1)}°F — Very humid. Strong humectants absorb too much moisture, causing significant frizz and swelling. Avoid glycerin completely.`,
    );
    recommended = FILM_FORMING_HUMECTANTS; // Only film-forming
    avoid = STRONG_HUMECTANTS;
  }

  return {
    currentDewPoint: dewPoint,
    humidity,
    temperature: tempF,
    category,
    humectantRecommendation: humectantRec,
    frizzRisk,
    recommendedHumectants: recommended,
    avoidHumectants: avoid,
    explanation,
  };
}

/**
 * Check if current weather conditions match product humectants
 */
export function checkProductWeatherCompatibility(
  productHumectants: string[],
  tempF: number,
  humidity: number,
  language: DewPointLanguage = 'ru',
): {
  isCompatible: boolean;
  warnings: string[];
  recommendations: string[];
} {
  const dewPointAnalysis = analyzeDewPoint(tempF, humidity, undefined, language);
  const warnings: string[] = [];
  const recommendations: string[] = [];

  // Check for problematic humectants
  const problematicHumectants = productHumectants.filter((h) =>
    dewPointAnalysis.avoidHumectants.some((ah) => h.toLowerCase().includes(ah.toLowerCase())),
  );

  if (problematicHumectants.length > 0) {
    warnings.push(
      pick(
        language,
        `Текущая точка росы (${dewPointAnalysis.currentDewPoint.toFixed(1)}°F) не оптимальна для: ${problematicHumectants.join(', ')}`,
        `Current dew point (${dewPointAnalysis.currentDewPoint.toFixed(1)}°F) is not optimal for: ${problematicHumectants.join(', ')}`,
      ),
    );
    warnings.push(dewPointAnalysis.explanation);
  }

  // Recommendations based on dew point category
  if (dewPointAnalysis.category === 'very_dry') {
    recommendations.push(
      pick(
        language,
        'Используйте плотные окклюзивы (масла, баттеры) вместо увлажнителей',
        'Use heavy occlusives (oils, butters) instead of humectants',
      ),
    );
    recommendations.push(
      pick(language, 'Запечатывайте антигумектантами', 'Seal with anti-humectant products'),
    );
  } else if (dewPointAnalysis.category === 'very_humid') {
    recommendations.push(
      pick(
        language,
        'Используйте антигумектанты, чтобы блокировать лишнюю влагу',
        'Use anti-humectant sealants to block excess moisture',
      ),
    );
    recommendations.push(
      pick(
        language,
        'Плёнкообразующие протеины помогают сохранить структуру завитка',
        'Film-forming proteins can help maintain curl structure',
      ),
    );
  }

  return {
    isCompatible: problematicHumectants.length === 0,
    warnings,
    recommendations,
  };
}

/**
 * Get seasonal average dew point for location
 * (Simplified — in production would use weather API)
 */
export function getSeasonalDewPointEstimate(
  location: string,
  month: number, // 0-11
): { dewPoint: number; humidity: number; reliability: 'high' | 'medium' | 'low' } {
  // Simplified seasonal estimates for major regions
  const isNorthernHemisphere = !['australia', 'brazil', 'argentina', 'south africa'].some((loc) =>
    location.toLowerCase().includes(loc),
  );

  // Month mapping (Northern Hemisphere)
  const monthMap = isNorthernHemisphere ? month : (month + 6) % 12; // Flip for Southern Hemisphere

  if (monthMap >= 11 || monthMap <= 2) {
    // Winter
    return { dewPoint: 25, humidity: 65, reliability: 'medium' };
  } else if (monthMap >= 3 && monthMap <= 5) {
    // Spring
    return { dewPoint: 45, humidity: 60, reliability: 'medium' };
  } else if (monthMap >= 6 && monthMap <= 8) {
    // Summer
    return { dewPoint: 65, humidity: 75, reliability: 'medium' };
  } else {
    // Fall
    return { dewPoint: 50, humidity: 70, reliability: 'medium' };
  }
}
