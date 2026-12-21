import type { EvidenceTier } from '../data/ingredientsDatabase';
import { isEuBannedForConsumerUse } from '../data/prohibitedSubstances';

/**
 * Честный уровень безопасности ингредиента для UI (Ступень 3 / Волна 0).
 *
 * Регуляторный `rating` COSING (Active→good, Inactive→warning) — это статус
 * регистрации, а НЕ безопасность. Поэтому зелёный «Безопасен» показываем только
 * экспертно-курированным записям без тревожных флагов; курируемые safety-флаги
 * (канцероген / эндокринный дизраптор) важнее реестрового rating. Не-экспертные
 * записи дают 'unknown' — регуляторный статус не выдаётся за безопасность.
 *
 * ЕДИНЫЙ источник правды для safety-бейджа: используется в IngredientDetailScreen
 * и SearchScreen, чтобы бейдж не разъезжался между экранами (тот же класс бага, что
 * дважды чинили с беременностью — см. resolvePregnancyUiState).
 */
export type SafetyTier = 'safe' | 'caution' | 'danger' | 'unknown';

export interface SafetyTierInput {
  /** Реестровый rating COSING: good / warning / bad / unknown / neutral. */
  rating?: string | null;
  /** Уровень достоверности записи (expert = курировано экспертом). */
  evidenceTier?: EvidenceTier | null;
  /** Курируемый флаг канцерогена (IARC / формальдегид-релизеры). */
  carcinogenFlag?: boolean | null;
  /** Курируемый флаг эндокринного дизраптора. */
  endocrineDisruptor?: boolean | null;
  /** Запрет по COSING Annex II (регуляторный, не экспертный). */
  prohibitedFlag?: boolean | null;
  /** Annex-строки записи: нужны для запрета с узким профессиональным исключением. */
  regulatoryRestrictions?: ReadonlyArray<{
    annex: string;
    productTypes?: string;
    conditions?: string;
  }>;
}

/**
 * Резолвит честный уровень безопасности. Порядок значимости:
 * запрет Annex II → danger (DAT-01: раньше 1553 запрещённых вещества давали
 * 'unknown', потому что флаг запрета вообще не проверялся);
 * не-эксперт → unknown; канцероген → danger; эндокринный дизраптор → caution;
 * иначе — по реестровому rating (good/warning/bad).
 */
export function resolveSafetyTier(entry?: SafetyTierInput | null): SafetyTier {
  if (!entry) return 'unknown';
  // Регуляторный запрет важнее рейтинга и уровня достоверности: вещество из
  // Annex II запрещено использовать в косметике — это 'danger', а не 'unknown'.
  // Сюда же входит Annex II с узким профессиональным Annex III-исключением
  // (гидрохинон): для потребительского средства это тот же запрет.
  if (isEuBannedForConsumerUse(entry)) return 'danger';
  // Не-экспертная запись: регуляторный статус не выдаём за безопасность.
  if (entry.evidenceTier !== 'expert') return 'unknown';
  // Курируемые safety-флаги важнее реестрового rating.
  if (entry.carcinogenFlag) return 'danger';
  if (entry.endocrineDisruptor) return 'caution';
  if (entry.rating === 'bad') return 'danger';
  if (entry.rating === 'warning') return 'caution';
  if (entry.rating === 'good') return 'safe';
  return 'unknown';
}
