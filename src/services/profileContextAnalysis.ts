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

import type { Ingredient, UserProfile } from '../types';
import type { DetailedProductAnalysis } from '../types/productAnalysis';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import { classifyProductPregnancySafety } from './pregnancySafety';
import { getTranslator } from '../i18n';

export interface ProfileAnalysisContext {
  pregnancy?: boolean;
  /** На балл не влияет; сохраняется как часть среза профиля. */
  strictMode?: boolean;
  allergies?: string[];
  /** На балл не влияет: анализаторы учитывают чувствительность сами. */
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
}

interface ApplyProfileContextOutcome {
  pregnancy?: PregnancyClassification;
}

/**
 * Применяет профильный контекст к результату специализированного анализатора:
 * ДОБАВЛЯЕТ ТОЛЬКО предупреждения (detailed.redFlags), никогда не меняет
 * detailed.overallScore — балл разбора обязан быть одинаковым для любого
 * профиля. Вызывается ДО калибровки scores.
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

    // Только предупреждение: штрафовать overallScore нельзя — тогда один и тот
    // же INCI даёт «4 из 10» беременной и «7 из 10» остальным, и разбор
    // перестаёт быть объективным (чип статуса считается ВСЕГДА, см. роутер).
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

  // sensitivity здесь не участвует вообще: тип кожи/чувствительность не должны
  // влиять ни на балл, ни на формулировки разбора (персонализация — в «Мэтче»
  // и рутине).

  return outcome;
}
