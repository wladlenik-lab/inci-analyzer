import { describe, expect, it } from 'vitest';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';
import file from '../../data/ingredient-cards.json';
import { PROBLEMS_LIST } from '../../screens/profile/data';
import {
  CONCERN_GOALS,
  findCards,
  getIngredientCard,
  isActiveCard,
  listIngredientCards,
  warningsFor,
} from './ingredientCards';
import { parseCards } from './ingredientSource';
import { plainRole } from './plainRole';
import { CARE_GOALS, type CardSource } from './types';

const card = (name: string, lang: 'ru' | 'en' = 'ru') =>
  getIngredientCard(name, null, lang, (role) => `справка: ${role}`);

describe('карточка компонента', () => {
  it.each([
    ['Niacinamide', 'Ниацинамид', null],
    ['NICOTINAMIDE', 'Ниацинамид', 'Nicotinamide'],
    ['Panthenol (Vitamin B5)', 'Пантенол', 'Panthenol (Vitamin B5)'],
    ['Sodium Ascorbate', 'Антиоксиданты из растений', null],
  ])('%s находит свой текст', async (asked, name, inci) => {
    const found = await card(asked);
    expect(found.name).toBe(name);
    if (inci) expect(found.inci).toBe(inci);
    expect(found.written).toBe(true);
    expect(found.how).toBeTruthy();
  });

  it('о незнакомом говорит коротко, по назначению', async () => {
    expect(await card('Zingiber Cassumunar Root Oil')).toMatchObject({
      what: 'справка: oil',
      written: false,
      goals: [],
    });
  });

  it('по-английски имя и текст английские', async () => {
    const found = await card('ascorbic acid', 'en');
    expect(found.name).toBe('Vitamin C');
    expect(found.what).not.toMatch(/[а-я]/i);
    expect(found.dose).toBe('10-20 %');
  });

  it('предупреждения берутся из реестра и правил, а не из текста', () => {
    expect(warningsFor('Retinol', null)).toContain('pregnancyUnsafe');
    expect(warningsFor('Glycerin', { allergenFlag: false } as IngredientDBEntry)).toEqual([]);
    expect(
      warningsFor('Lilial', { prohibitedFlag: true, allergenFlag: true } as IngredientDBEntry),
    ).toEqual(['banned', 'allergen']);
  });
});

describe('справочник', () => {
  const cards = Object.entries(file.cards as Record<string, CardSource>);

  it('у активов есть всё: как работает, зачем, цели; целей без компонентов нет', () => {
    expect(cards.filter(([, { h }]) => h).length).toBeGreaterThan(220);
    for (const [key, { h, u, g, w, e }] of cards) {
      expect(w.length, key).toBeGreaterThan(30);
      expect(e.length, key).toBeGreaterThan(15);
      if (h) expect(Boolean(u && g?.length), key).toBe(true);
    }
    const used = new Set(cards.flatMap(([, { g }]) => g ?? []));
    expect([...CARE_GOALS].filter((goal) => !used.has(goal))).toEqual([]);
  });

  it('цели анкеты ведут к целям карточек', () => {
    for (const { id } of PROBLEMS_LIST) expect(CONCERN_GOALS[id], id).toBeTruthy();
  });

  it.each([
    ['ниацин', 'niacinamide'],
    ['ретинол', 'retinol'],
    ['салициловую', 'salicylic acid'],
    ['bha', 'salicylic acid'],
    ['витамин с', 'ascorbic acid'],
    ['squalane', 'squalane'],
    ['церамиды', 'ceramide np'],
  ])('поиск «%s»', async (query, id) => {
    const list = await listIngredientCards('ru');
    expect(findCards(list, query)[0]?.id).toBe(id);
    expect(list.filter(isActiveCard).length).toBeLessThan(list.length);
  });
});

describe('назначение по имени', () => {
  it.each([
    ['CI 42090', 'colorant'],
    ['Cetyl PEG/PPG-10/1 Dimethicone', 'silicone'],
    ['Propylparaben', 'preservative'],
    ['Sodium Laureth Sulfate', 'surfactant'],
    ['Polyquaternium-44', 'conditioner'],
    ['PEG-25 Hydrogenated Castor Oil', 'emulsifier'],
    ['Acrylates/Vinyl Isodecanoate Crosspolymer', 'thickener'],
    ['Lactobacillus/Oat Ferment', 'ferment'],
    ['Passiflora Edulis Seed Oil', 'oil'],
    ['Bambusa Vulgaris Leaf Extract', 'extract'],
    ['Tetrapeptide-30', 'peptide'],
  ])('%s — %s', (name, role) => {
    expect(plainRole(name)).toBe(role);
  });

  it('неизвестное имя берёт категорию реестра, а без неё — основа', () => {
    expect(plainRole('Foo', { category: 'humectant' })).toBe('humectant');
    expect(plainRole('Foo')).toBe('base');
  });
});

describe('исходники карточек', () => {
  const text = `=== urea
также: carbamide, 1,2-hexanediol
роль: humectant
цели: hydration, scalp
доза: 2-10 %
en: Urea | Hydrates skin.
# Мочевина
Что это.

Как
работает.

Зачем.
`;
  it('разбирает поля и абзацы', () => {
    const [draft] = parseCards(text, 'x.md');
    expect(draft).toMatchObject({
      key: 'urea',
      same: ['carbamide', '1,2-hexanediol'],
      card: { n: 'Мочевина', r: 'humectant', d: '2-10 %', h: 'Как работает.', en: 'Urea' },
    });
  });
  it('чужая роль или цель останавливает сборку', () => {
    expect(() => parseCards(text.replace('humectant', 'чудо'), 'x.md')).toThrow('роли');
    expect(() => parseCards(text.replace('scalp', 'рост'), 'x.md')).toThrow('цели');
  });
});
