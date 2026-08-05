/**
 * Profile Context Application
 *
 * WHY: ProductAnalyzerRouter исторически игнорировал profile.pregnancy /
 * profile.analysisFocus / profile.strictMode — флаги профиля не влияли на
 * 22 специализированных анализатора. Этот модуль — единственная точка
 * применения профильного контекста в router-пайплайне.
 *
 * Правила:
 * - применяется ТОЛЬКО когда контекст явно передан (опциональный параметр
 *   роутера); без контекста вывод идентичен старому;
 * - беременность дополняет, а не дублирует: если анализатор уже сам поднял
 *   pregnancy-флаг (например ExfoliantAnalyzer.bha_pregnancy), центральный
 *   штраф и флаг НЕ добавляются, чтобы не задваивать penalty;
 * - analysisFocus переносит взвешивание из legacy localAnalysisService.
 */

import type { Ingredient, UserProfile } from '../types';
import type { DetailedProductAnalysis } from '../types/productAnalysis';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import { classifyProductPregnancySafety } from './pregnancySafety';
import { getProAnalysis } from './proAnalysisService';
import { useTranslation } from '../i18n';

export interface ProfileAnalysisContext {
  pregnancy?: boolean;
  analysisFocus?: UserProfile['analysisFocus'];
  strictMode?: boolean;
  allergies?: string[];
  sensitivity?: UserProfile['sensitivity'];
  /** Язык для пользовательских строк redFlags (дефолт 'ru') */
  language?: 'ru' | 'en';
}

export type PregnancyClassification = ReturnType<typeof classifyProductPregnancySafety>;

/**
 * Собирает контекст анализа из профиля пользователя (единый источник — store).
 */
export function buildProfileAnalysisContext(
  profile: Pick<UserProfile, 'pregnancy' | 'analysisFocus' | 'strictMode' | 'allergies' | 'sensitivity' | 'language'>,
): ProfileAnalysisContext {
  return {
    pregnancy: profile.pregnancy,
    analysisFocus: profile.analysisFocus,
    strictMode: profile.strictMode,
    allergies: profile.allergies,
    sensitivity: profile.sensitivity,
    language: profile.language,
  };
}

const PREGNANCY_FLAG_PATTERN = /pregnan|беремен/i;

function clampScore(score: number): number {
  return Math.max(0, Math.min(100, score));
}

interface ApplyProfileContextOptions {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  cleanNameFn: (name: string) => string;
  productTypeId: string;
  concentrationAnalysis?: DetailedProductAnalysis['concentrationAnalysis'];
}

interface ApplyProfileContextOutcome {
  pregnancy?: PregnancyClassification;
}

/**
 * Применяет профильный контекст к результату специализированного анализатора
 * (мутирует detailed.overallScore / detailed.redFlags ДО калибровки scores).
 *
 * Возвращает pregnancy-классификацию, чтобы роутер мог пробросить её в
 * итоговый AnalysisResult (pregnancySafety / pregnancyUnsafeIngredients /
 * pregnancyUnknownIngredients).
 */
export function applyProfileContextToAnalysis(
  detailed: DetailedProductAnalysis,
  context: ProfileAnalysisContext,
  options: ApplyProfileContextOptions,
): ApplyProfileContextOutcome {
  const outcome: ApplyProfileContextOutcome = {};
  const { t } = useTranslation(context.language === 'en' ? 'en' : 'ru');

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

    // Не дублируем: часть анализаторов уже сама учитывает беременность
    // (например ExfoliantAnalyzer добавляет bha_pregnancy). В этом случае
    // специализированный анализатор уже учёл риск в своей оценке.
    const analyzerAlreadyHandlesPregnancy = detailed.redFlags.some(
      (flag) =>
        PREGNANCY_FLAG_PATTERN.test(flag.id) ||
        PREGNANCY_FLAG_PATTERN.test(flag.message ?? ''),
    );

    if (!analyzerAlreadyHandlesPregnancy) {
      // strictMode ужесточает оценку безопасности (аналог legacy: чем строже
      // режим, тем консервативнее трактуем риски).
      if (pregnancy.status === 'unsafe') {
        const penalty = context.strictMode ? 30 : 20;
        detailed.overallScore = clampScore(detailed.overallScore - penalty);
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
        const penalty = context.strictMode ? 10 : 5;
        detailed.overallScore = clampScore(detailed.overallScore - penalty);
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
  //  2. analysisFocus — взвешивание из legacy localAnalysisService (~L1025)
  // ═══════════════════════════════════════════════════════════════
  if (context.analysisFocus && context.analysisFocus !== 'balanced') {
    const proAnalysis = getProAnalysis({
      id: 'temp',
      productType: options.productTypeId,
      ingredients: options.ingredients,
      concentrationAnalysis: options.concentrationAnalysis,
    });

    let focusAdjustment = 0;
    const focus = context.analysisFocus;

    if (focus === 'anti-age' && proAnalysis.activeCoverage != null) {
      const antiAgeSignals = proAnalysis.activeProfiles.filter(
        (item) => item.effect.includes('антивозраст') || item.effect.includes('Anti-aging'),
      );
      if (antiAgeSignals.length > 0) focusAdjustment += 10;
      // Штраф, если фокус anti-age, а антивозрастных активов нет
      else focusAdjustment -= 15;
    }

    if (focus === 'acne-prone' && proAnalysis.activeCoverage != null) {
      const acneSignals = proAnalysis.activeProfiles.filter(
        (item) => item.effect.includes('акне') || item.effect.includes('Acne'),
      );
      if (acneSignals.length > 0) focusAdjustment += 10;
      const comedogenicIndex = detailed.comedogenicAnalysis?.productIndex ?? 0;
      const comedogenicPenalty = Math.max(0, (comedogenicIndex - 2) * 20);
      focusAdjustment -= comedogenicPenalty;
    }

    if (focus === 'sensitive-skin') {
      const tolerance =
        proAnalysis.formulaQuality.find((axis) => axis.category === 'tolerance')?.score || 0;
      if (tolerance < 6) focusAdjustment -= 20;
      if (tolerance > 8) focusAdjustment += 10;
    }

    if (focusAdjustment !== 0) {
      detailed.overallScore = clampScore(detailed.overallScore + focusAdjustment);
    }
  }

  // ═══════════════════════════════════════════════════════════════
  //  3. Аллергии — предупреждения без штрафов (паритет с legacy warnings)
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

  // sensitivity сознательно не штрафуется здесь: специализированные
  // анализаторы уже получают profile.sensitivity и учитывают её сами.

  return outcome;
}
