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
 * Ре-гидратация: досчитывает ingredients из rawComposition для slim-предметов.
 * Возвращает ТОТ ЖЕ массив (по ссылке), если пересчитывать нечего — callers
 * используют это как sentinel, чтобы не дёргать store зря.
 * Ошибки парсинга некритичны: предмет останется без разбора, UI покажет
 * «состав не распознан» (штатное поведение для битого INCI).
 */
export async function rehydrateBagItems(items: CosmeticBagItem[]): Promise<CosmeticBagItem[]> {
  if (!items.some(needsRehydration)) return items;

  // Динамический импорт: localAnalysisService тяжёлый (COSING), и это
  // гарантирует отсутствие циклических импортов store → sync → analyzer.
  const { parseRawCompositionLocally } = await import('./localAnalysisService');

  const parsed = new Map<string, CosmeticBagItem['ingredients']>();
  await Promise.all(
    items.filter(needsRehydration).map(async (item) => {
      try {
        const { ingredients } = await parseRawCompositionLocally(item.rawComposition!);
        parsed.set(item.id, ingredients);
      } catch {
        /* предмет останется без разбора */
      }
    }),
  );

  if (parsed.size === 0) return items;
  return items.map((item) =>
    parsed.has(item.id) ? { ...item, ingredients: parsed.get(item.id)! } : item,
  );
}

/** Ре-гидратация предметов во всех карточках сценариев. */
export async function rehydrateScenarios(scenarios: RoutineScenario[]): Promise<RoutineScenario[]> {
  if (!scenarios.some((s) => (s.items ?? []).some(needsRehydration))) return scenarios;

  const rehydrated: RoutineScenario[] = [];
  for (const scenario of scenarios) {
    const items = await rehydrateBagItems(scenario.items ?? []);
    rehydrated.push(items === scenario.items ? scenario : { ...scenario, items });
  }
  return rehydrated;
}
