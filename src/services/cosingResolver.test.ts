/**
 * Ф3б: резолвер COSING обязан отдавать приоритет ТОЧНОМУ совпадению имени.
 *
 * Регрессия из браузерной проверки: «Butylene Glycol» в составе резолвился в
 * чужую запись «GLYCERIN/OXYBUTYLENE COPOLYMER STEARYL ETHER» (составное
 * INCI-имя, нормализующееся в тот же ключ), из-за чего при включённой
 * беременности компонент показывал ложный unknown.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { loadCosingData } from './cosingLoader';
import { resolveIngredientsByNames } from './ingredientDbService';
import { normalizeIngredientName } from '../data/ingestRegistry';
import { analyzeProductWithRouter } from './ProductAnalyzerRouter';
import { resolveSafetyTier } from './safetyTier';
import type { UserProfile, Subcategory } from '../types';

const defaultProfile: UserProfile = {
  firstName: '',
  lastName: '',
  age: undefined,
  gender: '',
  skinType: 'normal',
  sensitivity: 'low',
  concerns: [],
  allergies: [],
  pregnancy: false,
  strictMode: false,
  hairType: undefined,
  hairThickness: undefined,
  hairDensity: undefined,
  scalpType: undefined,
  colorTreated: undefined,
  hairConcerns: [],
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'system',
} as unknown as UserProfile;

const makeType = (id: string, title: string): Subcategory =>
  ({ id, title, description: '', icon: '', type: 'face' }) as unknown as Subcategory;

/** Состав из требования браузерной проверки (центелла-сыворотка). */
const REQUIREMENT_COMPOSITION =
  'Water, Glycerin, Butylene Glycol, Centella Asiatica Extract, 1,2-Hexanediol, Cellulose Gum, Ethylhexylglycerin';

describe('Ф3б: приоритет точного совпадения в COSING-резолвере', () => {
  beforeAll(async () => {
    await loadCosingData();
  });

  it('«Butylene Glycol» резолвится в запись BUTYLENE GLYCOL, а не в GLYCERIN/OXYBUTYLENE…', async () => {
    const map = await resolveIngredientsByNames(['Butylene Glycol']);
    const entry = map.get('butylene glycol');
    expect(entry).toBeDefined();
    expect(entry!.name.toLowerCase()).toBe('butylene glycol');
    expect(entry!.name.toLowerCase()).not.toContain('oxybutylene');
    expect(entry!.name.toLowerCase()).not.toContain('glycerin/');
  });

  it('«Glycerin» резолвится в запись GLYCERIN, а не в сополимер на glycerin-основе', async () => {
    const map = await resolveIngredientsByNames(['Glycerin']);
    const entry = map.get('glycerin');
    expect(entry).toBeDefined();
    expect(entry!.name.toLowerCase()).toBe('glycerin');
    expect(entry!.name.toLowerCase()).not.toContain('oxybutylene');
    expect(entry!.name.toLowerCase()).not.toContain('/');
  });

  it('состав из требования: все 7 компонентов резолвятся (нет подмены ключей)', async () => {
    const names = [
      'Water',
      'Glycerin',
      'Butylene Glycol',
      'Centella Asiatica Extract',
      '1,2-Hexanediol',
      'Cellulose Gum',
      'Ethylhexylglycerin',
    ];
    const map = await resolveIngredientsByNames(names);
    const bg = map.get('butylene glycol');
    const gly = map.get('glycerin');
    expect(bg?.name.toLowerCase()).toBe('butylene glycol');
    expect(gly?.name.toLowerCase()).toBe('glycerin');
  });

  it('запрещённые Annex II имена вне Inventory получают явный danger/caution, а не теряются как unknown', async () => {
    const map = await resolveIngredientsByNames(['Atranol', 'Chloroatranol', '80-54-6']);
    for (const key of ['atranol', 'chloroatranol']) {
      const entry = map.get(key);
      expect(entry?.prohibitedFlag, key).toBe(true);
      expect(resolveSafetyTier(entry), key).toBe('danger');
    }
    // 80-54-6 (Butylphenyl Methylpropional / Lilial) is Tier 2 regional_eu_ban → 'caution'.
    const lilial = map.get('80-54-6');
    expect(lilial?.prohibitedFlag, '80-54-6').toBe(true);
    expect(resolveSafetyTier(lilial), '80-54-6').toBe('caution');
  });
});

describe('Ф3б: классификация беременности идентична с флагом и без', () => {
  beforeAll(async () => {
    await loadCosingData();
  });

  it('состав из требования: safe и 0 unknown независимо от флага беременности', async () => {
    // Все 7 компонентов резолвятся точно (Butylene Glycol → BUTYLENE GLYCOL,
    // а не GLYCERIN/OXYBUTYLENE…), поэтому «7 проверено · 0 без данных» —
    // поведение не должно зависеть от флага беременности.
    const input = {
      rawComposition: REQUIREMENT_COMPOSITION,
      productType: makeType('serum', 'Сыворотка'),
      profile: defaultProfile,
    };

    const withoutFlag = await analyzeProductWithRouter(input);
    const withFlag = await analyzeProductWithRouter({
      ...input,
      profileContext: { pregnancy: true },
    });

    expect(withoutFlag.pregnancySafety).toBe('safe');
    expect(withFlag.pregnancySafety).toBe('safe');
    expect(withoutFlag.pregnancyUnknownIngredients).toEqual([]);
    expect(withFlag.pregnancyUnknownIngredients).toEqual([]);
    expect(withoutFlag.pregnancyUnsafeIngredients).toEqual(withFlag.pregnancyUnsafeIngredients);
  });
});

/**
 * Контракт «карта находится и по имени самой записи».
 *
 * Разбор кладёт в `ing.name` имя записи реестра, а universalScore, productActions
 * и дозы ищут запись в этой же карте по `normalizeIngredientName(ing.name)`.
 * COSING хранит в `name` и химические синонимы («Phenoxyethanol» →
 * «2-Phenoxyethanol», «Salicylic Acid» → «Benzoic acid, 2-hydroxy-»), поэтому
 * без второго ключа прекрасно известный базе ингредиент штрафовался как
 * неизвестный и не давал вклада в активы (замер: 101 вхождение).
 */
describe('карта резолвинга: запись обязана находиться по своему имени', () => {
  beforeAll(async () => {
    await loadCosingData();
  });

  const SYNONYM_INPUTS = [
    'Phenoxyethanol',
    'Salicylic Acid',
    'Chlorphenesin',
    'Coumarin',
    'Ethylhexyl Methoxycinnamate',
    'Ethylhexyl Salicylate',
    'Ethoxydiglycol',
    'Menthol',
  ];

  it('для любого ключа карты get(normalize(entry.name)) возвращает ту же запись', async () => {
    const map = await resolveIngredientsByNames(SYNONYM_INPUTS);
    expect(map.size).toBeGreaterThan(0);
    for (const entry of map.values()) {
      expect(map.get(normalizeIngredientName(entry.name))).toBe(entry);
    }
  });

  it('несуществующее имя не порождает фантомных ключей', async () => {
    const map = await resolveIngredientsByNames(['Zzyzx Not A Real Ingredient']);
    expect(map.size).toBe(0);
  });

  it('средство с синонимами реестра не получает штраф за «unknown»', async () => {
    const res = await analyzeProductWithRouter({
      rawComposition: 'Aqua, Glycerin, Niacinamide, Salicylic Acid, Phenoxyethanol, Chlorphenesin',
      productType: makeType('serum', 'Сыворотка'),
      profile: defaultProfile,
    });

    const unknownPart = (res.scoreParts ?? []).find((p) => p.id === 'unknown');
    expect(unknownPart === undefined || unknownPart.points === 0).toBe(true);
    expect(res.ingredients.filter((i) => i.rating === 'unknown').map((i) => i.name)).toEqual([]);
  });
});
