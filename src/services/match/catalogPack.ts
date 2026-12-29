/**
 * Словарная упаковка каталога для сети.
 *
 * Названия ингредиентов и теги повторяются в тысячах карточек. В файле они
 * лежат один раз, а карточки ссылаются на них номерами: скачивать и разбирать
 * на телефоне приходится примерно вдвое меньше. Порядок ингредиентов — это
 * порядок на этикетке, он сохраняется.
 */
import type { CompactProduct } from './productsCompile';

const PACKED_FIELDS = ['ci', 'cf', 'tr', 'hero', 'demSrc'] as const;

export interface PackedCatalog {
  format: 1;
  words: string[];
  products: Array<Record<string, unknown>>;
}

export function packCatalog(products: readonly CompactProduct[]): PackedCatalog {
  const counts = new Map<string, number>();
  for (const p of products) {
    for (const field of PACKED_FIELDS) {
      for (const word of p[field] ?? []) counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  // Частым словам — короткие номера.
  const words = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([w]) => w);
  const ids = new Map(words.map((word, i) => [word, i]));
  return {
    format: 1,
    words,
    products: products.map((p) => {
      const out: Record<string, unknown> = { ...p };
      for (const field of PACKED_FIELDS) {
        const list = p[field];
        if (list) out[field] = list.map((word) => ids.get(word));
      }
      return out;
    }),
  };
}

export function unpackCatalog<T extends CompactProduct>(data: PackedCatalog | T[]): T[] {
  if (Array.isArray(data)) return data;
  const { words } = data;
  for (const p of data.products) {
    for (const field of PACKED_FIELDS) {
      const list = p[field];
      if (Array.isArray(list)) p[field] = (list as number[]).map((id) => words[id]);
    }
  }
  return data.products as unknown as T[];
}
