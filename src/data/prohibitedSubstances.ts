/**
 * Запрещённые вещества (COSING Annex II) — единственный регуляторный сигнал,
 * которому можно верить в этом реестре.
 *
 * Почему это вообще нужно: COSING в репозитории — это ПОЛНЫЙ инвентарь веществ,
 * а не список разрешённых. Замер 18.10.2026: из имён Annex II, которые наш
 * реестр «знает» (2 094 записи), почти всем стоит рейтинг `good`, потому что
 * рейтинг выводится из самого факта присутствия вещества в COSING. Гидрохинон
 * (запрещён в косметике ЕС и реально встречается в нелегальных кремах для
 * отбеливания) приезжал как «антиоксидант / brightening, хорошо». Это не
 * недочёт формулировки, это ложь о безопасности.
 *
 * Правила отбора и их источник — в `prohibitedRules.ts` (их же использует
 * сборщик артефакта). Здесь лежит только собранный список, а не `annexes.json`
 * (290 КБ): модуль импортируют воркер загрузки COSING и main-thread резервный
 * путь, и полный файл приложениев въелся бы в стартовый бандл.
 * `prohibitedSubstances.test.ts` сверяет артефакт с источником — устаревший
 * список поймает CI, а не пользователь.
 */
import prohibitedNames from './prohibited-names.json';
import prohibitedCasNumbers from './prohibited-cas-numbers.json';
import { canonicalProhibitedName } from './prohibitedRules';

export {
  canonicalProhibitedName,
  prohibitedCasNumbersFrom,
  prohibitedNamesFrom,
} from './prohibitedRules';

const SET = new Set<string>(prohibitedNames as string[]);
const CAS_SET = new Set<string>(prohibitedCasNumbers as string[]);

/** Сам список — нужен тесту-сверке с `annexes.json`, а не только счётчику. */
export function shippedProhibitedNames(): readonly string[] {
  return prohibitedNames as readonly string[];
}

/** Сколько имён в собранном списке — нужно тесту-сверке с источником. */
export function shippedProhibitedCount(): number {
  return SET.size;
}

export function shippedProhibitedCasNumbers(): readonly string[] {
  return prohibitedCasNumbers as readonly string[];
}

/**
 * Generic umbrella names and legal botanical plant-parts that share a generic
 * CAS number with a narrower Annex II entry (D4 CAS 556-67-2, solvent-extracted
 * neem kernel II#1716 CAS 84696-25-3, laurel seed oil II#359 CAS 84603-73-6).
 * These MUST NOT be flagged as Annex II prohibited via CAS collision.
 */
const CAS_COLLISION_EXCLUSIONS: readonly RegExp[] = [
  /^cyclomethicone$/i,
  /^melia azadirachta (?:leaf|flower|bark)\b/i,
  /^laurus nobilis (?:leaf|flower|branch|fruit)\b/i,
];

/** True if the INCI name is explicitly protected from Annex II CAS-collision bans. */
export function isCasCollisionExcludedName(raw: string): boolean {
  const key = canonicalProhibitedName(raw);
  return CAS_COLLISION_EXCLUSIONS.some((re) => re.test(key));
}

/** True if the raw string is an exact Annex II prohibited name (or bare prohibited CAS). */
export function isProhibitedExactName(raw: string): boolean {
  const rawCas = raw.trim();
  if (/^\d{2,7}-\d{2}-\d$/.test(rawCas) && CAS_SET.has(rawCas)) return true;
  const key = canonicalProhibitedName(raw);
  if (isCasCollisionExcludedName(key)) return false;
  return key.length >= 4 && SET.has(key);
}

/** True if any supplied CAS number appears in the unconditional Annex II CAS set. */
export function hasProhibitedCasNumber(casNumbers?: string | readonly string[]): boolean {
  const values = typeof casNumbers === 'string' ? [casNumbers] : (casNumbers ?? []);
  return values.some((value) => CAS_SET.has(value.trim()));
}

/** Точное (не подстрочное!) попадание имени вещества в Annex II. */
export function isProhibitedName(raw: string, casNumbers?: string | readonly string[]): boolean {
  const rawCas = raw.trim();
  if (/^\d{2,7}-\d{2}-\d$/.test(rawCas) && CAS_SET.has(rawCas)) return true;
  const key = canonicalProhibitedName(raw);
  if (isCasCollisionExcludedName(key)) return false;
  if (key.length >= 4 && SET.has(key)) return true;
  return hasProhibitedCasNumber(casNumbers);
}

/** Минимальная форма записи реестра, достаточная для решения о запрете. */
export interface EuBanCheckEntry {
  prohibitedFlag?: boolean | null;
  regulatoryRestrictions?: ReadonlyArray<{
    annex: string;
    productTypes?: string;
    conditions?: string;
  }>;
}

/**
 * Запрет в ПОТРЕБИТЕЛЬСКОЙ косметике — только нюансный слой поверх курируемого
 * `prohibitedFlag`. Безусловные Annex II-запреты (бензол, ртуть…) уже несут
 * `prohibitedFlag` из собранного списка, поэтому сюда сознательно НЕ лезет голый
 * Annex II без III-исключения: в реестре таких 2 400+ записей (Petrolatum 904,
 * CI-пигменты, нефтяные фракции), где запрет условный или отсутствует для
 * косметики — стоп-сигнал по ним врал бы о легальных формулах и ломал калибровку
 * оценок. Здесь ловим ровно один класс: строка Annex II с единственным
 * Annex III-исключением, не оставляющим потребительского применения (гидрохинон —
 * только профессиональные системы для ногтей, 0.02%). Annex III-исключение,
 * разрешающее потребителя (verbena absolute ≤0.2%, balsam Peru ≤0.4%), —
 * ограничение, а не запрет: стоп-сигнала нет.
 */
export function isEuBannedForConsumerUse(entry?: EuBanCheckEntry | null): boolean {
  if (!entry) return false;
  if (entry.prohibitedFlag === true) return true;
  const restrictions = entry.regulatoryRestrictions ?? [];
  if (!restrictions.some((r) => r.annex === 'II')) return false;
  const exceptions = restrictions.filter((r) => r.annex === 'III');
  // Голый Annex II — прерогатива prohibitedFlag, а не этот эвристический слой.
  if (exceptions.length === 0) return false;
  // Хоть одно потребительское III-исключение => ограничение, а не запрет.
  return exceptions.every(
    (r) => /professional/i.test(r.conditions ?? '') || /nail/i.test(r.productTypes ?? ''),
  );
}
