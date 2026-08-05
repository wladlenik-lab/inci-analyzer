/**
 * Ф4: выравнивание токенов при фильтрации.
 *
 * Регрессия: `normalizeInci` отбрасывает токены, чья нормализованная форма
 * пуста/≤ 2 символов (например «(Aqua)» → «»), а `originalTokens` из
 * `splitInci` строился без этой фильтрации → индексы rawNames и
 * originalTokens смещались, и declared-доза доставалась не тому ингредиенту.
 *
 * Тест идёт против РЕАЛЬНОГО пайплайна (без моков): роутер + COSING-БД.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { analyzeProductWithRouter } from './ProductAnalyzerRouter';
import { loadCosingData, isCosingLoaded } from './cosingLoader';
import type { UserProfile, Subcategory } from '../types';

const defaultProfile: UserProfile = {
  firstName: '', lastName: '', age: undefined, gender: '',
  skinType: 'normal', sensitivity: 'low', concerns: [], allergies: [],
  pregnancy: false, strictMode: false,
  hairType: undefined, hairThickness: undefined, hairDensity: undefined,
  scalpType: undefined, hairPorosity: undefined, colorTreated: undefined,
  hairConcerns: [],
  showUnknownIngredients: true, concentrationUnit: 'percent',
  showConflicts: true, language: 'ru', theme: 'system', haptics: true,
  appLockEnabled: false, appLockPinHash: '',
} as unknown as UserProfile;

const makeType = (id: string, title: string): Subcategory =>
  ({ id, title, description: '', icon: '', type: 'face' }) as unknown as Subcategory;

describe('Ф4: токен «(Aqua)» не смещает индексы rawNames/originalTokens', () => {
  beforeAll(async () => {
    if (!isCosingLoaded()) await loadCosingData();
  });

  it('состав «Water, (Aqua), Glycerin 5%» — Glycerin получает declared 5%', async () => {
    const result = await analyzeProductWithRouter({
      rawComposition: 'Water, (Aqua), Glycerin 5%',
      productType: makeType('serum', 'Сыворотка'),
      profile: defaultProfile,
    });

    const glycerin = result.ingredients.find((i) => i.name.toLowerCase().includes('glycerin'));
    expect(glycerin).toBeDefined();
    expect(glycerin!.concentration).toBe('5%');

    const detected = result.concentrationAnalysis?.detected ?? [];
    const glycerinDetected = detected.find((d) => d.ingredient.toLowerCase().includes('glycerin'));
    expect(glycerinDetected?.rawValue).toBe('5%');
    // «(Aqua)» не должен оставлять «призрачного» ингредиента
    expect(result.ingredients).toHaveLength(2);
  });
});
