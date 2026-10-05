/**
 * auxiliaryIngredients.ts — что НЕЛЬЗЯ показывать как «актив в рабочей дозе».
 *
 * Причина появления мусора в разделе «Активы и их дозы»: категория COSING
 * выбирается по приоритету функций, и из-за этого технологические компоненты
 * попадают в «actives». У Sodium Chloride функции
 * `bulking; fragrance; oral care; thickener`, приоритет отдаёт `oral care` →
 * категория `active`, и в шампуне поваренная соль стояла рядом с кетоконазолом
 * с бейджем «в рабочих дозах». Так же с карбомером, полисорбатами и SLS.
 *
 * Правило консервативное: скрываем компонент только если
 *   (1) ВСЕ его COSING-функции технологические, И
 *   (2) в курируемой базе у него нет ни одной нетехнологической «пользы»
 *       (`bestFor` или `hairFunctions`).
 * Иначе оставляем: лишняя строка в списке дешевле, чем молча пропавшая
 * гиалуроновая кислота, кератин или цинк-пиритион. Измерено на всех 403
 * компонентах с рабочим порогом: скрывается 64, из 10 ключевых активов — ноль.
 *
 * 'emollient' и 'conditioning' в список ниже НЕ входят намеренно: для крема или
 * кондиционера это и есть работающая функция формулы.
 */
import type { IngredientDBEntry } from '../data/ingredientsDatabase';

/** Технологические роли: COSING-функции и «пользы», описывающие именно их. */
export const AUXILIARY_FUNCTIONS = new Set([
  // структура и стабильность
  'bulking',
  'thickener',
  'thickening',
  'viscosity_controlling',
  'viscosity_control',
  'viscosity_increasing',
  'gelling',
  'binding',
  'opacifying',
  'opacifier',
  'pearlescent',
  'plasticiser',
  'anticaking',
  'antifoaming',
  'surface_modifier',
  'dispersing_nonsurfactant',
  'propellant',
  'blowing',
  'film_forming',
  'film_former',
  // эмульгирование и растворение
  'emulsifying',
  'emulsifier',
  'emulsion_stabilising',
  'emulsion_stabilizer',
  'solvent',
  'denaturant',
  'chelating',
  'sequestering',
  'buffering',
  'ph_adjusters',
  'preservative',
  'antimicrobial',
  'stabilizer',
  'stabilising',
  'scavenger',
  // обоняние/цвет/вкус
  'fragrance',
  'perfuming',
  'parfum',
  'masking',
  'colourant',
  'colorant',
  'oral_care',
  // прочее технологическое
  'anticorrosive',
  'antistatic',
  'uv_absorber',
  'cleansing',
  'foaming',
]);

export function normalizeFunction(fn: string): string {
  return fn
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/** Есть ли у компонента хотя бы одна нетехнологическая заявленная польза. */
export function hasBenefitSignal(tokens: string[] | undefined): boolean {
  return (tokens ?? []).some((t) => !AUXILIARY_FUNCTIONS.has(normalizeFunction(t)));
}

/**
 * True — компонент является технологической частью формулы, а не активом.
 * Пустой список функций (ketoconazole в COSING) даёт false: молча убрать
 * реальный актив хуже, чем показать лишнюю строку.
 */
export function isAuxiliaryIngredient(db: IngredientDBEntry | null | undefined): boolean {
  const functions = db?.functions ?? [];
  if (functions.length === 0) return false;
  if (hasBenefitSignal(db?.bestFor) || hasBenefitSignal(db?.hairFunctions)) return false;
  return functions.every((fn) => AUXILIARY_FUNCTIONS.has(normalizeFunction(fn)));
}
