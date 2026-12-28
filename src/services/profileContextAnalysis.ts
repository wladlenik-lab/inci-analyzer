/**
 * Profile Context Application
 *
 * WHY: ProductAnalyzerRouter исторически игнорировал profile.pregnancy /
 * allergies — флаги профиля не влияли на 22 специализированных анализатора.
 * Этот модуль — единственная точка применения профильного контекста в
 * router-пайплайне.
 *
 * Правила:
 * - применяется ТОЛЬКО когда контекст явно передан (опциональный параметр
 *   роутера); без контекста вывод идентичен старому;
 * - беременность дополняет, а не дублирует: если анализатор уже сам поднял
 *   pregnancy-флаг, центральный флаг НЕ добавляется, чтобы не удваивать
 *   предупреждение;
 * - ЭТОТ МОДУЛЬ НЕ ТРОГАЕТ БАЛЛ. Разбор объективен: pregnancy/strictMode/
 *   allergies/sensitivity могут добавить предупреждение, но не могут снизить
 *   или поднять overallScore — иначе один и тот же INCI получал бы разную
 *   оценку для разных анкет и при разборе «для чужого средства». Статус
 *   беременности продукта и так считается ВСЕГДА (роутер), поэтому чип
 *   «Стоп-лист» виден и без включённого флага.
 */

import type { ActiveEvidenceSignal, Ingredient, ScoreAdjustment, UserProfile } from '../types';
import type { DetailedProductAnalysis } from '../types/productAnalysis';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import { normalizeCategory, normalizeIngredientName } from '../data/ingestRegistry';
import { classifyProductPregnancySafety } from './pregnancySafety';
import { isPregnancySafeOverride } from './retinoids';
import { getCategoryConfig } from './narrative/categoryConfig';
import { detectRetinoidSystem } from './scoring/functionalGroups';
import { SCORE_ADJUSTMENT_LABELS } from './scoring/scoreParts';
import { declaredFromProductName, parseDeclaredConcentration } from '../utils/inciParser';
import { getTranslator } from '../i18n';

export interface ProfileAnalysisContext {
  pregnancy?: boolean;
  /** На балл не влияет; сохраняется как часть среза профиля. */
  strictMode?: boolean;
  allergies?: string[];
  sensitivity?: UserProfile['sensitivity'];
  skinType?: UserProfile['skinType'];
  /** Язык для пользовательских строк redFlags (дефолт 'ru') */
  language?: 'ru' | 'en';
}

export type PregnancyClassification = ReturnType<typeof classifyProductPregnancySafety>;

/**
 * Собирает контекст анализа из профиля пользователя (единый источник — store).
 */
export function buildProfileAnalysisContext(
  profile: Pick<
    UserProfile,
    'pregnancy' | 'strictMode' | 'allergies' | 'sensitivity' | 'skinType' | 'language'
  >,
): ProfileAnalysisContext {
  return {
    pregnancy: profile.pregnancy,
    strictMode: profile.strictMode,
    allergies: profile.allergies,
    sensitivity: profile.sensitivity,
    skinType: profile.skinType,
    language: profile.language,
  };
}

const PREGNANCY_FLAG_PATTERN = /pregnan|беремен/i;

/**
 * Флаги, порождённые ОТМЕТКАМИ профиля (беременность/аллергены), а не свойствами
 * формулы. Они обязаны остаться в предупреждениях, но не имеют права менять
 * классификацию состава: иначе одна и та же сыворотка становится
 * «Проблемной формулой» только для беременной читательницы.
 */
const PROFILE_SCOPED_FLAG_PATTERN = /pregnan|беремен|allergen|аллерген/i;

export function isProfileScopedFlag(flag: { id?: string }): boolean {
  return PROFILE_SCOPED_FLAG_PATTERN.test(flag.id ?? '');
}

/** Копия списка без профильных safety-флагов — для классификации самой формулы. */
export function formulaScopedFlags<T extends { id?: string }>(flags: T[]): T[] {
  return flags.filter((flag) => !isProfileScopedFlag(flag));
}

interface ApplyProfileContextOptions {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  cleanNameFn: (name: string) => string;
  productType?: string;
  productName?: string;
}

interface ApplyProfileContextOutcome {
  pregnancy?: PregnancyClassification;
  sensitiveConflict?: boolean;
}

const SENSITIVE_STRONG_BHA_RE =
  /\b(?:salicylic acid|betaine salicylate|capryloyl salicylic acid)\b/i;
const SENSITIVE_STRONG_AHA_RE = /\b(?:glycolic acid|lactic acid|mandelic acid)\b/i;
const SENSITIVE_DRYING_ALCOHOL_RE =
  /\b(?:alcohol denat\.?|denatured alcohol|sd alcohol\s*\d*[a-z]?|ethanol|isopropyl alcohol)\b|^alcohol$/i;
const SENSITIVE_FATTY_ALCOHOL_EXCLUSION_RE =
  /\b(?:cetearyl|cetyl|stearyl|behenyl|myristyl|arachidyl|lauryl|oleyl|batyl|benzyl|phenethyl|cinnamyl|anisyl)\s+alcohol\b/i;

/**
 * R3: определяет реальные риски раздражения в несмываемых средствах для
 * чувствительной кожи (сильные BHA/AHA, ретиноиды, ранний подсушивающий спирт).
 */
export function detectSensitiveSkinIrritantConflict(
  ingredients: readonly Ingredient[],
  productType?: string,
  productName?: string,
  activeSignals?: readonly ActiveEvidenceSignal[],
): { hasConflict: boolean; triggers: string[] } {
  const canonicalType = normalizeCategory(productType || 'other');
  const catConfig = getCategoryConfig(canonicalType);
  if (catConfig.surface !== 'skin' || catConfig.rinseOff) {
    return { hasConflict: false, triggers: [] };
  }

  const triggers: string[] = [];
  const seen = new Set<string>();
  const addTrigger = (name: string) => {
    const key = normalizeIngredientName(name);
    if (!key || seen.has(key)) return;
    seen.add(key);
    triggers.push(name);
  };

  const retinoid = detectRetinoidSystem(ingredients as Ingredient[]);
  for (const name of retinoid.trueRetinoids) {
    addTrigger(name);
  }

  ingredients.forEach((ing, index) => {
    const norm = normalizeIngredientName(ing.name);
    if (!norm) return;

    if (SENSITIVE_STRONG_BHA_RE.test(norm)) {
      const bhaAliasPctMatch = productName?.match(
        /\b(\d+(?:[.,]\d+)?)\s*%\s*bha\b|\bbha\s*(\d+(?:[.,]\d+)?)\s*%/i,
      );
      const bhaAliasPct = bhaAliasPctMatch
        ? Number.parseFloat((bhaAliasPctMatch[1] ?? bhaAliasPctMatch[2]).replace(',', '.'))
        : null;
      const declaredPct =
        parseDeclaredConcentration(ing.concentration || '') ??
        (productName ? declaredFromProductName(productName, ing.name) : null) ??
        (bhaAliasPct !== null && Number.isFinite(bhaAliasPct) ? bhaAliasPct : null);
      const signalPct = activeSignals?.find(
        (s) => normalizeIngredientName(s.name) === norm,
      )?.estimatedPctValue;
      const pct = declaredPct ?? signalPct ?? null;
      if (index <= 4 || canonicalType === 'exfoliant' || (pct !== null && pct >= 2)) {
        addTrigger(ing.name);
      }
      return;
    }

    if (SENSITIVE_STRONG_AHA_RE.test(norm) && index <= 4) {
      addTrigger(ing.name);
      return;
    }

    if (
      index <= 4 &&
      !SENSITIVE_FATTY_ALCOHOL_EXCLUSION_RE.test(norm) &&
      SENSITIVE_DRYING_ALCOHOL_RE.test(norm)
    ) {
      addTrigger(ing.name);
    }
  });

  return { hasConflict: triggers.length > 0, triggers };
}

export interface ProfileScoreAdjustmentResult {
  score: number;
  adjustments: ScoreAdjustment[];
  pregnancy?: PregnancyClassification;
  sensitiveConflict: boolean;
}

/**
 * R3: корректировка балла (0-100) для активных профилей риска:
 * - высокая чувствительность / чувствительная кожа + несмываемый сильный
 *   эксфолиант / ретиноид / ранний спирт -> штраф -20 (и кап ≤ 64, не «Подходит»);
 * - беременность + статус !== 'safe' -> кап ≤ 70 для caution и ≤ 40 для unsafe.
 * Нейтральные профили (sensitivity: 'low', pregnancy: false) не затрагиваются.
 */
export function applyProfileScoreAdjustments(params: {
  score: number;
  context: ProfileAnalysisContext;
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  cleanNameFn: (name: string) => string;
  productType?: string;
  productName?: string;
  activeSignals?: readonly ActiveEvidenceSignal[];
  existingPregnancy?: PregnancyClassification;
}): ProfileScoreAdjustmentResult {
  let score = params.score;
  const adjustments: ScoreAdjustment[] = [];

  const isSensitiveProfile =
    params.context.sensitivity === 'high' || params.context.skinType === 'sensitive';
  const sensitiveCheck = detectSensitiveSkinIrritantConflict(
    params.ingredients,
    params.productType,
    params.productName,
    params.activeSignals,
  );
  const sensitiveConflict = isSensitiveProfile && sensitiveCheck.hasConflict;

  if (sensitiveConflict) {
    let nextScore = Math.max(0, score - 20);
    if (nextScore > 54) nextScore = 54;
    const delta = Math.round(nextScore - score);
    if (delta !== 0) {
      score = nextScore;
      adjustments.push({
        id: 'sensitivityRisk',
        labelKey: SCORE_ADJUSTMENT_LABELS.typeSafetyCap,
        delta,
      });
    }
  }

  let pregnancy = params.existingPregnancy;
  if (params.context.pregnancy) {
    pregnancy =
      pregnancy ??
      classifyProductPregnancySafety(params.ingredients, params.dbMap, params.cleanNameFn);
    if (pregnancy.status === 'unsafe' && score > 40) {
      const delta = Math.round(40 - score);
      score = 40;
      adjustments.push({
        id: 'pregnancyUnsafeCap',
        labelKey: SCORE_ADJUSTMENT_LABELS.restrictedCap,
        delta,
      });
    } else if (pregnancy.caution.some((name) => !isPregnancySafeOverride(name)) && score > 70) {
      const delta = Math.round(70 - score);
      score = 70;
      adjustments.push({
        id: 'pregnancyCautionCap',
        labelKey: SCORE_ADJUSTMENT_LABELS.restrictedCap,
        delta,
      });
    }
  }

  return { score, adjustments, pregnancy, sensitiveConflict };
}

/**
 * Применяет профильный контекст к результату специализированного анализатора:
 * добавляет предупреждения (redFlags) и применяет R3-корректировку балла для
 * активных профилей риска (high sensitivity / sensitive skinType / pregnancy).
 */
export function applyProfileContextToAnalysis(
  detailed: DetailedProductAnalysis,
  context: ProfileAnalysisContext,
  options: ApplyProfileContextOptions,
): ApplyProfileContextOutcome {
  const outcome: ApplyProfileContextOutcome = {};
  const { t } = getTranslator(context.language === 'en' ? 'en' : 'ru');

  // ═══════════════════════════════════════════════════════════════
  //  1. Беременность — центральная классификация для ВСЕХ типов
  // ═══════════════════════════════════════════════════════════════
  if (context.pregnancy) {
    const pregnancy = classifyProductPregnancySafety(
      options.ingredients,
      options.dbMap,
      options.cleanNameFn,
    );
    outcome.pregnancy = pregnancy;

    // Не дублируем: часть анализаторов уже сама поднимает pregnancy-флаг.
    const analyzerAlreadyHandlesPregnancy = detailed.redFlags.some(
      (flag) =>
        PREGNANCY_FLAG_PATTERN.test(flag.id) || PREGNANCY_FLAG_PATTERN.test(flag.message ?? ''),
    );

    if (!analyzerAlreadyHandlesPregnancy) {
      if (pregnancy.status === 'unsafe') {
        detailed.redFlags.push({
          id: 'pregnancy_unsafe',
          type: 'warning',
          severity: 'critical',
          message: t('analysis.context.pregnancyUnsafe', {
            ingredients: pregnancy.unsafe.slice(0, 5).join(', '),
          }),
          recommendation: t('analysis.context.pregnancyUnsafeRecommendation'),
        });
      } else if (pregnancy.status === 'unknown') {
        detailed.redFlags.push({
          id: 'pregnancy_unknown',
          type: 'warning',
          severity: 'warning',
          message: t('analysis.context.pregnancyUnknown', {
            ingredients: pregnancy.unknown.slice(0, 5).join(', '),
          }),
          recommendation: t('analysis.context.pregnancyUnknownRecommendation'),
        });
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════
  //  2. Аллергии — предупреждения без штрафов (паритет с legacy warnings)
  // ═══════════════════════════════════════════════════════════════
  if (context.allergies && context.allergies.length > 0) {
    const allergyTerms = context.allergies
      .map((allergy) => allergy.trim().toLowerCase())
      .filter((allergy) => allergy.length > 1);

    if (allergyTerms.length > 0) {
      const matched = options.ingredients.filter((ingredient) => {
        const lowered = ingredient.name.toLowerCase();
        return allergyTerms.some((allergy) => lowered.includes(allergy));
      });

      for (const ingredient of matched) {
        const alreadyFlagged = detailed.redFlags.some(
          (flag) => flag.id === 'allergen_match' && flag.ingredient === ingredient.name,
        );
        if (alreadyFlagged) continue;
        detailed.redFlags.push({
          id: 'allergen_match',
          type: 'warning',
          severity: 'warning',
          ingredient: ingredient.name,
          message: t('analysis.context.allergenMatch', { ingredient: ingredient.name }),
          recommendation: t('analysis.context.allergenRecommendation'),
        });
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════
  //  3. R3: штраф за риск раздражения при высокой чувствительности + беременность-кап
  // ═══════════════════════════════════════════════════════════════
  const scoreOutcome = applyProfileScoreAdjustments({
    score: detailed.overallScore,
    context,
    ingredients: options.ingredients,
    dbMap: options.dbMap,
    cleanNameFn: options.cleanNameFn,
    productType: options.productType ?? detailed.productType,
    productName: options.productName,
    activeSignals: detailed.concentrationAnalysis?.activeSignals,
    existingPregnancy: outcome.pregnancy,
  });
  detailed.overallScore = scoreOutcome.score;
  outcome.sensitiveConflict = scoreOutcome.sensitiveConflict;
  if (scoreOutcome.adjustments.length > 0 && detailed.scoreTrace) {
    detailed.scoreTrace.adjustments.push(...scoreOutcome.adjustments);
  }

  return outcome;
}
