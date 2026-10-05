/**
 * narrative/gloss.ts — резолвер строк «что это и зачем» для активов.
 *
 * Порядок: курированный словарь (ACTIVE_GLOSS[_EN]) → автофолбэк из БД
 * (category + functions) → пустая строка.
 */
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { normalizeIngredientFunctions } from '../../data/ingestRegistry';
import { ACTIVE_GLOSS } from './pools/activeGloss';
import { ACTIVE_GLOSS_EN } from './pools/activeGlossEn';

/** Лейблы канонических function-тегов (после normalizeIngredientFunctions). */
const FUNCTION_LABEL_RU: Record<string, string> = {
  hydration: 'увлажнение',
  moisturizing: 'смягчение и питание',
  soothing: 'успокоение',
  barrier_repair: 'восстановление барьера',
  anti_aging: 'анти-эйдж эффект',
  anti_inflammatory: 'снятие воспалений',
  anti_acne: 'борьба с акне',
  sebum_control: 'контроль себума',
  exfoliation: 'отшелушивание',
  brightening: 'осветление',
  antioxidant: 'антиоксидантная защита',
  uv_protection: 'UV-защита',
  conditioning: 'кондиционирование',
  film_forming: 'защитная плёнка',
  dandruff_control: 'контроль перхоти',
  scalp_soothing: 'успокоение кожи головы',
  growth_stimulation: 'стимуляция роста',
  heat_protection: 'термозащита',
  frizz_control: 'контроль пушистости',
  bond_repair: 'восстановление связей волоса',
  pore_care: 'сужение пор',
  cleansing: 'очищение',
};

const FUNCTION_LABEL_EN: Record<string, string> = {
  hydration: 'hydration',
  moisturizing: 'softening and nourishment',
  soothing: 'soothing',
  barrier_repair: 'barrier repair',
  anti_aging: 'anti-aging effect',
  anti_inflammatory: 'calming inflammation',
  anti_acne: 'acne control',
  sebum_control: 'sebum control',
  exfoliation: 'exfoliation',
  brightening: 'brightening',
  antioxidant: 'antioxidant protection',
  uv_protection: 'UV protection',
  conditioning: 'conditioning',
  film_forming: 'protective film',
  dandruff_control: 'dandruff control',
  scalp_soothing: 'scalp soothing',
  growth_stimulation: 'growth stimulation',
  heat_protection: 'heat protection',
  frizz_control: 'frizz control',
  bond_repair: 'hair bond repair',
  pore_care: 'pore tightening',
  cleansing: 'cleansing',
};

/** Лейблы категорий БД для автофолбэка ('other' не озвучиваем). */
const CATEGORY_LABEL_RU: Record<string, string> = {
  active: 'Актив',
  emollient: 'Эмолент',
  surfactant: 'ПАВ',
  uv_filter: 'UV-фильтр',
  antioxidant: 'Антиоксидант',
  soothing: 'Успокаивающий компонент',
  humectant: 'Увлажнитель',
  peptide: 'Пептид',
  protein: 'Протеин',
  amino_acid: 'Аминокислота',
  botanical: 'Растительный экстракт',
  preservative: 'Консервант',
  emulsifier: 'Эмульгатор',
  fragrance: 'Ароматизатор',
  silicone: 'Силикон',
  additive: 'Добавка',
  moisturizer: 'Увлажнитель',
};

const CATEGORY_LABEL_EN: Record<string, string> = {
  active: 'Active',
  emollient: 'Emollient',
  surfactant: 'Surfactant',
  uv_filter: 'UV filter',
  antioxidant: 'Antioxidant',
  soothing: 'Soothing agent',
  humectant: 'Humectant',
  peptide: 'Peptide',
  protein: 'Protein',
  amino_acid: 'Amino acid',
  botanical: 'Botanical extract',
  preservative: 'Preservative',
  emulsifier: 'Emulsifier',
  fragrance: 'Fragrance',
  silicone: 'Silicone',
  additive: 'Additive',
  moisturizer: 'Moisturizer',
};

/**
 * Короткий глосс «что это и зачем» для строки активов.
 * Курированный матчер → автофолбэк из БД → '' (строка рендерится как раньше).
 */
export function resolveActiveGloss(
  name: string,
  lang: 'ru' | 'en',
  dbEntry?: IngredientDBEntry | null,
): string {
  const key = name.toLowerCase();
  const pool = lang === 'en' ? ACTIVE_GLOSS_EN : ACTIVE_GLOSS;
  for (const [re, text] of pool) {
    if (re.test(key)) return text;
  }

  if (!dbEntry) return '';
  const labels = lang === 'en' ? FUNCTION_LABEL_EN : FUNCTION_LABEL_RU;
  const fns = normalizeIngredientFunctions(dbEntry.functions || [])
    .map((fn) => labels[fn])
    .filter((l): l is string => typeof l === 'string')
    .slice(0, 2);
  const catLabel = (lang === 'en' ? CATEGORY_LABEL_EN : CATEGORY_LABEL_RU)[dbEntry.category];
  if (!catLabel) return '';

  if (fns.length > 0) {
    return lang === 'en'
      ? `${catLabel}: ${fns.join(' and ')}.`
      : `${catLabel}: ${fns.join(' и ')}.`;
  }
  return lang === 'en'
    ? `${catLabel} — works for the formula base.`
    : `${catLabel} — работает на базу формулы.`;
}
