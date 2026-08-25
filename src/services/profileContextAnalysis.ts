/**
 * Profile Context Application
 *
 * WHY: ProductAnalyzerRouter исторически игнорировал profile.pregnancy /
 * profile.strictMode — флаги профиля не влияли на 22 специализированных
 * анализатора. Этот модуль — единственная точка применения профильного
 * контекста в router-пайплайне.
 *
 * Правила:
 * - применяется ТОЛЬКО когда контекст явно передан (опциональный параметр
 *   роутера); без контекста вывод идентичен старому;
 * - беременность дополняет, а не дублирует: если анализатор уже сам поднял
 *   pregnancy-флаг (например ExfoliantAnalyzer.bha_pregnancy), центральный
 *   штраф и флаг НЕ добавляются, чтобы не задваивать penalty.
 */

import type { Ingredient, UserProfile } from '../types';
import type { DetailedProductAnalysis } from '../types/productAnalysis';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import { classifyProductPregnancySafety } from './pregnancySafety';
import { useTranslation } from '../i18n';

export interface ProfileAnalysisContext {
  pregnancy?: boolean;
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
  profile: Pick<UserProfile, 'pregnancy' | 'strictMode' | 'allergies' | 'sensitivity' | 'language'>,
): ProfileAnalysisContext {
  return {
    pregnancy: profile.pregnancy,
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
        PREGNANCY_FLAG_PATTERN.test(flag.id) || PREGNANCY_FLAG_PATTERN.test(flag.message ?? ''),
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

  // sensitivity сознательно не штрафуется здесь: специализированные
  // анализаторы уже получают profile.sensitivity и учитывают её сами.

  return outcome;
}
