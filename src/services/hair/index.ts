/**
 * Hair Analysis Services — Phase 5 Professional Hair Care
 * 
 * Экспортирует все сервисы для профессионального анализа волос:
 * - Dew Point Analysis (точка росы и humectants)
 * - Curl Type Analysis (типы кудрей 2A-4C)
 * - Protein/Moisture Balance (баланс протеин/увлажнение)
 */

export {
  calculateDewPoint,
  analyzeDewPoint,
  checkProductWeatherCompatibility,
  getSeasonalDewPointEstimate,
  type DewPointAnalysis,
} from './dewPointService';

export {
  getCurrentWeatherData,
  getSeasonalWeatherSync,
  getUvIndex,
  estimateSeasonalUvIndex,
  clearWeatherCache,
  type WeatherData,
} from './weatherService';

export {
  analyzeProteinMoistureBalance,
  analyzeCurlTypeCompatibility,
  getProteinMoistureSchedule,
  HAIR_PRODUCT_TYPES,
  isHairProductType,
  detectHumectantNames,
  resolveCurlType,
  buildHairPhase5Extras,
  type CurlType,
  type CurlTypeAnalysis,
  type ProteinMoistureResult,
  type HairPhase5Extras,
} from './curlAnalysisService';

