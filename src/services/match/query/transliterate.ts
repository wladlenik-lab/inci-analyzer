/**
 * transliterate.ts — кириллические написания брендов каталога.
 *
 * Зачем: человек пишет «косрикс», «гарньер», «селимакс» — а каталог собран с
 * европейских полок и подписан латиницей. Прежний механизм ловил только
 * выученные написания из `BRAND_QUERY_ALIASES`, и любое новое (или ошибочное)
 * название марки превращалось в «неизвестное слово»: поиск либо терял бренд,
 * либо отвечал пустотой.
 *
 * Здесь два направления и одна честная граница применимости:
 *  • `latinToCyrillic` — приблизительная запись латинского имени кириллицей.
 *    Она НЕ фонетически точная («CeraVe» → «кераве», а люди пишут и «цераве»),
 *    поэтому результат используется только как опорная строка для нечёткого
 *    сравнения, а не как единственно верное написание;
 *  • `ruToLatin` — обратная транслитерация для латинских индексов;
 *  • `levenshtein` — расстояние, и порог зависит от длины: чем короче слово,
 *    тем меньше права на опечатку. Без этого «до» (=2 от «oda») стало бы
 *    брендом, а короткое «Nivea» не выносило бы двух ошибок.
 */

const CYR_DIGRAPHS: Array<[string, string]> = [
  ['ch', 'ч'],
  ['tch', 'ч'],
  ['sh', 'ш'],
  ['sch', 'ш'],
  ['th', 'т'],
  ['ph', 'ф'],
  ['ck', 'к'],
  ['qu', 'кв'],
  ['sc', 'с'],
  ['ng', 'нг'],
  ['ee', 'и'],
  ['ou', 'у'],
  ['au', 'о'],
  ['aa', 'а'],
  ['yy', 'и'],
];

const CYR_SINGLE: Record<string, string> = {
  a: 'а',
  à: 'а',
  á: 'а',
  â: 'а',
  e: 'е',
  é: 'е',
  è: 'е',
  ê: 'е',
  i: 'и',
  í: 'и',
  y: 'й',
  o: 'о',
  ô: 'о',
  ó: 'о',
  u: 'у',
  ú: 'у',
  ü: 'у',
  ï: 'и',
  b: 'б',
  c: 'к',
  d: 'д',
  f: 'ф',
  g: 'г',
  h: 'х',
  j: 'дж',
  k: 'к',
  l: 'л',
  m: 'м',
  n: 'н',
  p: 'п',
  q: 'кв',
  r: 'р',
  s: 'с',
  t: 'т',
  v: 'в',
  w: 'у',
  x: 'кс',
  z: 'з',
};

/** Латиница → кириллица (приблизительно, для нечёткого сравнения). */
export function latinToCyrillic(text: string): string {
  const clean = text.toLowerCase().replace(/[^a-zàáâéèêíóôûüïñß]/g, '');
  let out = '';
  for (let i = 0; i < clean.length; ) {
    const pair = clean.slice(i, i + 3);
    const digraph2 = clean.slice(i, i + 2);
    const three = CYR_DIGRAPHS.find(([lat]) => lat === pair);
    if (three) {
      out += three[1];
      i += 3;
      continue;
    }
    const two = CYR_DIGRAPHS.find(([lat]) => lat === digraph2);
    if (two) {
      out += two[1];
      i += 2;
      continue;
    }
    const single = CYR_SINGLE[clean[i]];
    out += single ?? clean[i];
    i += 1;
  }
  return out;
}

const RU_TO_LATIN: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'e',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'sch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

/** Кириллица → латиница (для сравнения с индексом брендов каталога). */
export function ruToLatin(text: string): string {
  return [...text.toLowerCase()].map((ch) => RU_TO_LATIN[ch] ?? ch).join('');
}

/**
 * Расстояние Левенштейна с досрочным выходом: строки короче `max * 2` почти
 * всегда отсекаются рано, а вызовов много (по одному на бренд в индексе).
 */
export function levenshtein(a: string, b: string, max = 2): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      row.push(value);
      if (value < best) best = value;
    }
    if (best > max) return max + 1;
    prev = row;
  }
  return prev[b.length];
}

/**
 * Допустимое число ошибок: чем короче написание, тем строже порог.
 * Пять букв («nivea») человек набирает почти без опечаток, а в длинном
 * «la roche posay» две ошибки — норма, а не другой бренд.
 */
export function brandEditAllowance(length: number): number {
  if (length < 5) return 0;
  if (length < 7) return 1;
  return 2;
}
