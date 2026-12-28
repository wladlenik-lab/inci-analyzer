/**
 * Product Analyzer Router
 *
 * Phase 2+ архитектура: выбирает специфичный анализатор по типу продукта.
 * Для serum использует SerumAnalyzer, для остальных — legacy analyzeProductLocally
 * пока не реализованы все специфичные анализаторы.
 */

import {
  buildComedogenicAnalysis,
  buildSkinTypeFitAnalysis,
  buildEndocrineAnalysis,
  buildFungalAcneAnalysis,
} from './unifiedAnalysis';
import { Ingredient, UserProfile, Subcategory, AnalysisResult, ProductAction } from '../types';
import type { ScoreAdjustment, ScorePart } from '../types';
import { collectAllergenNames } from './allergenSafety';
import { computeProductActions, sortActions } from './productActions';
import { buildUVAnalysis } from './uvAnalysis';
import { IngredientDBEntry } from '../data/ingredientsDatabase';
import {
  analyzeSerum,
  SerumAnalysisInput,
  analyzeRetinol,
  RetinolAnalysisInput,
  analyzeExfoliant,
  ExfoliantAnalysisInput,
  analyzeSPF,
  SPFAnalysisInput,
  analyzeCleanser,
  CleanserAnalysisInput,
  analyzeEyeCream,
  EyeCreamAnalysisInput,
  analyzeToner,
  TonerAnalysisInput,
  analyzeFaceOil,
  FaceOilAnalysisInput,
  analyzeSpotTreatment,
  SpotTreatmentAnalysisInput,
  analyzeMask,
  MaskAnalysisInput,
  analyzeCream,
  CreamAnalysisInput,
  analyzeEssence,
  EssenceAnalysisInput,
  analyzeShampoo,
  ShampooAnalysisInput,
  analyzeConditioner,
  ConditionerAnalysisInput,
  analyzeHairMask,
  HairMaskAnalysisInput,
  analyzeHairOil,
  HairOilAnalysisInput,
  analyzeHairSerum,
  HairSerumAnalysisInput,
  analyzeLeaveIn,
  LeaveInAnalysisInput,
  analyzeScalpCare,
  ScalpCareAnalysisInput,
  analyzeHairSPF,
  HairSPFAnalysisInput,
  analyzeStyling,
  StylingAnalysisInput,
  analyzeScalpScrub,
  ScalpScrubAnalysisInput,
} from './analyzers';
import { analyzeProductLocally, buildUnifiedSafetyScale } from './localAnalysisService';
import {
  normalizeInci,
  extractConcentration,
  splitInci,
  stripInciHeader,
} from '../utils/inciParser';
import { resolveIngredientsByNames } from './ingredientDbService';
import { getCurrentWeatherData } from './hair/weatherService';
import { buildHairPhase5Extras, isHairProductType, analyzeDewPoint } from './hair';
import type { WeatherData } from './hair/weatherService';
import { buildConcentrationAnalysis } from './concentrationService';
import { getProAnalysis } from './proAnalysisService';
import { reconcileClaim } from './claimReconciliation';
import { detectHighDoseWarnings } from './highDoseService';
import { checkPHConflicts } from './phService';
import { determineProductArchetype } from './productArchetypeService';
import { buildAnalysisConfidence } from './analysisConfidence';
import { isCosingLoaded, loadCosingData } from './cosingLoader';
import { normalizeIngredientFunctions } from '../data/ingestRegistry';
import {
  classifyIngredientRegulatoryTier,
  collectRegulatoryFindings,
  isHardHealthBanned,
} from '../data/regulatoryClassification';
import {
  applyEvidenceAwareScoreCalibration,
  getFlashVerdictForScore,
  getScoreExplanationForBand,
} from './scoring/calibration';
import { computeUniversalOverallScoreBreakdown } from './scoring/universalScore';
import { evaluateCategoryFit } from './scoring/categoryFit';
import { buildScoreParts, SCORE_ADJUSTMENT_LABELS } from './scoring/scoreParts';
import { applyClaimScoreCap } from './scoring/claimCap';
import { assembleProductProfile } from './productProfileAssembly';
import {
  applyProfileContextToAnalysis,
  buildProfileAnalysisContext,
  formulaScopedFlags,
  type ProfileAnalysisContext,
} from './profileContextAnalysis';
import type { DetailedProductAnalysis } from '../types/productAnalysis';

import { normalizeCategory, normalizeIngredientName as cleanName } from '../data/ingestRegistry';
import { classifyProductPregnancySafety } from './pregnancySafety';
import { useTranslation, Language } from '../i18n';

const genId = () => Math.random().toString(36).substring(2, 15);

/**
 * ENG-03: доля распознавания и отказ от числового балла. При распознавании
 * < 50% списка балл — гадание: ставим scoreWithheld, UI и нарратив обязаны
 * скрыть число и объяснить причину. Применяется к ОБЕИМ веткам роутера.
 */
function attachRecognition(result: AnalysisResult, language: Language = 'ru'): AnalysisResult {
  const total = result.ingredients.length;
  const recognized = result.ingredients.filter((i) => i.rating !== 'unknown').length;
  const rate = total > 0 ? recognized / total : 0;
  result.recognitionRate = rate;
  result.scoreWithheld = total > 0 && rate < 0.5;
  if (result.scoreWithheld) {
    const withheldVerdict =
      language === 'en'
        ? 'Not enough recognized ingredients to score'
        : 'Недостаточно распознанных ингредиентов для оценки';
    result.scoreExplanation =
      language === 'en'
        ? `Only ${recognized} of ${total} ingredients were recognized. The numeric score is withheld because it would be guesswork.`
        : `Распознано ${recognized} из ${total} компонентов. Числовой балл скрыт, потому что оценка была бы гаданием.`;
    result.algorithmVerdict = withheldVerdict;
    result.aiConclusion = result.scoreExplanation;
    if (result.structuredReport) {
      result.structuredReport.flash_verdict = withheldVerdict;
      result.structuredReport.conclusion = result.scoreExplanation;
    }
  }
  return result;
}

/** All product type IDs that belong to the hair family (for hair-aware scoring). */
const HAIR_PRODUCT_TYPES = new Set([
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
]);

function getFormulaAxisLabel(category: string): string {
  switch (category) {
    case 'active_backbone':
      return 'активное ядро';
    case 'support_system':
      return 'система поддержки';
    case 'tolerance':
      return 'переносимость';
    case 'delivery':
      return 'система доставки';
    default:
      return 'архитектура формулы';
  }
}

function getCoverageLabel(label: string | undefined): string {
  switch (label) {
    case 'strong':
      return 'сильным';
    case 'moderate':
      return 'умеренным';
    case 'limited':
      return 'ограниченным';
    case 'minimal':
      return 'минимальным';
    default:
      return 'неполным';
  }
}

/**
 * Ось, которая ОПРЕДЕЛЯЕТ тип средства, не должна тонуть в увлажнителях:
 * у SPF фильтры стоят в хвосте списка (Moroccanoil, Bumble), у точечного
 * средства салициловая кислота проигрывает глицерину по позиционному весу.
 * Подъём применяется к итоговым actions во всех ветках возврата: у pads
 * специализированного анализатора нет, и ранний legacy-возврат иначе терял
 * «Отшелушивание» пэда с бетаин-салицилатом.
 */
const TYPE_DEFINING_ACTION: Partial<
  Record<string, { axis: ProductAction['axis']; filters?: number }>
> = {
  spf: { axis: 'sun_protection', filters: 2 },
  hair_spf: { axis: 'sun_protection', filters: 2 },
  spot_treatment: { axis: 'anti_acne' },
  exfoliant: { axis: 'exfoliation' },
  retinol: { axis: 'anti_aging' },
  pads: { axis: 'exfoliation' },
};

function applyDefiningAxisBoost(
  profile: AnalysisResult['productProfile'],
  typeId: string,
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): void {
  if (!profile) return;
  const defining = TYPE_DEFINING_ACTION[typeId];
  if (!defining) return;
  const uv = buildUVAnalysis(ingredients, dbMap);
  const hasEnoughFilters = !defining.filters || (uv?.filters?.length ?? 0) >= defining.filters;
  if (!hasEnoughFilters) return;
  const action = profile.actions.find((item) => item.axis === defining.axis);
  if (!action) return;
  action.weight = Math.max(action.weight ?? 0, defining.filters ? 6 : 5.5);
  action.strength = 2;
  profile.actions = sortActions(profile.actions);
}

interface AnalyzeProductInput {
  rawComposition: string;
  productType: Subcategory;
  profile: UserProfile;
  /**
   * Опциональный профильный контекст (pregnancy / strictMode /
   * allergies / sensitivity). Без него поведение полностью идентично старому —
   * специализированные анализаторы получают только profile, как и раньше.
   */
  profileContext?: ProfileAnalysisContext;
  /**
   * Название средства с этикетки. Нужно НЕ для заголовка, а для фактов:
   * бренд пишет дозировку именно там — «Niacinamide 10% + Zinc 1%», «Retinol
   * 0.3%». Без него оценка держится только на позиции в INCI и может
   * утверждать «22.5%» про заявленные 10%.
   */
  productName?: string;
}

/**
 * Основная функция анализа продукта с роутингом по типу
 * Phase 2+: для serum использует специфичный SerumAnalyzer,
 * для остальных — legacy систему с планом миграции
 */
export async function analyzeProductWithRouter(
  input: AnalyzeProductInput,
): Promise<AnalysisResult> {
  const { rawComposition, productType, profile, profileContext, productName } = input;

  // Ensure COSING ingredient database is loaded before resolving
  if (!isCosingLoaded()) {
    await loadCosingData();
  }

  // Парсим состав
  const rawNames = normalizeInci(rawComposition);
  // ВАЖНО: используем тот же «умный» сплит, что и normalizeInci (понимает
  // «30,000 ppm», «1,2-Hexanediol», скобки), чтобы индексы rawNames и
  // originalTokens совпадали 1:1 для extractConcentration / isMarketing.
  // Ф4: фильтруем originalTokens тем же предикатом, что и normalizeInci
  // (выбрасываем токены, чья нормализованная форма ≤ 2 символов, напр. «(Aqua)» → «»),
  // иначе индексы rawNames и originalTokens рассинхронизируются.
  const originalTokens = splitInci(stripInciHeader(rawComposition).replace(/[•·]+/g, ',')).filter(
    (token) => cleanName(token).length > 2,
  );

  // Разрешаем ингредиенты
  const dbMap = await resolveIngredientsByNames(rawNames.map(cleanName));

  // Собираем объекты Ingredient
  const ingredients: Ingredient[] = rawNames.map((name, idx) => {
    const cleaned = cleanName(name);
    const entry = dbMap.get(cleaned) ?? null;
    const originalRaw = originalTokens[idx] ?? name;
    const checkRaw = originalRaw.toLowerCase();

    // «Маркетинговая доза» = следовое количество ради красивой этикетки, а не
    // факт «это вспомогательный ингредиент». Раньше сюда попадали все
    // category==='additive', из-за чего вода и загустители получали красный
    // бейдж «маркетинг». Оставлены только реальные сигналы следа.
    const isMarketing =
      checkRaw.includes('(trace)') ||
      checkRaw.includes('trace amount') ||
      /\b0\.0{2,}\d+%?\b/.test(name) ||
      entry?.typicalConcentration?.toLowerCase()?.includes('trace') ||
      (entry?.rating === 'warning' && entry?.notes?.includes('Маркетинг'));

    const regCls = classifyIngredientRegulatoryTier(entry, name);
    return {
      name: entry?.name || name.trim(),
      russianName: name.trim(),
      rating: entry?.rating || 'unknown',
      // Запрет по Annex II (Tier 1: острый риск для здоровья). Региональные
      // баны (Tier 2) и REACH-экология (Tier 3) хранятся через regulatoryTier.
      prohibited: isHardHealthBanned(entry, name),
      regulatoryTier: regCls?.tier,
      functions: normalizeIngredientFunctions(entry?.functions || []),
      // Keep only product-declared concentrations here.
      // Typical DB ranges are knowledge metadata, not evidence from this formula.
      // ENG-13: fallback на typicalConcentration удалён вместе с legacy-веткой —
      // он просачивался в разбор как «заявленная брендом» доза.
      concentration: extractConcentration(originalTokens[idx] ?? name) || '',
      isMarketing,
      position: idx,
    };
  });

  // ═══════════════════════════════════════════════════════════════
  //  PHASE 4 IMPROVEMENTS (Concentration, pH, Archetype)
  // ═══════════════════════════════════════════════════════════════

  const phConflicts = checkPHConflicts(ingredients, dbMap);
  const archetype = determineProductArchetype(
    productType.id,
    ingredients,
    dbMap,
    cleanName,
    productType.title,
  );
  const concentrationAnalysis = buildConcentrationAnalysis(
    ingredients,
    originalTokens,
    dbMap,
    cleanName,
    productType.id,
    productName,
  );

  // ═══════════════════════════════════════════════════════════════
  //  РОУТИНГ ПО ТИПУ ПРОДУКТА (Phase 2+ архитектура)
  // ═══════════════════════════════════════════════════════════════

  const typeId = normalizeCategory(productType.id);

  // Погодные данные (dew point) нужны только для волосяных категорий — для
  // лицевых средств не блокируем разбор и переключение категории геолокацией/API.
  const weatherData = isHairProductType(typeId) ? await getCurrentWeatherData() : null;

  // Профильный контекст (беременность / аллергии / чувствительность).
  // Нейтральный профиль (sensitivity: 'low', skinType: 'normal', pregnancy: false)
  // сохраняет детерминированный базовый балл; при активных рисках (high
  // sensitivity / sensitive skinType / pregnancy) применяются R3-пороги и капы.
  const effectiveProfileContext =
    profileContext ??
    (profile.pregnancy || profile.sensitivity === 'high' || profile.skinType === 'sensitive'
      ? buildProfileAnalysisContext(profile)
      : undefined);

  // Проверяем, есть ли специфичный анализатор для этого типа (Phase 3+ expands this list)
  const hasSpecializedAnalyzer = [
    'serum',
    'retinol',
    'exfoliant',
    'spf',
    'cleanser',
    'eye_cream',
    'toner',
    'face_oil',
    'spot_treatment',
    'mask',
    'cream',
    'essence',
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
  ].includes(typeId);

  if (hasSpecializedAnalyzer) {
    let detailedAnalysis: DetailedProductAnalysis | null = null;

    switch (typeId) {
      case 'serum': {
        const serumInput: SerumAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
          concentrationAnalysis,
        };
        detailedAnalysis = analyzeSerum(serumInput);
        break;
      }

      case 'retinol': {
        const retinolInput: RetinolAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeRetinol(retinolInput);
        break;
      }

      case 'exfoliant': {
        const exfoliantInput: ExfoliantAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
          concentrationAnalysis,
        };
        detailedAnalysis = analyzeExfoliant(exfoliantInput);
        break;
      }

      case 'spf': {
        const spfInput: SPFAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeSPF(spfInput);
        break;
      }

      case 'cleanser': {
        const cleanserInput: CleanserAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeCleanser(cleanserInput);
        break;
      }

      case 'eye_cream': {
        const eyeCreamInput: EyeCreamAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeEyeCream(eyeCreamInput);
        break;
      }

      case 'pads':
      case 'toner': {
        const tonerInput: TonerAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeToner(tonerInput);
        break;
      }

      case 'face_oil': {
        const faceOilInput: FaceOilAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeFaceOil(faceOilInput);
        break;
      }

      case 'spot_treatment': {
        const spotTreatmentInput: SpotTreatmentAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeSpotTreatment(spotTreatmentInput);
        break;
      }

      case 'mask': {
        const maskInput: MaskAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeMask(maskInput);
        break;
      }

      case 'cream': {
        const creamInput: CreamAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeCream(creamInput);
        break;
      }

      case 'essence': {
        const essenceInput: EssenceAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeEssence(essenceInput);
        break;
      }

      // ═══════════════════════════════════════════════════════════════
      //  HAIR CARE ANALYZERS — Phase 4
      // ═══════════════════════════════════════════════════════════════

      case 'shampoo': {
        const shampooInput: ShampooAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeShampoo(shampooInput);
        break;
      }

      case 'conditioner': {
        const conditionerInput: ConditionerAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
          weatherData: weatherData || undefined,
        };
        detailedAnalysis = analyzeConditioner(conditionerInput);
        break;
      }

      case 'hair_mask': {
        const hairMaskInput: HairMaskAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeHairMask(hairMaskInput);
        break;
      }

      case 'hair_oil': {
        const hairOilInput: HairOilAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeHairOil(hairOilInput);
        break;
      }

      case 'hair_serum': {
        const hairSerumInput: HairSerumAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeHairSerum(hairSerumInput);
        break;
      }

      case 'leave_in': {
        const leaveInInput: LeaveInAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
          weatherData: weatherData || undefined,
        };
        detailedAnalysis = analyzeLeaveIn(leaveInInput);
        break;
      }

      case 'scalp_care': {
        const scalpCareInput: ScalpCareAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeScalpCare(scalpCareInput);
        break;
      }

      case 'hair_spf': {
        const hairSpfInput: HairSPFAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeHairSPF(hairSpfInput);
        break;
      }

      case 'styling': {
        const stylingInput: StylingAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeStyling(stylingInput);
        break;
      }

      case 'scalp_scrub': {
        const scalpScrubInput: ScalpScrubAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeScalpScrub(scalpScrubInput);
        break;
      }
    }

    if (!detailedAnalysis) {
      throw new Error(`Specialized analyzer not configured for type: ${typeId}`);
    }

    // ═══════════════════════════════════════════════════════════════
    //  УНИФИКАЦИЯ СКОРИНГА (Блок 2): один INCI → один балл.
    //  Типоспецифичные dimension-баллы остаются информационными
    //  (scoreBreakdown/scales/warnings/keyFindings не трогаются),
    //  а overallScore считается единым типонезависимым скорером —
    //  одинаково для legacy-ветки и для режима с profileContext.
    // ═══════════════════════════════════════════════════════════════

    // Determine product family for hair-aware scoring
    const productFamily = HAIR_PRODUCT_TYPES.has(typeId) ? ('hair' as const) : ('face' as const);

    const universal = computeUniversalOverallScoreBreakdown(ingredients, dbMap, {
      declaredConcentrations: originalTokens.map((token) => extractConcentration(token) || null),
      activeSignals: concentrationAnalysis.activeSignals,
      productFamily,
      productType: typeId,
    });
    detailedAnalysis.overallScore = universal.score;

    // Потолки внутри универсального скорера (prohibited / regional / carcinogen / restricted)
    // и подрезка до 95 — отдельные шаги в разборе балла.
    const partsSum = Object.values(universal.parts).reduce((a, b) => a + b, 0);
    const hardCapDelta = universal.score - partsSum;
    const hardCapLabelKey = universal.notes.includes('prohibited ingredient cap')
      ? SCORE_ADJUSTMENT_LABELS.prohibitedCap
      : universal.notes.includes('carcinogen cap')
        ? SCORE_ADJUSTMENT_LABELS.carcinogenCap
        : universal.notes.includes('regional eu ban cap')
          ? SCORE_ADJUSTMENT_LABELS.regionalBanCap
          : universal.notes.some((n) => n.startsWith('restricted'))
            ? SCORE_ADJUSTMENT_LABELS.restrictedCap
            : SCORE_ADJUSTMENT_LABELS.ceiling;
    const traceAdjustments: ScoreAdjustment[] = [];
    if (hardCapDelta !== 0)
      traceAdjustments.push({ id: 'hardCap', labelKey: hardCapLabelKey, delta: hardCapDelta });

    // v2: категорийные safety-капы (SPF/retinol/exfoliant/…) применяются поверх
    // универсального балла — иначе после унификации они молча терялись.
    const scoreBeforeTypeCap = detailedAnalysis.overallScore;
    if (detailedAnalysis.safetyCap != null && detailedAnalysis.safetyCap < 100) {
      detailedAnalysis.overallScore = Math.min(
        detailedAnalysis.overallScore,
        detailedAnalysis.safetyCap,
      );
    }
    const typeCapDelta = detailedAnalysis.overallScore - scoreBeforeTypeCap;
    if (typeCapDelta !== 0)
      traceAdjustments.push({
        id: 'typeSafetyCap',
        labelKey: SCORE_ADJUSTMENT_LABELS.typeSafetyCap,
        delta: typeCapDelta,
      });

    // Category-Fit Gate: проверка функционального соответствия выбранной категории
    // (например, SPF без УФ-фильтров → ≤15/100, ретинол без ретиноидов → ≤25/100).
    const categoryFit = evaluateCategoryFit(typeId, ingredients, dbMap, {
      rawComposition,
      productName,
    });
    detailedAnalysis.categoryFit = categoryFit;
    const scoreBeforeFitCap = detailedAnalysis.overallScore;
    if (categoryFit.scoreCap < 100) {
      detailedAnalysis.overallScore = Math.min(detailedAnalysis.overallScore, categoryFit.scoreCap);
    }
    const fitCapDelta = detailedAnalysis.overallScore - scoreBeforeFitCap;
    if (fitCapDelta !== 0) {
      traceAdjustments.push({
        id: 'categoryFitCap',
        labelKey: SCORE_ADJUSTMENT_LABELS.categoryFitCap,
        delta: fitCapDelta,
      });
    }

    detailedAnalysis.scoreTrace = { parts: universal.parts, adjustments: traceAdjustments };

    if (detailedAnalysis) {
      // Enrich with Phase 4 data
      detailedAnalysis.phConflicts = phConflicts;
      detailedAnalysis.archetype = archetype;
      detailedAnalysis.concentrationAnalysis = concentrationAnalysis;

      // Add unified analyses
      detailedAnalysis.comedogenicAnalysis = buildComedogenicAnalysis(ingredients, dbMap);
      detailedAnalysis.skinTypeFit = buildSkinTypeFitAnalysis(ingredients, dbMap);
      detailedAnalysis.endocrine = buildEndocrineAnalysis(ingredients, dbMap);
      detailedAnalysis.fungalAcne = buildFungalAcneAnalysis(ingredients, dbMap);

      // Add pH conflicts to redFlags if not already present
      phConflicts.forEach((conflict) => {
        detailedAnalysis.redFlags.push({
          id: 'ph_conflict_' + genId(),
          type: 'warning',
          severity: conflict.severity,
          message: conflict.message,
          // ENG-07: совет «разнести на 20–30 минут» внутри одного флакона —
          // абсурд. Честно говорим о формуляторном компромиссе pH.
          recommendation:
            'В одной формуле pH выдерживается под один класс активов: эффективность другого может быть ниже заявленной. Это нюанс формулы, а не повод разносить нанесение по времени.',
        });
      });

      // Профильный контекст (беременность / аллергии / чувствительность)
      const contextOutcome = effectiveProfileContext
        ? applyProfileContextToAnalysis(detailedAnalysis, effectiveProfileContext, {
            ingredients,
            dbMap,
            cleanNameFn: cleanName,
            productType: typeId,
            productName,
          })
        : undefined;

      const legacyResult = convertToLegacyResult(
        detailedAnalysis,
        ingredients,
        productType,
        rawComposition,
        dbMap,
        profile,
        weatherData ?? undefined,
      );

      // Ф3а: классифицируем беременность ВСЕГДА — без флага чип не должен
      // показывать глухое «Нет данных». Штрафы/redFlags остаются условными
      // от context.pregnancy внутри applyProfileContextToAnalysis.
      const pregnancyOutcome =
        contextOutcome?.pregnancy ?? classifyProductPregnancySafety(ingredients, dbMap, cleanName);
      legacyResult.pregnancySafety = pregnancyOutcome.status;
      legacyResult.pregnancyUnsafeIngredients = pregnancyOutcome.unsafe;
      legacyResult.pregnancyUnknownIngredients = pregnancyOutcome.unknown;
      legacyResult.pregnancyCautionIngredients = pregnancyOutcome.caution;

      // Заявленное назначение считается здесь же: до этого claimCheck
      // пересобирался только в narrative, и балл не знал, что обещание не
      // подтверждено. Имя присваиваем до расчёта — из него берётся цель.
      legacyResult.productName = productName;
      legacyResult.claimCheck = reconcileClaim(legacyResult, dbMap) ?? undefined;
      if (applyClaimScoreCap(legacyResult)) {
        legacyResult.algorithmVerdict = getFlashVerdictForScore(legacyResult.overallScore * 10);
        legacyResult.scoreBreakdown = legacyResult.scoreBreakdown?.map((item) =>
          item.id === 'overall'
            ? { ...item, score: legacyResult.overallScore, impact: 'mixed' as const }
            : item,
        );
      }

      if (dbMap) {
        applyDefiningAxisBoost(legacyResult.productProfile, productType.id, ingredients, dbMap);
      }
      return attachRecognition(legacyResult, profile.language);
    }
  }

  // Fallback: используем legacy систему для неподдержанных типов
  const fallbackProfile: UserProfile = profileContext
    ? {
        ...profile,
        pregnancy: profileContext.pregnancy ?? false,
        strictMode: profileContext.strictMode ?? false,
        allergies: profileContext.allergies ?? [],
        sensitivity: profileContext.sensitivity ?? 'low',
        skinType: profileContext.skinType ?? 'normal',
        language: profileContext.language ?? profile.language,
      }
    : profile;
  const legacyResult = await analyzeProductLocally(
    rawComposition,
    productType.id,
    productType.title,
    fallbackProfile,
    productName,
    effectiveProfileContext,
  );
  // Тот же потолок, что и в специализированной ветке: иначе неизвестный тип
  // сохранял бы «отлично» при неподтверждённом обещании.
  legacyResult.productName = productName;
  legacyResult.claimCheck = reconcileClaim(legacyResult) ?? undefined;
  if (applyClaimScoreCap(legacyResult)) {
    legacyResult.algorithmVerdict = getFlashVerdictForScore(legacyResult.overallScore * 10);
    legacyResult.scoreBreakdown = legacyResult.scoreBreakdown?.map((item) =>
      item.id === 'overall'
        ? { ...item, score: legacyResult.overallScore, impact: 'mixed' as const }
        : item,
    );
  }
  if (dbMap) {
    applyDefiningAxisBoost(legacyResult.productProfile, productType.id, ingredients, dbMap);
  }
  // Реестр pH считается до роутинга, но в legacy-ветку он не доезжал: у типа без
  // специализированного анализатора (pads) конфликт аскорбиновой кислоты и
  // гиалуроновой просто исчезал из результата (аудит 25.10.2026, Round Lab pad).
  legacyResult.phConflicts = phConflicts;
  return attachRecognition(legacyResult, profile.language);
}

/**
 * Вердикт «кому подойдёт» по совместимости формулы с типом волос (-1..+1).
 * Формулировка обезличена: это свойство состава, а не вывод из профиля.
 */
function hairFitVerdict(fit: number | undefined): string {
  if (fit == null) return 'ℹ️ Нет данных';
  if (fit >= 1) return '✅ Подходит';
  if (fit > 0) return '✅ Скорее подходит';
  if (fit === 0) return '➖ Нейтрально';
  return '⚠️ Осторожно';
}

/**
 * Конвертер: DetailedProductAnalysis → AnalysisResult (legacy format)
 * Необходим для обратной совместимости с UI до полной миграции
 */
function convertToLegacyResult(
  detailed: import('../types/productAnalysis').DetailedProductAnalysis,
  ingredients: Ingredient[],
  productType: Subcategory,
  rawComposition: string,
  dbMap?: Map<string, IngredientDBEntry>,
  profile?: UserProfile,
  weatherData?: WeatherData,
): AnalysisResult {
  // ENG-13: мёртвая ветка isLegacyMode удалена. Production (apiClient) всегда
  // передаёт profileContext, а goldenDataset тестировал неиспользуемый legacy-
  // путь, где typicalConcentration просачивалась как declared_by_brand.
  // Теперь единственный путь — evidence-aware, как в production.
  const legacyFlashVerdict = getFlashVerdictForScore(detailed.overallScore);
  // Преобразуем dimensions в scales (propagate adaptive weight)
  const scales = detailed.dimensions.map((dim) => ({
    id: dim.id,
    name: dim.name,
    score: Math.round(dim.score / 10), // 0-100 → 0-10
    maxScore: 10,
    inverted: false,
    description: dim.description,
    weight: dim.weight,
  }));

  // Добавляем общий scale
  scales.push({
    id: 'overall',
    name: 'Общая оценка',
    score: Math.round(detailed.overallScore / 10),
    maxScore: 10,
    inverted: false,
    description: detailed.verdict.oneLiner,
    weight: 1.0,
  });

  // Единая шкала безопасности: типизированные анализаторы дают только свои
  // dimensions, и сравнение средств показывало «Безопасность: Нет данных» на
  // свежих разборах (бета-аудит 11.12.2026). Кладём её ОТДЕЛЬНЫМ сервисным
  // полем, а не в scales: scales — это взвешенные измерения манифеста
  // (инвариант «сумма весов = 1»), и сервисная метрика их не разбавляет.
  const formulaSafety = buildUnifiedSafetyScale(
    ingredients,
    ingredients.map((i) => dbMap?.get(i.name.toLowerCase()) ?? null),
  );

  const typeProfile = detailed.typeSpecificProfile as Record<string, unknown> | undefined;
  let proteinMoistureAnalysis: AnalysisResult['proteinMoistureAnalysis'];
  let hairTypeFit: AnalysisResult['hairTypeFit'];
  let weatherContext: AnalysisResult['weatherContext'];

  const existingHumectant = typeProfile?.humectantAnalysis as
    | { weatherContext?: AnalysisResult['weatherContext']; humectantsFound?: string[] }
    | undefined;

  if (existingHumectant?.weatherContext) {
    weatherContext = {
      ...existingHumectant.weatherContext,
      source: weatherData?.source === 'api' ? 'api' : 'seasonal_estimate',
    };
  }

  let phase5ExtraWarnings: string[] = [];

  if (isHairProductType(productType.id) && dbMap && profile) {
    const humectantNames = existingHumectant?.humectantsFound as string[] | undefined;
    const phase5 = buildHairPhase5Extras({
      ingredients,
      dbMap,
      weatherData,
      humectantNames,
      language: profile.language === 'en' ? 'en' : 'ru',
    });
    phase5ExtraWarnings = phase5.extraWarnings;

    proteinMoistureAnalysis = {
      ...phase5.proteinMoisture,
      explanation: phase5.proteinMoistureExplanation,
      schedule: phase5.schedule,
    };

    // Совместимость с типами волос — свойство формулы (-1..+1 по каждому типу).
    // Пористость и «ваш завиток» сюда не возвращаются: первое убрано из продукта,
    // второе бралось из профиля и выглядело как персональный вывод без анкеты.
    const fit = typeProfile?.hairTypeFit as AnalysisResult['hairTypeFit'] | undefined;
    if (fit && typeof fit.straight === 'number') {
      hairTypeFit = fit;
    }

    if (!weatherContext && phase5.humectantAnalysis.weatherContext) {
      weatherContext = {
        ...phase5.humectantAnalysis.weatherContext,
        source: weatherData?.source === 'api' ? 'api' : 'seasonal_estimate',
      };
    } else if (!weatherContext && weatherData) {
      weatherContext = {
        tempF: weatherData.tempF,
        humidity: weatherData.humidity,
        dewPoint: weatherData.dewPoint,
        category: weatherData.dewPointAnalysis.category,
        warnings: [],
        recommendations: weatherData.dewPointAnalysis.explanation
          ? [
              analyzeDewPoint(
                weatherData.tempF,
                weatherData.humidity,
                undefined,
                profile.language === 'en' ? 'en' : 'ru',
              ).explanation,
            ]
          : [],
        source: weatherData.source === 'api' ? 'api' : 'seasonal_estimate',
      };
    }
  }

  // Формируем структурированный ИИ-вердикт (AI-Powered Bottom Line)
  let aiConclusion = detailed.verdict.detailedExplanation;
  if (!aiConclusion) {
    const topActives = ingredients
      .filter((i) => i.isMarketing === false)
      .slice(0, 3)
      .map((i) => i.name)
      .join(', ');
    // Вывод про саму формулу: safety-советы профиля (беременность/аллергены)
    // здесь не участвуют — они остаются в предупреждениях и чипах.
    const formulaFlags = formulaScopedFlags(detailed.redFlags);
    const criticalFlag = formulaFlags.find((f) => f.severity === 'critical');

    if (detailed.overallScore > 80) {
      aiConclusion = `Состав выглядит сильным: в формуле заметны ${topActives}. По текущим данным продукт выглядит хорошо собранным, но итог зависит от реальных концентраций и индивидуальной реакции кожи.`;
    } else if (detailed.overallScore > 50) {
      aiConclusion = `Базовый продукт с ${topActives}. ${criticalFlag ? 'Есть фактор риска: ' + criticalFlag.message + '.' : 'Состав выглядит рабочим, но без явных признаков особенно высокой эффективности.'}`;
    } else {
      aiConclusion = `Продукт требует осторожности. Обнаружены заметные нюансы: ${formulaFlags
        .map((f) => f.message)
        .slice(0, 2)
        .join(
          ' и ',
        )}. Оценка основана на составе и может быть ограниченно надежной при неполных данных о концентрациях.`;
    }
  }

  // Формируем structuredReport
  const dbMatches = ingredients.map(
    (i) => dbMap?.get(cleanName(i.russianName ?? i.name)) || dbMap?.get(cleanName(i.name)) || null,
  );

  const structuredReport = {
    flash_verdict: legacyFlashVerdict,
    findings: detailed.redFlags.map((flag) => ({
      icon: (flag.severity === 'critical' ? '❌' : flag.severity === 'warning' ? '⚠️' : '💡') as
        | '❌'
        | '⚠️'
        | '💡'
        | '✅',
      name: flag.message || '',
      note: flag.recommendation || '',
    })),
    skin_match: isHairProductType(productType.id)
      ? hairTypeFit
        ? [
            {
              type: 'Прямые волосы',
              verdict: hairFitVerdict(hairTypeFit.straight),
              reason: 'Вес базы и риск утяжеления по составу',
            },
            {
              type: 'Волнистые волосы',
              verdict: hairFitVerdict(hairTypeFit.wavy),
              reason: 'Вес базы и slip-эффект по составу',
            },
            {
              type: 'Кудрявые волосы',
              verdict: hairFitVerdict(hairTypeFit.curly),
              reason: 'Питание и увлажнение по составу',
            },
            {
              type: 'Спиральные волосы',
              verdict: hairFitVerdict(hairTypeFit.coily),
              reason: 'Плотность базы и удержание влаги по составу',
            },
          ]
        : []
      : !isHairProductType(productType.id) && dbMap
        ? [
            {
              type: 'Жирная кожа',
              verdict: calculateSkinVerdict(dbMatches, 'oily'),
              reason: 'Анализ компонентов для жирной кожи',
            },
            {
              type: 'Сухая кожа',
              verdict: calculateSkinVerdict(dbMatches, 'dry'),
              reason: 'Анализ компонентов для сухой кожи',
            },
            {
              type: 'Чувствительная кожа',
              verdict: calculateSkinVerdict(dbMatches, 'sensitive'),
              reason: 'Анализ компонентов для чувствительной кожи',
            },
          ]
        : [],
    conclusion: aiConclusion,
  };

  let warnings = detailed.redFlags
    .filter((f) => f.severity === 'critical' || f.severity === 'warning' || f.severity === 'medium')
    .map((f) => f.message || '');

  if (phase5ExtraWarnings.length > 0) {
    warnings = [...warnings, ...new Set(phase5ExtraWarnings)];
  }

  // Аромат-аллергены из обязательного к декларации в ЕС списка. Специализированные
  // анализаторы их не выдавали (и не выдают до сих пор), поэтому без этого
  // факта секция «На что обратить внимание» печатала «формула чистая» на
  // средстве с Linalool и Limonene в составе.
  const allergens = collectAllergenNames(dbMatches);

  /**
   * 4-уровневая регуляторная разбивка:
   *   - `prohibited`: только Tier 1 (`banned_health` — острые запреты Annex II)
   *   - `regionalBanned`: Tier 2 (региональные / устаревшие баны ЕС и OTC-активы)
   *   - `ecoRestricted`: Tier 3 (REACH PBT/vPvB экология: Cyclomethicone, D5, D6)
   */
  const { prohibited, regionalBanned, ecoRestricted } = collectRegulatoryFindings(
    ingredients,
    dbMatches,
  );

  // Собираем комедогенные ингредиенты из COSING базы
  const comedogenic: { name: string; rating: number; description: string }[] = [];
  if (dbMap) {
    for (const ing of ingredients) {
      const dbEntry = dbMap.get(cleanName(ing.name));
      if (
        dbEntry?.comedogenic !== null &&
        dbEntry?.comedogenic !== undefined &&
        dbEntry.comedogenic >= 2
      ) {
        const riskText =
          dbEntry.comedogenic >= 4
            ? 'Высокий риск комедогенности'
            : dbEntry.comedogenic >= 3
              ? 'Умеренный риск комедогенности'
              : 'Низкий риск комедогенности';
        comedogenic.push({
          name: ing.name,
          rating: dbEntry.comedogenic,
          description: riskText,
        });
      }
    }
  }

  // Build weighted product actions via the shared single-source-of-truth helper
  // (fixes the previous barrier_repair / uv_protection key mismatch).
  const computedActions: ProductAction[] = !dbMap
    ? []
    : computeProductActions(
        ingredients,
        dbMap,
        cleanName,
        isHairProductType(productType.id),
        detailed.concentrationAnalysis?.activeSignals,
      );

  // Calculate product-level comedogenic index and risk for compatibility
  let comedogenicIndex: number = 0;
  let comedogenicRisk: 'none' | 'low' | 'moderate' | 'high' | 'very_high' = 'none';
  if (detailed.comedogenicAnalysis) {
    comedogenicIndex = detailed.comedogenicAnalysis.productIndex;
    comedogenicRisk = detailed.comedogenicAnalysis.riskLevel;
  } else if (dbMap) {
    // Fallback to legacy calculation
    let totalWeight = 0;
    let maxWeight = 0;
    for (const ing of ingredients.slice(0, 10)) {
      const db = dbMap.get(cleanName(ing.name));
      // Пропускаем null И 0 (в т.ч. class_inferred 0 у пептидов): ноль не должен
      // размывать знаменатель индекса. Согласовано с calculateProductComedogenicIndex.
      if (!db || db.comedogenic === null || db.comedogenic === undefined || db.comedogenic === 0)
        continue;
      const positionWeight = ing.position < 3 ? 3 : ing.position < 6 ? 2 : 1;
      totalWeight += db.comedogenic * positionWeight;
      maxWeight += 5 * positionWeight;
    }
    comedogenicIndex = maxWeight > 0 ? Math.round((totalWeight / maxWeight) * 5 * 10) / 10 : 0;
    if (comedogenicIndex <= 1) comedogenicRisk = 'none';
    else if (comedogenicIndex <= 2) comedogenicRisk = 'low';
    else if (comedogenicIndex <= 3) comedogenicRisk = 'moderate';
    else if (comedogenicIndex <= 4) comedogenicRisk = 'high';
    else comedogenicRisk = 'very_high';
  }

  const analysisConfidence = buildAnalysisConfidence(
    ingredients,
    dbMap ?? new Map<string, IngredientDBEntry>(),
    detailed.concentrationAnalysis,
  );

  const calibratedScore = applyEvidenceAwareScoreCalibration(
    detailed.overallScore,
    analysisConfidence,
    productType.id,
  );
  const finalTenPointScore = Math.max(0, Math.min(10, Math.round(calibratedScore.score / 10)));
  structuredReport.flash_verdict = getFlashVerdictForScore(calibratedScore.score);

  // Calculate score explanation
  const badCount = ingredients.filter((i) => i.rating === 'bad').length;
  const goodCount = ingredients.filter((i) => i.rating === 'good').length;
  const validScore = finalTenPointScore;
  // eslint-disable-next-line react-hooks/rules-of-hooks -- useTranslation is a pure translator factory here, not a real React hook
  const { t: translateText } = useTranslation((profile?.language ?? 'ru') as Language);
  // Ф9: короткая одноцелевая формула с declared-концентрацией и сильным
  // доминирующим аксисом — не «плохая», а целенаправленное рабочее средство
  // (та же логика, что в legacy-ветке localAnalysisService).
  const dominantAction = computedActions[0];
  const isFocusedWorkingFormula =
    (detailed.concentrationAnalysis?.activeSignals ?? []).some(
      (signal) => signal.source === 'declared_by_brand',
    ) && (dominantAction?.weight ?? 0) >= 2;
  let scoreExplanation: string;
  if (prohibited.length > 0) {
    const names = [...new Set(prohibited)].join(', ');
    scoreExplanation =
      profile?.language === 'en'
        ? `EU Annex II prohibited ingredient(s) detected: ${names}. Do not use this product.`
        : `В составе найдены вещества, запрещённые в ЕС (Annex II): ${names}. Не используйте средство.`;
  } else if (detailed.categoryFit?.status === 'mismatch') {
    scoreExplanation =
      profile?.language === 'en'
        ? detailed.categoryFit.explanationEn
        : detailed.categoryFit.explanationRu;
  } else if (isFocusedWorkingFormula && validScore < 5 && dominantAction?.labelRu) {
    scoreExplanation = translateText('scoreExplanation.workingFormulaForGoal', {
      goal: dominantAction.labelRu,
    });
  } else {
    scoreExplanation = getScoreExplanationForBand(validScore, 'ten_point');
    if (validScore >= 8) {
      scoreExplanation += ` В составе ${goodCount} полезных компонентов, но финальный эффект все равно зависит от реальных концентраций и переносимости.`;
    } else if (validScore >= 4) {
      scoreExplanation += ` Сейчас видно ${badCount} проблемных или спорных моментов, которые ограничивают итоговую оценку.`;
    } else {
      scoreExplanation += ` Формула выглядит рискованной: проблемных компонентов найдено ${badCount}.`;
    }
  }
  if (calibratedScore?.note) {
    scoreExplanation += ` ${calibratedScore.note}`;
  }

  const overallBreakdownItem = {
    id: 'overall',
    title: 'Общая оценка',
    score: validScore,
    impact: validScore >= 7 ? 'positive' : validScore >= 4 ? 'mixed' : 'negative',
    summary: scoreExplanation,
    weight: 1,
  } as const;

  // Разбор итогового числа: строки складываются в validScore. Потолок по
  // уровню доказательности — последний шаг цепочки, его тоже показываем.
  let scoreParts: ScorePart[] | undefined;
  if (detailed.scoreTrace) {
    const adjustments: ScoreAdjustment[] = [...detailed.scoreTrace.adjustments];
    const evidenceDelta = calibratedScore ? calibratedScore.score - detailed.overallScore : 0;
    if (Math.round(evidenceDelta) !== 0)
      adjustments.push({
        id: 'evidence',
        labelKey: SCORE_ADJUSTMENT_LABELS.evidence,
        delta: evidenceDelta,
      });
    scoreParts = buildScoreParts(detailed.scoreTrace.parts, adjustments, validScore);
  }

  const dimensionBreakdownItems = scales.map((s) => {
    const hasConflict = detailed.redFlags.some(
      (f) => f.id.includes('conflict') || f.id.includes('incompatible'),
    );
    let impact: 'positive' | 'mixed' | 'negative';
    if (s.id === 'actives_compatibility' && hasConflict) {
      impact = 'negative';
    } else if (s.score < 4) {
      impact = 'negative';
    } else if (s.score < 7) {
      impact = 'mixed';
    } else {
      impact = 'positive';
    }

    return {
      id: s.id,
      title: s.name,
      score: s.score,
      impact,
      summary: s.description,
      weight: s.weight,
    };
  });

  const result: AnalysisResult = {
    id: crypto.randomUUID(),
    date: new Date().toISOString(),
    productType: productType.id,
    productTypeRu: productType.title,
    rawComposition,
    overallScore: finalTenPointScore, // 0-100 → 0-10
    algorithmVerdict: getFlashVerdictForScore(calibratedScore.score),
    ingredients,
    scales,
    safetyScale: formulaSafety,
    comedogenic,
    warnings,
    conflicts: [], // Будет заполнено из detailed
    synergies: [],
    hasMarketingDoses: ingredients.some((i) => i.isMarketing),
    marketingIngredients: ingredients.filter((i) => i.isMarketing).map((i) => i.name),
    marketingDoseCount: ingredients.filter((i) => i.isMarketing).length,
    structuredReport,
    scoreBreakdown: [overallBreakdownItem, ...dimensionBreakdownItems],
    scoreParts,
    nextSteps: detailed.nextSteps,
    productProfile: {
      archetype: detailed.verdict.category,
      archetypeLabelRu: detailed.verdict.category,
      oneLiner: detailed.verdict.oneLiner,
      actions: computedActions,
      flags: detailed.redFlags.map((f) => ({
        code: f.id.toUpperCase(),
        labelRu: f.message || '',
        tone:
          f.severity === 'critical' ? 'warning' : f.severity === 'warning' ? 'neutral' : 'positive',
      })),
      bestFor: detailed.verdict.bestFor,
      avoidIf: detailed.verdict.avoidIf,
      concentrationConfidence: detailed.concentrationAnalysis?.confidenceScore ?? 0,
    },
    weatherContext,
    proteinMoistureAnalysis,
    hairTypeFit,
    phConflicts: detailed.phConflicts,
    archetype: detailed.archetype,
    concentrationAnalysis: detailed.concentrationAnalysis,
    uvProtection: buildUVAnalysis(ingredients, dbMap),
    comedogenicAnalysis: detailed.comedogenicAnalysis,
    skinTypeFit: detailed.skinTypeFit,
    endocrine: detailed.endocrine,
    fungalAcne: detailed.fungalAcne,
    analysisConfidence,
    comedogenicIndex,
    comedogenicRisk,
    scoreExplanation,
    allergens,
    prohibited,
    regionalBanned,
    ecoRestricted,
    categoryFit: detailed.categoryFit,
  };

  // WHY: главный экспертный вывод должен объяснять рейтинг тем же evidence-core,
  // что уже питает PRO-разбор, иначе экран результата и PRO-карточки начинают
  // рассказывать разные истории об одной и той же формуле.
  const proAnalysis = getProAnalysis(result);
  const coverage = proAnalysis.activeCoverage;
  const strongestAxis = [...proAnalysis.formulaQuality].sort(
    (left, right) => right.score - left.score,
  )[0];
  const weakestAxis = [...proAnalysis.formulaQuality].sort(
    (left, right) => left.score - right.score,
  )[0];
  const weakSignals = proAnalysis.weakSignals.slice(0, 2).map((item) => item.ingredient);
  const proNarrativeParts: string[] = [];

  if (coverage) {
    proNarrativeParts.push(
      `Покрытие активов выглядит ${getCoverageLabel(coverage.coverageLabel)}: ${coverage.summary.toLowerCase()} (${coverage.coverageScore}/100).`,
    );
    if (coverage.gaps[0]) {
      proNarrativeParts.push(
        `Именно это сейчас сильнее всего ограничивает рейтинг по уверенности: ${coverage.gaps[0]}`,
      );
    }
  }

  if (strongestAxis) {
    const strongestIngredients = strongestAxis.ingredients.slice(0, 2).join(', ');
    proNarrativeParts.push(
      `Сильная сторона формулы — ${getFormulaAxisLabel(strongestAxis.category)}: ${strongestAxis.comment}${strongestIngredients ? ` Ключевые опоры: ${strongestIngredients}.` : ''}`,
    );
  }

  if (weakestAxis && weakestAxis.score <= 6) {
    const weakestIngredients = weakestAxis.ingredients.slice(0, 2).join(', ');
    proNarrativeParts.push(
      `Слабее всего выглядит ${getFormulaAxisLabel(weakestAxis.category)}: ${weakestAxis.comment}${weakestIngredients ? ` Сейчас этот слой в основном держится на ${weakestIngredients}.` : ''}`,
    );
  }

  if (weakSignals.length > 0) {
    proNarrativeParts.push(`Слабые, но потенциально полезные сигналы: ${weakSignals.join(', ')}.`);
  }

  if (proNarrativeParts.length > 0) {
    const existingStructuredReport = result.structuredReport ?? {
      flash_verdict: getFlashVerdictForScore(
        calibratedScore ? calibratedScore.score : detailed.overallScore,
      ),
      findings: [],
      skin_match: [],
      conclusion: '',
    };
    result.structuredReport = {
      ...existingStructuredReport,
      conclusion:
        `${existingStructuredReport.conclusion || aiConclusion} ${proNarrativeParts.join(' ')}`.trim(),
    };
  }

  if (result.productProfile && dbMap) {
    result.productProfile = assembleProductProfile({
      fallbackProfile: result.productProfile,
      ingredients,
      dbMap,
      isHairProduct: isHairProductType(productType.id),
      activeSignals: detailed.concentrationAnalysis?.activeSignals,
      activeCoverage: proAnalysis.activeCoverage,
      suitability: proAnalysis.suitability,
      preferFallbackOneLiner: true,
      language: profile?.language,
    });

    // Финальная сборка пересчитала actions — поднимаем определяющую ось здесь.
    if (dbMap) applyDefiningAxisBoost(result.productProfile, productType.id, ingredients, dbMap);
  }

  // Сверка «заявлено vs фактически» + предупреждения о высоких дозах.
  // Считаем ПОСЛЕ assembleProductProfile, т.к. он пересобирает productProfile.actions,
  // а reconcileClaim опирается именно на финальные оси и их вкладчиков.
  result.claimCheck = reconcileClaim(result, dbMap) ?? undefined;
  result.doseWarnings = detectHighDoseWarnings(result);

  return result;
}

/**
 * Helper: Calculate skin verdict based on DB weights
 */
function calculateSkinVerdict(
  dbMatches: (IngredientDBEntry | null)[],
  skinType: 'oily' | 'dry' | 'sensitive' | 'acne',
): string {
  let score = 0;
  let count = 0;

  for (const db of dbMatches) {
    if (db && db.skinTypeFit && db.skinTypeFit[skinType]) {
      score += db.skinTypeFit[skinType];
      count++;
    }
  }

  if (count === 0) return '💡 Нейтрально';
  const avg = score / count;

  if (avg >= 0.5) return '✅ Подходит';
  if (avg <= -0.5) return '❌ Не рекомендуется';
  if (avg < 0) return '⚠️ С осторожностью';
  return '💡 Нейтрально';
}
