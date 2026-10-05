/**
 * EU-аллергены обязаны доходить до пользователя.
 *
 * Регрессия, которую нашёл аудит на реальных составах: средство с Linalool и
 * Limonene (оба — обязательные к декларации в ЕС аллергены) получало пустой
 * `warnings` и карточку «Формула чистая: спорных компонентов не найдено».
 * Причина: специализированные анализаторы и рутер этот факт не выдавали вовсе,
 * а строка legacy-ветки оседала в `warnings`, который не читает ни один
 * рендерящийся компонент.
 */
import { describe, expect, it } from 'vitest';
import { analyzeProductWithRouter } from '../ProductAnalyzerRouter';
import { buildNarrative } from './index';
import { ATTENTION_GROUPS, ATTENTION_CLEAN } from './pools/attention';
import { ATTENTION_GROUPS_EN, ATTENTION_CLEAN_EN } from './pools/attentionEn';
import type { Subcategory, UserProfile } from '../../types';

const baseProfile = {
  skinType: 'sensitive',
  concerns: [],
  pregnancy: false,
  sensitivity: 'high',
  language: 'ru',
  hairType: 'wavy',
  hairPorosity: 'medium',
  curlType: '2b',
  scalpType: 'normal',
  hairThickness: 'medium',
  colorTreated: false,
  hairConcerns: [],
  allergies: [],
} as unknown as UserProfile;

// Реальный состав маски Kérastase Resistance (Ciment-Thermique): в конце списка
// Linalool и Limonene — те самые аллергены из EU-списка.
const ALLERGEN_INCI =
  'Aqua, Cetearyl Alcohol, Behentrimonium Chloride, Amodimethicone, Cetyl Esters, Hydroxyethylcellulose, Citric Acid, 2-Oleamido-1,3-Octadecanediol, Sodium Benzoate, Phenoxyethanol, Linalool, Limonene';

const sub: Subcategory = {
  id: 'hair_mask',
  title: 'Маска для волос',
  description: '',
  icon: 'x',
  type: 'hair',
};

async function analyze(language: 'ru' | 'en') {
  const result = await analyzeProductWithRouter({
    rawComposition: ALLERGEN_INCI,
    productType: sub,
    profile: { ...baseProfile, language } as UserProfile,
  });
  return {
    result,
    narrative: buildNarrative(result, { ...baseProfile, language } as UserProfile, []),
  };
}

describe('аллергены в пользовательском выводе', () => {
  it('рутер возвращает аллергены как структурированное поле', async () => {
    const { result } = await analyze('ru');
    const names = (result.allergens ?? []).map((n) => n.toLowerCase());
    expect(names).toContain('linalool');
    expect(names).toContain('limonene');
  });

  it('секция «на что обратить внимание» говорит про аллергены, а не «формула чистая»', async () => {
    const { narrative } = await analyze('ru');
    const titles = narrative.attention.map((a) => a.title);
    expect(ATTENTION_GROUPS.allergen.titles.some((t) => titles.includes(t))).toBe(true);
    for (const clean of ATTENTION_CLEAN) expect(titles).not.toContain(clean);
  });

  it('EN-копия карточки существует и не выдаёт «чисто»', async () => {
    const { narrative } = await analyze('en');
    const titles = narrative.attention.map((a) => a.title);
    expect(ATTENTION_GROUPS_EN.allergen.titles.some((t) => titles.includes(t))).toBe(true);
    for (const clean of ATTENTION_CLEAN_EN) expect(titles).not.toContain(clean);
  });

  /**
   * Пулы — зеркальные по построению: расхождение наберётся незаметно (копировали
   * только RU), а EN-пользователь получит пустую карточку вместо текста.
   */
  it('RU- и EN-пулы attention-групп совпадают по составу и длине вариантов', () => {
    expect(Object.keys(ATTENTION_GROUPS_EN).sort()).toEqual(Object.keys(ATTENTION_GROUPS).sort());
    for (const [key, ru] of Object.entries(ATTENTION_GROUPS)) {
      const en = ATTENTION_GROUPS_EN[key];
      expect(en.titles.length, `EN titles: ${key}`).toBe(ru.titles.length);
      expect(en.bodies.length, `EN bodies: ${key}`).toBe(ru.bodies.length);
      expect(en.actions.length, `EN actions: ${key}`).toBe(ru.actions.length);
    }
  });
});
