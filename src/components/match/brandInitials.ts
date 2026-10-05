/**
 * brandInitials — инициалы бренда для плашки «фото нет в каталоге».
 *
 * Вынесено из ProductImage: модуль компонента по правилу react-refresh должен
 * экспортировать только компоненты, а эта функция — чистая и тестируется сама.
 */

/**
 * Первые буквы двух слов (или две буквы одного). Детерминировано: одна и та же
 * карточка всегда рисуется одинаково. Разделители — пробел и типичная пунктуация
 * в названиях брендов («Skin & Moon», «Anua: Heartleaf», «С и А»).
 */
export function brandInitials(brand: string): string {
  const words = brand
    .split(/[\s&.,\-()/'’]+/)
    .map((word) => Array.from(word).filter((char) => char.trim() !== ''))
    .filter((word) => word.length > 0);
  if (words.length === 0) return '?';
  const first = words[0][0];
  const second = words.length > 1 ? words[1][0] : (words[0][1] ?? first);
  return (first + second).toUpperCase();
}
