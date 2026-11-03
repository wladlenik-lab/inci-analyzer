/**
 * queueRecheck.ts
 *
 * Очередь верификации не чистится сама: ингредиент могут курировать в
 * `ingredient-knowledge.json`, но строка в таблице останется и продолжит
 * показывать админу несуществующую работу. Здесь — единственное правило,
 * по которому строку можно убрать: её имя уже резолвится в запись с
 * `evidenceTier === 'expert'` (именно этот признак очередь считает «закрытой»).
 *
 * Логика вынесена из экрана, чтобы её можно было проверить тестом без Supabase
 * и без загрузки всего COSING-реестра.
 */
import { normalizeIngredientName } from '../data/ingestRegistry';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';

export type QueueResolver = (names: string[]) => Map<string, IngredientDBEntry>;

/**
 * Возвращает исходные (как в очереди) имена, чья запись уже экспертная.
 * Резолвер вызывается один раз на всю пачку — очередь бывает в сотни строк.
 */
export function pickCuratedQueueNames(names: string[], resolve: QueueResolver): string[] {
  const byKey = new Map<string, string>();
  for (const name of names) {
    const key = normalizeIngredientName(name);
    if (key && !byKey.has(key)) byKey.set(key, name);
  }
  if (byKey.size === 0) return [];

  const resolved = resolve([...byKey.keys()]);
  const curated: string[] = [];
  for (const [key, original] of byKey) {
    if (resolved.get(key)?.evidenceTier === 'expert') curated.push(original);
  }
  return curated;
}
