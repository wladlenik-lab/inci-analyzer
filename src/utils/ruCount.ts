/**
 * Русское склонение существительного при количественном числительном.
 *
 * 1 → «шаг», 2–4 → «шага», 5+ / 0 / 11–14 → «шагов» (классическое правило:
 * исключаем « Teens » 11–14, затем смотрим на последнюю цифру).
 * Возвращает только слово; само число подставляет вызывающий код.
 * Формы приходят из i18n, поэтому функция языка-независима.
 */
export function ruCountForm(n: number, forms: readonly [string, string, string]): string {
  const abs = Math.abs(Math.trunc(n));
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 14) return forms[2]; // 11–14 → родительный мн.
  if (mod10 === 1) return forms[0]; // 1, 21, 31, … → именитовый ед.
  if (mod10 >= 2 && mod10 <= 4) return forms[1]; // 2–4, 22–24, … → родительный ед.
  return forms[2]; // 0, 5–9, … → родительный мн.
}

/** То же с оглядкой на язык: в английском две формы, вторая русская не нужна. */
export function countForm(
  n: number,
  forms: readonly [string, string, string],
  lang: 'ru' | 'en',
): string {
  if (lang === 'en') return Math.abs(Math.trunc(n)) === 1 ? forms[0] : forms[2];
  return ruCountForm(n, forms);
}
