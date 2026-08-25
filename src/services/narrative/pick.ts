/**
 * narrative/pick.ts — детерминированный выбор варианта текста.
 *
 * Ситуационный отбор сужает пул по данным (банд × семейство × ось × флаги),
 * а hash(analysisId + slotId) стабильно ротирует синонимичные варианты внутри
 * пула: текст не меняется при повторном открытии анализа из истории.
 */

/** FNV-1a 32-bit — быстрый и стабильный, криптографичность не нужна. */
export function stableHash(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function pickVariant<T>(pool: T[], seed: string): T {
  if (pool.length === 0) {
    throw new Error('narrative: empty pool for seed ' + seed);
  }
  return pool[stableHash(seed) % pool.length];
}

/** Подстановка именованных слотов {slot} в шаблон. */
export function fill(template: string, slots: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in slots ? String(slots[key]) : whole,
  );
}
