/**
 * faceTypes.hairGoals.test.ts — словарь hair-целей обязан совпадать с анкетой.
 *
 * `HAIR_GOALS` в faceTypes дублирует id целей из `GOALS` (match-goals.ts),
 * потому что типам нужен literal-union. Дубль без проверки разъезжается молча:
 * новая цель в анкете не попадала бы в текстовый поиск, пилюли и ссылки.
 */
import { describe, it, expect } from 'vitest';
import { HAIR_GOALS, FACE_GOALS, isHairGoal } from './faceTypes';
import { GOALS } from '../../data/match-goals';

const hairGoalsInCatalog = GOALS.filter((g) => g.categories.includes('hair')).map((g) => g.id);

describe('HAIR_GOALS', () => {
  it('в точности повторяет hair-цели из GOALS', () => {
    expect([...HAIR_GOALS].sort()).toEqual([...hairGoalsInCatalog].sort());
  });

  it('не пересекается с целями лица', () => {
    const overlap = (HAIR_GOALS as readonly string[]).filter((id) =>
      (FACE_GOALS as readonly string[]).includes(id),
    );
    expect(overlap).toEqual([]);
  });

  it('у каждой hair-цели есть курированные маркеры — иначе совпадение было бы выдумкой', () => {
    for (const id of HAIR_GOALS) {
      const goal = GOALS.find((g) => g.id === id);
      expect(goal, `цель ${id} отсутствует в GOALS`).toBeTruthy();
      expect((goal?.markers ?? []).length, `у ${id} нет маркеров`).toBeGreaterThan(0);
    }
  });

  it('isHairGoal отличает волосные цели от лицевых', () => {
    expect(isHairGoal('hair-dandruff')).toBe(true);
    expect(isHairGoal('lines')).toBe(false);
    expect(isHairGoal('mystery')).toBe(false);
  });
});
