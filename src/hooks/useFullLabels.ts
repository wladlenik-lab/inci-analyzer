import { useEffect } from 'react';
import { fullLabel, needsFullLabel } from '../services/match/bagCatalog';
import { useAppStore } from '../store';

/** Уже спрашивали в этом запуске: ушедшее из каталога второй раз не ищем. */
const asked = new Set<string>();

/** Тихо обновляет составы средств, сохранённых из прежнего каталога. */
export function useFullLabels(): void {
  const bag = useAppStore((s) => s.cosmeticBag);
  const update = useAppStore((s) => s.updateCosmeticBag);
  useEffect(() => {
    for (const item of bag) {
      if (!needsFullLabel(item) || asked.has(item.id)) continue;
      asked.add(item.id);
      fullLabel(item).then(
        (changes) => changes && update(item.id, changes),
        // Каталог не загрузился: попробуем при следующем открытии экрана.
        () => asked.delete(item.id),
      );
    }
  }, [bag, update]);
}
