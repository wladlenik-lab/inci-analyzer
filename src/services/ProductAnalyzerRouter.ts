/**
 * Product Analyzer Router
 * 
 * Phase 2+ архитектура: выбирает специфичный анализатор по типу продукта.
 * Для serum использует SerumAnalyzer, для остальных — legacy analyzeProductLocally
 * пока не реализованы все специфичные анализаторы.
 */

import { Ingredient, UserProfile, Subcategory, AnalysisResult, UVFilterAnalysis, UVFilterInfo } from "../types";
import { IngredientDBEntry } from "../data/ingredientsDatabase";
import { analyzeSerum, SerumAnalysisInput, analyzeRetinol, RetinolAnalysisInput, analyzeExfoliant, ExfoliantAnalysisInput, analyzeSPF, SPFAnalysisInput, analyzeCleanser, CleanserAnalysisInput, analyzeEyeCream, EyeCreamAnalysisInput, analyzeToner, TonerAnalysisInput, analyzeFaceOil, FaceOilAnalysisInput, analyzeSpotTreatment, SpotTreatmentAnalysisInput, analyzeMask, MaskAnalysisInput, analyzeCream, CreamAnalysisInput, analyzeEssence, EssenceAnalysisInput, analyzeShampoo, ShampooAnalysisInput, analyzeConditioner, ConditionerAnalysisInput, analyzeHairMask, HairMaskAnalysisInput, analyzeHairOil, HairOilAnalysisInput, analyzeHairSerum, HairSerumAnalysisInput, analyzeLeaveIn, LeaveInAnalysisInput, analyzeScalpCare, ScalpCareAnalysisInput, analyzeHairSPF, HairSPFAnalysisInput, analyzeStyling, StylingAnalysisInput, analyzeScalpScrub, ScalpScrubAnalysisInput } from "./analyzers";
import { analyzeProductLocally } from "./localAnalysisService";
import { normalizeInci, extractConcentration } from "../utils/inciParser";
import { resolveIngredientsByNames } from "./ingredientDbService";
import { getCurrentWeatherData } from "./hair/weatherService";
import { buildHairPhase5Extras, isHairProductType } from "./hair";
import type { WeatherData } from "./hair/weatherService";
import { estimateConcentrationByPosition } from "./concentrationService";
import { checkPHConflicts } from "./phService";
import { determineProductArchetype } from "./productArchetypeService";
import { isCosingLoaded, loadCosingData } from "./cosingLoader";

const genId = () => Math.random().toString(36).substring(2, 15);

// Локальная копия cleanName
function cleanName(name: string): string {
  return name
    .replace(/\([^)]*\)/g, "")
    .replace(/\d+[\.,]?\d*\s*%/g, "")
    .replace(/\*$/, "")
    .trim()
    .toLowerCase();
}

interface AnalyzeProductInput {
  rawComposition: string;
  productType: Subcategory;
  profile: UserProfile;
}

/**
 * Основная функция анализа продукта с роутингом по типу
 * Phase 2+: для serum использует специфичный SerumAnalyzer,
 * для остальных — legacy систему с планом миграции
 */
export async function analyzeProductWithRouter(
  input: AnalyzeProductInput
): Promise<AnalysisResult> {
  const { rawComposition, productType, profile } = input;
  
  // Ensure COSING ingredient database is loaded before resolving
  if (!isCosingLoaded()) {
    await loadCosingData();
  }

  // Парсим состав
  const rawNames = normalizeInci(rawComposition);
  const totalCount = rawNames.length;
  const originalTokens = rawComposition
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);
  
  // Разрешаем ингредиенты
  const dbMap = await resolveIngredientsByNames(rawNames.map(cleanName));
  
  // Собираем объекты Ingredient
  const ingredients: Ingredient[] = rawNames.map((name, idx) => {
    const cleaned = cleanName(name);
    const entry = dbMap.get(cleaned) ?? null;
    const originalRaw = originalTokens[idx] ?? name;
    const checkRaw = originalRaw.toLowerCase();
    
    const isMarketing =
      checkRaw.includes("(trace)") ||
      checkRaw.includes("trace amount") ||
      /\b0\.0{2,}\d+%?\b/.test(name) ||
      entry?.typicalConcentration?.toLowerCase()?.includes("trace") ||
      entry?.category === "additive" ||
      (entry?.rating === "warning" && entry?.notes?.includes("Маркетинг"));
    
    return {
      name: entry?.name || name.trim(),
      russianName: name.trim(),
      rating: entry?.rating || "unknown",
      functions: entry?.functions || [],
      concentration: extractConcentration(originalTokens[idx] ?? name) || entry?.typicalConcentration || "",
      isMarketing,
      position: idx,
    };
  });

  // ═══════════════════════════════════════════════════════════════
  //  PHASE 4 IMPROVEMENTS (Concentration, pH, Archetype)
  // ═══════════════════════════════════════════════════════════════
  
  const estimatedConcentrations = estimateConcentrationByPosition(ingredients, totalCount);
  const phConflicts = checkPHConflicts(ingredients, dbMap);
  const archetype = determineProductArchetype(productType.title, ingredients, dbMap);
  
  // ═══════════════════════════════════════════════════════════════
  //  РОУТИНГ ПО ТИПУ ПРОДУКТА (Phase 2+ архитектура)
  // ═══════════════════════════════════════════════════════════════
  
  const typeId = productType.id.toLowerCase();

  // Получаем текущие погодные данные для dew point анализа (async)
  const weatherData = await getCurrentWeatherData();
  
  // Проверяем, есть ли специфичный анализатор для этого типа (Phase 3+ expands this list)
  const hasSpecializedAnalyzer = ['serum', 'retinol', 'exfoliant', 'spf', 'cleanser', 'eye_cream', 'toner', 'face_oil', 'spot_treatment', 'mask', 'cream', 'essence', 'ampoule', 'face-wash', 'moisturizer', 'shampoo', 'conditioner', 'hair_mask', 'hair_oil', 'hair_serum', 'leave_in', 'scalp_care', 'hair_spf', 'styling', 'scalp_scrub'].includes(typeId);
  
  if (hasSpecializedAnalyzer) {
    let detailedAnalysis: any;
    
    switch (typeId) {
      case 'serum': {
        const serumInput: SerumAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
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
      
      case 'essence':
      case 'ampoule': {
        const essenceInput: EssenceAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeEssence(essenceInput);
        break;
      }
      
      case 'face-wash': {
        const faceWashInput: CleanserAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeCleanser(faceWashInput);
        break;
      }
      
      case 'moisturizer': {
        const moisturizerInput: CreamAnalysisInput = {
          ingredients,
          dbMap,
          profile,
          productName: productType.title,
        };
        detailedAnalysis = analyzeCream(moisturizerInput);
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

    if (detailedAnalysis) {
      // Enrich with Phase 4 data
      detailedAnalysis.phConflicts = phConflicts;
      detailedAnalysis.archetype = archetype;
      detailedAnalysis.concentrationAnalysis = {
        detected: [], // Could be parsed from raw text if needed
        keyActives: estimatedConcentrations
          .filter(ec => {
            const db = dbMap.get(cleanName(ec.ingredient));
            return db?.category === 'active' && db.minEffectivePct !== null;
          })
          .map(ec => {
            const db = dbMap.get(cleanName(ec.ingredient))!;
            return {
              name: ec.ingredient,
              estimatedPct: ec.range,
              withinRange: ec.estimatedPct >= (db.minEffectivePct || 0),
            };
          })
      };

      // Add pH conflicts to redFlags if not already present
      phConflicts.forEach(conflict => {
        detailedAnalysis.redFlags.push({
          id: 'ph_conflict_' + genId(),
          type: 'warning',
          severity: conflict.severity,
          message: conflict.message,
          recommendation: 'Используйте эти ингредиенты в разное время суток или с перерывом в 20-30 минут.',
        });
      });

      return convertToLegacyResult(detailedAnalysis, ingredients, productType, rawComposition, dbMap, profile, weatherData ?? undefined);
    }
  }
  
  // Fallback: используем legacy систему для неподдержанных типов
  return analyzeProductLocally(
    rawComposition,
    productType.id,
    productType.title,
    profile
  );
}

/**
 * Конвертер: DetailedProductAnalysis → AnalysisResult (legacy format)
 * Необходим для обратной совместимости с UI до полной миграции
 */
function convertToLegacyResult(
  detailed: import("../types/productAnalysis").DetailedProductAnalysis,
  ingredients: Ingredient[],
  productType: Subcategory,
  rawComposition: string,
  dbMap?: Map<string, IngredientDBEntry>,
  profile?: UserProfile,
  weatherData?: WeatherData
): AnalysisResult {
  // Преобразуем dimensions в scales (propagate adaptive weight)
  const scales = detailed.dimensions.map(dim => ({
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
    id: "overall",
    name: "Общая оценка",
    score: Math.round(detailed.overallScore / 10),
    maxScore: 10,
    inverted: false,
    description: detailed.verdict.oneLiner,
    weight: 1.0,
  });

  const typeProfile = detailed.typeSpecificProfile as Record<string, unknown> | undefined;
  let proteinMoistureAnalysis: AnalysisResult['proteinMoistureAnalysis'];
  let curlCompatibility: AnalysisResult['curlCompatibility'];
  let hairPorosityMatch: AnalysisResult['hairPorosityMatch'];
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
      profile,
      weatherData,
      humectantNames,
    });
    phase5ExtraWarnings = phase5.extraWarnings;

    proteinMoistureAnalysis = {
      ...phase5.proteinMoisture,
      explanation: phase5.proteinMoistureExplanation,
      schedule: phase5.schedule,
    };

    if (phase5.curlCompatibility) {
      curlCompatibility = {
        userCurlType: phase5.curlCompatibility.userCurlType,
        compatibleTypes: phase5.curlCompatibility.compatibleTypes,
        score: phase5.curlCompatibility.score,
        warnings: phase5.curlCompatibility.warnings,
        recommendations: phase5.curlCompatibility.recommendations,
      };
    }

    const porosityFit = typeProfile?.porosityFit as
      | { low: number; medium: number; high: number }
      | undefined;
    if (porosityFit) {
      hairPorosityMatch = porosityFit;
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
          ? [weatherData.dewPointAnalysis.explanation]
          : [],
        source: weatherData.source === 'api' ? 'api' : 'seasonal_estimate',
      };
    }
  }

  // Формируем структурированный ИИ-вердикт (AI-Powered Bottom Line)
  let aiConclusion = detailed.verdict.detailedExplanation;
  if (!aiConclusion) {
    const topActives = ingredients.filter(i => i.isMarketing === false).slice(0, 3).map(i => i.name).join(', ');
    const criticalFlag = detailed.redFlags.find(f => f.severity === 'critical');
    
    if (detailed.overallScore > 80) {
      aiConclusion = `Отличный продукт на основе ${topActives}. Состав сбалансирован и не содержит агрессивных компонентов. Рекомендуем для вашего типа кожи.`;
    } else if (detailed.overallScore > 50) {
      aiConclusion = `Базовый продукт с ${topActives}. ${criticalFlag ? 'Обратите внимание на ' + criticalFlag.message + '.' : 'В целом безопасен, но не содержит высокой концентрации активов.'}`;
    } else {
      aiConclusion = `Продукт требует осторожности. Обнаружены критические нюансы: ${detailed.redFlags.map(f => f.message).slice(0, 2).join(' и ')}. Попробуйте поискать более мягкую альтернативу.`;
    }
  }

  // Формируем structuredReport
  const dbMatches = ingredients.map(i => dbMap?.get(cleanName(i.russianName ?? i.name)) || dbMap?.get(cleanName(i.name)) || null);

  const structuredReport = {
    flash_verdict: detailed.overallScore > 75 ? "Хороший продукт" : 
                    detailed.overallScore > 50 ? "Средний продукт" : "Требует внимания" as "Хороший продукт" | "Средний продукт" | "Требует внимания",
    findings: detailed.redFlags.map(flag => ({
      icon: (flag.severity === 'critical' ? '❌' : flag.severity === 'warning' ? '⚠️' : '💡') as "❌" | "⚠️" | "💡" | "✅",
      name: flag.message || '',
      note: flag.recommendation || '',
    })),
    skin_match: isHairProductType(productType.id) && hairPorosityMatch
      ? [
          {
            type: 'Низкая пористость',
            verdict: hairPorosityMatch.low >= 0 ? '✅ Подходит' : '⚠️ Осторожно',
            reason: 'Совместимость по пористости волос',
          },
          {
            type: 'Средняя пористость',
            verdict: hairPorosityMatch.medium >= 0 ? '✅ Подходит' : '⚠️ Осторожно',
            reason: 'Совместимость по пористости волос',
          },
          {
            type: 'Высокая пористость',
            verdict: hairPorosityMatch.high >= 0 ? '✅ Подходит' : '⚠️ Осторожно',
            reason: 'Совместимость по пористости волос',
          },
        ]
      : (!isHairProductType(productType.id) && dbMap)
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
    .filter(f => f.severity === 'critical' || f.severity === 'warning' || f.severity === 'medium')
    .map(f => f.message || '');

  if (phase5ExtraWarnings.length > 0) {
    warnings = [...warnings, ...new Set(phase5ExtraWarnings)];
  }
  
  // Собираем комедогенные ингредиенты из COSING базы
  const comedogenic: { name: string; rating: number; description: string }[] = [];
  if (dbMap) {
    for (const ing of ingredients) {
      const dbEntry = dbMap.get(cleanName(ing.name));
      if (dbEntry?.comedogenic !== null && dbEntry?.comedogenic !== undefined && dbEntry.comedogenic >= 2) {
        const riskText = dbEntry.comedogenic >= 4 ? "Высокий риск комедогенности"
          : dbEntry.comedogenic >= 3 ? "Умеренный риск комедогенности"
          : "Низкий риск комедогенности";
        comedogenic.push({
          name: ing.name,
          rating: dbEntry.comedogenic,
          description: riskText,
        });
      }
    }
  }
  
  return {
    id: crypto.randomUUID(),
    date: new Date().toISOString(),
    productType: productType.id,
    productTypeRu: productType.title,
    rawComposition,
    overallScore: Math.round(detailed.overallScore / 10), // 0-100 → 0-10
    algorithmVerdict: structuredReport.flash_verdict,
    ingredients,
    scales,
    comedogenic,
    warnings,
    conflicts: [], // Будет заполнено из detailed
    synergies: [],
    hasMarketingDoses: ingredients.some(i => i.isMarketing),
    marketingIngredients: ingredients.filter(i => i.isMarketing).map(i => i.name),
    marketingDoseCount: ingredients.filter(i => i.isMarketing).length,
    structuredReport,
    scoreBreakdown: scales.map(s => {
      // Determine impact by score: <4 negative, 4-6 mixed, >6 positive
      // Override for known conflicts
      const hasConflict = detailed.redFlags.some(f => f.id.includes('conflict') || f.id.includes('incompatible'));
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
    }),
    nextSteps: detailed.nextSteps,
    productProfile: {
      archetype: detailed.verdict.category,
      archetypeLabelRu: detailed.verdict.category,
      oneLiner: detailed.verdict.oneLiner,
      actions: [], // Заполняется из functions
      flags: detailed.redFlags.map(f => ({
        code: f.id.toUpperCase(),
        labelRu: f.message || '',
        tone: f.severity === 'critical' ? 'warning' : f.severity === 'warning' ? 'neutral' : 'positive',
      })),
      bestFor: detailed.verdict.bestFor,
      avoidIf: detailed.verdict.avoidIf,
      concentrationConfidence: 0.7,
    },
    weatherContext,
    proteinMoistureAnalysis,
    curlCompatibility,
    hairPorosityMatch,
    phConflicts: detailed.phConflicts,
    archetype: detailed.archetype,
    concentrationAnalysis: detailed.concentrationAnalysis,
    uvProtection: buildUVAnalysis(ingredients, dbMap),
  };
}

/**
 * Проверка доступности специфичного анализатора
 */
export function isSpecializedAnalyzerAvailable(productTypeId: string): boolean {
  const supportedTypes = [
    'cleanser', 'toner', 'serum', 'essence', 'ampoule', 'cream', 'eye_cream', 
    'mask', 'spf', 'face_oil', 'spot_treatment',
    'shampoo', 'conditioner', 'hair_mask', 'hair_oil', 'hair_serum', 
    'leave_in', 'scalp_care', 'hair_spf', 'styling', 'scalp_scrub'
  ];
  return supportedTypes.includes(productTypeId.toLowerCase());
}

/**
 * Получить статус миграции анализаторов
 */
export function getAnalyzerMigrationStatus(): {
  total: number;
  implemented: number;
  pending: string[];
  implementedList: string[];
} {
  const allTypes = [
    // Face
    'cleanser', 'toner', 'serum', 'essence', 'ampoule', 'cream', 
    'eye_cream', 'mask', 'spf', 'exfoliant', 'face_oil', 'retinol', 'spot_treatment',
    // Hair
    'shampoo', 'conditioner', 'hair_mask', 'hair_oil', 'hair_serum',
    'leave_in', 'scalp_care', 'hair_spf', 'styling', 'scalp_scrub'
  ];
  
  const implemented = ['serum', 'retinol', 'exfoliant', 'spf', 'cleanser', 'eye_cream', 'toner', 'face_oil', 'spot_treatment', 'mask', 'cream', 'essence', 'ampoule', 'face-wash', 'moisturizer', 'shampoo', 'conditioner', 'hair_mask', 'hair_oil', 'hair_serum', 'leave_in', 'scalp_care', 'hair_spf', 'styling', 'scalp_scrub'];
  
  return {
    total: allTypes.length,
    implemented: implemented.length,
    implementedList: implemented,
    pending: allTypes.filter(t => !implemented.includes(t)),
  };
}

/**
 * Helper: Build UVFilterAnalysis from ingredients + DB.
 * Scans for UV filter entries and constructs the analysis structure.
 */
function buildUVAnalysis(
  ingredients: Ingredient[],
  dbMap?: Map<string, IngredientDBEntry>,
): UVFilterAnalysis | undefined {
  if (!dbMap) return undefined;

  const filters: UVFilterInfo[] = [];
  const badFilters: string[] = [];
  let hasMineral = false;
  let hasChemical = false;

  for (const ing of ingredients) {
    const db = dbMap.get(cleanName(ing.name));
    if (!db || db.category !== 'uv_filter') continue;

    const gen = db.uvFilterGeneration ?? 2;
    const isMineral = db.name.toLowerCase().includes('zinc') || db.name.toLowerCase().includes('titanium');
    const filterType: 'mineral' | 'chemical' = isMineral ? 'mineral' : 'chemical';

    if (isMineral) hasMineral = true;
    else hasChemical = true;

    // Determine UVA/UVB coverage from filter generation and name
    const nameLower = db.name.toLowerCase();
    const isUVB = gen <= 1 || ['octinoxate', 'octisalate', 'octocrylene', 'homosalate', 'ensulizole'].some(n => nameLower.includes(n));
    const isUVA = gen >= 2 || ['avobenzone', 'zinc oxide', 'tinosorb', 'mexoryl', 'uva plus'].some(n => nameLower.includes(n));

    filters.push({
      name: db.name,
      generation: gen,
      type: filterType,
      uvb: isUVB || (isMineral && nameLower.includes('zinc')),
      uva: isUVA || (isMineral && nameLower.includes('zinc')),
      stable: gen >= 2 || isMineral,
      reefSafe: !['oxybenzone', 'octinoxate', 'octocrylene'].some(n => nameLower.includes(n)),
      endocrineRisk: ['oxybenzone', 'benzophenone-3', '4-methylbenzylidene camphor'].some(n => nameLower.includes(n)),
    });

    if (['oxybenzone', 'octinoxate'].some(n => nameLower.includes(n))) {
      badFilters.push(db.name);
    }
  }

  if (filters.length === 0) {
    return { hasUVFilters: false, filters: [], coverage: 'none', stability: 'stable', hasMineral: false, hasChemical: false, badFilters: [], summary: 'UV-фильтры не обнаружены' };
  }

  const hasUVB = filters.some(f => f.uvb);
  const hasUVA = filters.some(f => f.uva);
  const allMineral = filters.every(f => f.type === 'mineral');
  let coverage: UVFilterAnalysis['coverage'] = 'none';
  if (hasUVB && hasUVA) coverage = allMineral ? 'broad_spectrum_mineral' : 'broad_spectrum';
  else if (hasUVB) coverage = 'uvb_only';
  else if (hasUVA) coverage = 'uva_only';

  const unstableCount = filters.filter(f => !f.stable).length;
  const stability: UVFilterAnalysis['stability'] = unstableCount === 0 ? 'stable' : unstableCount === filters.length ? 'unstable' : 'mixed';

  const summary = `${filters.length} фильтр(ов): ${coverage === 'broad_spectrum' || coverage === 'broad_spectrum_mineral' ? 'широкий спектр' : coverage}. ${stability === 'stable' ? 'Фотостабильные' : 'Есть нестабильные'}.`;

  return { hasUVFilters: true, filters, coverage, stability, hasMineral, hasChemical, badFilters, summary };
}

/**
 * Helper: Calculate skin verdict based on DB weights
 */
function calculateSkinVerdict(
  dbMatches: (IngredientDBEntry | null)[],
  skinType: 'oily' | 'dry' | 'sensitive' | 'acne'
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
