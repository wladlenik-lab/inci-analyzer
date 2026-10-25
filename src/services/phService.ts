/**
 * pH Compatibility Service — Phase 4.2
 *
 * Логика проверки совместимости ингредиентов на основе их оптимального pH.
 * Например: Витамин C (низкий pH) + Ниацинамид (нейтральный pH).
 */

import { Ingredient } from '../types';
import { IngredientDBEntry } from '../data/ingredientsDatabase';

export interface PHConflict {
  ingredient1: string;
  ingredient2: string;
  ph1: number | string;
  ph2: number | string;
  severity: 'critical' | 'warning' | 'info';
  message: string;
}

/** Типичные диапазоны pH для групп ингредиентов */
export const PH_MAP: Record<string, { min: number; max: number; label: string }> = {
  'ascorbic acid': { min: 2.5, max: 3.5, label: 'Низкий pH (кислый)' },
  'l-ascorbic acid': { min: 2.5, max: 3.5, label: 'Низкий pH (кислый)' },
  'glycolic acid': { min: 3.0, max: 4.0, label: 'Низкий pH (кислый)' },
  'lactic acid': { min: 3.5, max: 4.5, label: 'Низкий pH (кислый)' },
  'salicylic acid': { min: 3.0, max: 4.0, label: 'Низкий pH (кислый)' },
  niacinamide: { min: 5.0, max: 7.0, label: 'Нейтральный pH' },
  retinol: { min: 5.5, max: 6.5, label: 'Нейтральный pH' },
  peptide: { min: 5.0, max: 7.0, label: 'Нейтральный pH' },
  ceramide: { min: 5.0, max: 7.0, label: 'Нейтральный pH' },
  'hyaluronic acid': { min: 5.0, max: 8.0, label: 'Широкий диапазон' },
};

/**
 * Зона pH актива по кураторскому реестру — тем же правилом точного имени, а
 * затем подстроки, что и внутри `checkPHConflicts`. Наружу она отдана затем,
 * чтобы аудит сверял заявление бренда о pH с теми же зонами, что видит движок,
 * а не со своей копией правил.
 */
export function phZoneFor(name: string): { min: number; max: number; label: string } | null {
  const lower = name.toLowerCase();
  if (PH_MAP[lower]) return PH_MAP[lower]!;
  for (const [key, value] of Object.entries(PH_MAP)) {
    if (lower.includes(key)) return value;
  }
  return null;
}

/**
 * Активы, чья рабочая зона целиком вне диапазона, который заявил бренд. Это
 * не «конфликт» в смысле движка, а расхождение между этикеткой и формулой:
 * если бренд пишет «pH 5.5», а гликолевая кислота требует 3.0–4.0, заявление
 * либо про другое средство, либо про другую редакцию.
 */
export function phZoneClashes(
  declared: [number, number],
  names: string[],
): Array<{ name: string; min: number; max: number; label: string }> {
  const out: Array<{ name: string; min: number; max: number; label: string }> = [];
  for (const name of names) {
    const zone = phZoneFor(name);
    if (!zone) continue;
    if (zone.max < declared[0] || zone.min > declared[1]) {
      out.push({ name, ...zone });
    }
  }
  return out;
}

/**
 * Проверка конфликтов pH в одном продукте
 */
export function checkPHConflicts(
  ingredients: Ingredient[],
  _dbMap: Map<string, IngredientDBEntry>,
): PHConflict[] {
  const conflicts: PHConflict[] = [];
  const foundActivesWithPH: Array<{
    name: string;
    ph: { min: number; max: number; label: string };
  }> = [];

  // Собираем ингредиенты, для которых у нас есть данные по pH
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();

    // Прямое совпадение
    if (PH_MAP[name]) {
      foundActivesWithPH.push({ name: ing.name, ph: PH_MAP[name] });
      continue;
    }

    // Поиск по подстроке (например, "glycolic acid" в "7% glycolic acid")
    for (const [key, val] of Object.entries(PH_MAP)) {
      if (name.includes(key)) {
        foundActivesWithPH.push({ name: ing.name, ph: val });
        break;
      }
    }
  }

  // Сравниваем пары на предмет сильного расхождения pH
  for (let i = 0; i < foundActivesWithPH.length; i++) {
    for (let j = i + 1; j < foundActivesWithPH.length; j++) {
      const a = foundActivesWithPH[i];
      const b = foundActivesWithPH[j];

      // Если диапазоны не пересекаются и разница велика
      const noOverlap = a.ph.max < b.ph.min || b.ph.max < a.ph.min;

      if (noOverlap) {
        // Проверяем критичность (например, кислый Витамин С + нейтральные пептиды)
        const isAcidicA = a.ph.max <= 4.5;
        const isAcidicB = b.ph.max <= 4.5;
        const isNeutralA = a.ph.min >= 5.0;
        const isNeutralB = b.ph.min >= 5.0;

        if ((isAcidicA && isNeutralB) || (isAcidicB && isNeutralA)) {
          conflicts.push({
            ingredient1: a.name,
            ingredient2: b.name,
            ph1: `${a.ph.min}-${a.ph.max}`,
            ph2: `${b.ph.min}-${b.ph.max}`,
            severity: 'warning',
            message: `${a.name} (${a.ph.label}) и ${b.name} (${b.ph.label}) требуют разного pH для эффективности. Их совместное использование в одной формуле может снизить эффективность одного из них.`,
          });
        }
      }
    }
  }

  return conflicts;
}
