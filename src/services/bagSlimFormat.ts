/**
 * Bag Slim Format — облегчённый формат синхронизации косметички.
 *
 * Проблема (аудит 11.08.2026, H2): cosmetic_bag и routine_cards хранили в
 * Supabase ПОЛНЫЙ разбор (ingredients: Ingredient[] — ~12–20 KB на продукт),
 * что при 5000 пользователей упиралось в квоту 500 МБ.
 *
 * Решение: в облако уходит только «сырьё» (rawComposition + метаданные),
 * а полный разбор детерминированно ПЕРЕСЧИТЫВАЕТСЯ локально при загрузке
 * (parseRawCompositionLocally — тот же парсер, что и при добавлении).
 * Локальное состояние (Zustand/IndexedDB) остаётся полным — slim применяется
 * ТОЛЬКО к payload синхронизации.
 */

import type { CosmeticBagItem, RoutineScenario } from '../types';

/** true, если item можно пересчитать из rawComposition (разбор не нужен в БД). */
function isRehydratable(item: CosmeticBagItem): boolean {
  return typeof item.rawComposition === 'string' && item.rawComposition.trim().length > 0;
}

/**
 * Slim-вариант предмета для отправки в Supabase: убираем ingredients,
 * если предмет восстанавливаем из rawComposition. Legacy-предметы без
 * rawComposition сохраняют разбор (иначе данные потеряются).
 */
export function slimBagItemForSync(item: CosmeticBagItem): CosmeticBagItem {
  if (!isRehydratable(item)) return item;
  const slim: Record<string, unknown> = { ...item };
  delete slim.ingredients;
  return slim as unknown as CosmeticBagItem;
}

export function slimBagForSync(
  items: CosmeticBagItem[] | undefined,
): CosmeticBagItem[] | undefined {
  if (!items) return items;
  return items.map(slimBagItemForSync);
}

/** Slim для карточек рутин: те же предметы, вложенные в сценарии. */
export function slimScenariosForSync(scenarios: RoutineScenario[]): RoutineScenario[] {
  return scenarios.map((s) => ({
    ...s,
    items: (s.items ?? []).map(slimBagItemForSync),
  }));
}

/** true, если предмет пришёл из облака «сырьём» и ждёт пересчёта. */
function needsRehydration(item: CosmeticBagItem): boolean {
  return (!item.ingredients || item.ingredients.length === 0) && isRehydratable(item);
}

/**
 * Досчитывает состав средств, пришедших из облака «сырьём»: id → ингредиенты.
 * Ошибки парсинга некритичны: предмет останется без разбора, UI покажет
 * «состав не распознан» (штатное поведение для битого INCI).
 */
export async function parseMissingIngredients(
  items: CosmeticBagItem[],
): Promise<Map<string, ParsedComposition>> {
  const parsed = new Map<string, ParsedComposition>();
  const pending = new Map(items.filter(needsRehydration).map((item) => [item.id, item]));
  if (pending.size === 0) return parsed;

  // Динамический импорт: localAnalysisService тяжёлый (COSING), и это
  // гарантирует отсутствие циклических импортов store → sync → analyzer.
  const { parseRawCompositionLocally } = await import('./localAnalysisService');
  await Promise.all(
    [...pending.values()].map(async ({ id, rawComposition }) => {
      try {
        const { ingredients } = await parseRawCompositionLocally(rawComposition!);
        parsed.set(id, { rawComposition: rawComposition!, ingredients });
      } catch {
        /* предмет останется без разбора */
      }
    }),
  );
  return parsed;
}

interface ParsedComposition {
  rawComposition: string;
  ingredients: CosmeticBagItem['ingredients'];
}

/**
 * Вкладывает посчитанный состав туда, где его всё ещё нет. Если за время расчёта
 * состав средства исправили, старый результат не подходит. Без изменений
 * возвращает тот же массив.
 */
export function withIngredients(
  items: CosmeticBagItem[],
  parsed: Map<string, ParsedComposition>,
): CosmeticBagItem[] {
  let changed = false;
  const next = items.map((item) => {
    const hit = parsed.get(item.id);
    if (!hit || !needsRehydration(item) || hit.rawComposition !== item.rawComposition) return item;
    changed = true;
    return { ...item, ingredients: hit.ingredients };
  });
  return changed ? next : items;
}
