/**
 * narrative/gloss.ts — резолвер строк «что это и зачем» для активов.
 *
 * Порядок: курированный словарь (ACTIVE_GLOSS[_EN]) → автофолбэк из БД
 * (category + functions) → пустая строка.
 */
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { normalizeIngredientFunctions } from '../../data/ingestRegistry';
import { isEuBannedForConsumerUse } from '../../data/prohibitedSubstances';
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

  /**
   * Запрещённое вещество не получает полезную роль. Живой прогон 19.10.2026:
   * в строке активов гидрохинон был подписан «Антиоксидант: антиоксидантная
   * защита и осветление» — то есть приписанная польза ровно там, где регулятор
   * запретил. Проверка идёт ДО курированного пула: факт запрета важнее
   * любой классификации.
   */
  if (isEuBannedForConsumerUse(dbEntry)) {
    return lang === 'en'
      ? 'Prohibited in EU cosmetics (COSING Annex II).'
      : 'Запрещено в косметике в ЕС (список COSING Annex II).';
  }

  for (const [re, text] of pool) {
    if (re.test(key)) return text;
  }

  if (!dbEntry) return '';
  const labels = lang === 'en' ? FUNCTION_LABEL_EN : FUNCTION_LABEL_RU;
  const fnsRaw = normalizeIngredientFunctions(dbEntry.functions || []);
  const fns = fnsRaw.map((fn) => labels[fn]).filter((l): l is string => typeof l === 'string');
  const catLabel = (lang === 'en' ? CATEGORY_LABEL_EN : CATEGORY_LABEL_RU)[dbEntry.category];
  if (!catLabel) return '';

  /**
   * Linalool и Limonene лежат в реестре с категорией `active` (наследие COSING:
   * там категория о назначении вещества в производстве, а не о косметологической
   * роли) и одновременно аллергофлагом EU-26. Подпись «Актив — работает на базу
   * формулы» придумывает им пользу, которой нет (проклик 15.10.2026: «LINALOOL —
   * Актив — работает на базу формулы»). Для ароматических аллергенов роль одна:
   * отдушка, и она называется прямо.
   *
   * Правка 16.10.2026 (второй проклик): роль «отдушка» и членство в списке
   * EU-аллергенов — РАЗНЫЕ факты, а раньше склеивались в один по условию
   * `allergenFlag || functions ∋ fragrance`. COSING пишет функцию `fragrance`
   * и обычным технологическим веществам: у Isopropyl Myristate функции
   * `binding, emollient, fragrance` при аллергофлаге ПУСТОМ — и он получал
   * подпись «входит в список EU-аллергенов», чего про него нет, плюс терялась
   * настоящая роль (эмолент). Теперь статус аллергена читается только из
   * аллергофлага, а ароматическая функция дописывается отдельным фактом.
   */
  const isEuFragranceAllergen = dbEntry.allergenFlag === true;
  if (isEuFragranceAllergen) {
    const aroma = lang === 'en' ? 'Fragrance component' : 'Ароматический компонент';
    const detail =
      lang === 'en'
        ? ' — scent in the formula, listed among the EU fragrance allergens.'
        : ' — отдушка в составе, входит в список EU-аллергенов.';
    return fns.length > 0
      ? `${aroma}: ${fns.slice(0, 2).join(lang === 'en' ? ' and ' : ' и ')}.`
      : `${aroma}${detail}`;
  }

  if (fns.length > 0) {
    const shown = fns.slice(0, 2);
    return lang === 'en'
      ? `${catLabel}: ${shown.join(' and ')}.`
      : `${catLabel}: ${shown.join(' и ')}.`;
  }
  const base =
    lang === 'en'
      ? `${catLabel} — works for the formula base`
      : `${catLabel} — работает на базу формулы`;
  if (fnsRaw.includes('fragrance')) {
    return lang === 'en'
      ? `${base}. It also carries part of the fragrance`
      : `${base}. Держит и часть аромата формулы`;
  }
  return `${base}.`;
}
