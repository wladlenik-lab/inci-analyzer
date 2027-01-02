/**
 * Подборка не тает: место скрытого занимает следующее из запаса, а соседи не двигаются.
 *
 * `given` помнит, кто кого заменил. Поэтому отмена возвращает карточку на её же место, а
 * вторая замена в ряду не перетасовывает первую.
 */
export function keepFilled<T>(
  slots: readonly T[],
  spare: readonly T[],
  idOf: (item: T) => string,
  isGone: (item: T) => boolean,
  given: Map<string, T>,
): T[] {
  const taken = new Set([...slots, ...given.values()].map(idOf));
  return slots.flatMap((slot) => {
    let item = slot;
    while (isGone(item)) {
      let next = given.get(idOf(item));
      if (!next) {
        next = spare.find((candidate) => !taken.has(idOf(candidate)) && !isGone(candidate));
        if (!next) return [];
        taken.add(idOf(next));
        given.set(idOf(item), next);
      }
      item = next;
    }
    return [item];
  });
}
