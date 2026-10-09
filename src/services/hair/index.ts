/**
 * Hair Analysis Services — Phase 5 Professional Hair Care
 *
 * Экспортирует сервисы для профессионального анализа волос:
 * - Dew Point Analysis (точка росы и humectants)
 * - Protein/Moisture Balance (баланс протеин/увлажнение)
 *
 * Curl-type (2A-4C) из этого набора удалён: он строился на профиле пользователя,
 * а разбор не должен зависеть от анкеты.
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
  getProteinMoistureSchedule,
  HAIR_PRODUCT_TYPES,
  isHairProductType,
  detectHumectantNames,
  buildHairPhase5Extras,
  type ProteinMoistureResult,
  type HairPhase5Extras,
} from './curlAnalysisService';
