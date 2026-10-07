/**
 * Механизм: карта резолвинга обязана отдавать запись и по её собственному имени.
 *
 * Проверяется на синтетическом индексе — не на COSING, чтобы тест не зависел от
 * того, сколько химических синонимов окажется в реестре завтра. Потребители
 * (universalScore, productActions, дозы) ищут по `normalizeIngredientName(ing.name)`,
 * а `ing.name` = `entry.name`; если в реестре лежит IUPAC-синоним, поиск по
 * «введённому» ключу промахивается и известный ингредиент карается как
 * неизвестный.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { initializeIngredientsCache, resolveIngredients } from './cosingResolver';
import { normalizeIngredientName } from '../data/ingestRegistry';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';

const entry = (name: string, aliases: string[] = []): IngredientDBEntry =>
  ({
    name,
    aliases,
    category: 'preservative',
    rating: 'good',
    pregnancySafe: true,
    comedogenic: 0,
    functions: [],
    conflicts: [],
    synergies: [],
    skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
    uvFilterGeneration: null,
    typicalConcentration: '',
    description: '',
    source: 'test',
  }) as unknown as IngredientDBEntry;

const SYNTHETIC: IngredientDBEntry[] = [
  // Запись с химическим синонимом в `name`, достижимая по обычному INCI.
  entry('2-Phenoxyethanol', ['phenoxyethanol']),
  // Обычная запись: имя совпадает с запросом (дублирующего ключа быть не должно).
  entry('GLYCERIN'),
  // Другая запись, чьё имя нормализуется в тот же ключ, что и запрос — проверка,
  // что канонический ключ не затирает результат другого запроса.
  entry('SALICYLIC ACID', ['salicylic acid']),
];

describe('канонический ключ карты резолвинга', () => {
  afterEach(() => {
    // Индекс модуля — глобальный: вернуть пустоту, чтобы не протечь в другие тесты.
    initializeIngredientsCache([]);
  });

  it('запись находится и по введённому имени, и по имени самой записи', () => {
    initializeIngredientsCache(SYNTHETIC);
    const map = resolveIngredients(['phenoxyethanol', 'glycerin', 'salicylic acid']);

    const phen = map.get('phenoxyethanol');
    expect(phen).toBeDefined();
    expect(phen!.name).toBe('2-Phenoxyethanol');
    // Именно этот ключ использует скорер, взяв ing.name (= имя записи).
    expect(map.get(normalizeIngredientName(phen!.name))).toBe(phen);
  });

  it('имя, совпадающее с запросом, не создаёт второго ключа', () => {
    initializeIngredientsCache(SYNTHETIC);
    const map = resolveIngredients(['glycerin']);
    expect([...map.keys()]).toEqual(['glycerin']);
  });

  it('канонический ключ не перекрывает другой запрос', () => {
    initializeIngredientsCache(SYNTHETIC);
    const map = resolveIngredients(['phenoxyethanol', 'salicylic acid']);
    // Ключ «2 phenoxyethanol» принадлежит только записи про феноксиэтанол.
    expect(map.get(normalizeIngredientName('2-Phenoxyethanol'))?.name).toBe('2-Phenoxyethanol');
    expect(map.get('salicylic acid')?.name).toBe('SALICYLIC ACID');
    expect(map.get(normalizeIngredientName('SALICYLIC ACID'))?.name).toBe('SALICYLIC ACID');
  });

  it('нерезолвенное имя не получает ключ вообще', () => {
    initializeIngredientsCache(SYNTHETIC);
    const map = resolveIngredients(['completely unknown token']);
    expect(map.size).toBe(0);
  });
});
