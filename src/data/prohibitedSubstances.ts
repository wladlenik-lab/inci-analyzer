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
import { canonicalProhibitedName } from './prohibitedRules';

export { canonicalProhibitedName, prohibitedNamesFrom } from './prohibitedRules';

const SET = new Set<string>(prohibitedNames as string[]);

/** Сам список — нужен тесту-сверке с `annexes.json`, а не только счётчику. */
export function shippedProhibitedNames(): readonly string[] {
  return prohibitedNames as readonly string[];
}

/** Сколько имён в собранном списке — нужно тесту-сверке с источником. */
export function shippedProhibitedCount(): number {
  return SET.size;
}

/** Точное (не подстрочное!) попадание имени вещества в Annex II. */
export function isProhibitedName(raw: string): boolean {
  const key = canonicalProhibitedName(raw);
  return key.length >= 4 && SET.has(key);
}
