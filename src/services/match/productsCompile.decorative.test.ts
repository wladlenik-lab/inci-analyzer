/**
 * Декоративный отсев должен отсеивать косметику, а не всё подряд.
 *
 * Критерий — слова в названии, и именно здесь подстрочный поиск опасен: «тени»
 * внутри «растений» молча убирало увлажняющий крем из подбора. Для кириллицы
 * граница слова делается через `(?<![\p{L}])` (в JS `\w` — только ASCII), тест
 * сторожит и синтетические формулировки, и живые данные каталога.
 */
import { describe, expect, it } from 'vitest';
import {
  isDecorativeCosmetic,
  isFragranceProduct,
  isNonCareProduct,
  isHairDyeFormula,
  isHairDyeProduct,
} from './productsCompile';
import { loadProductDb } from './productDb';

const byName = (name: string, brand = 'Brand') => isDecorativeCosmetic({ b: brand, n: name });

describe('isDecorativeCosmetic — границы слова', () => {
  it('ловит декоративные средства по названию', () => {
    expect(byName('Long-wear cream shadow stick', 'Bobbi Brown')).toBe(true);
    expect(byName('Тени для век сатиновые')).toBe(true);
    expect(byName('Помада увлажняющая')).toBe(true);
    expect(byName('Тональный флюид')).toBe(true);
    expect(byName('Mineral face powder')).toBe(true);
  });

  it('не трогает уход, где слово-маркер спрятано внутри другого слова', () => {
    expect(byName('Крем увлажняющий с экстрактом растений')).toBe(false);
    expect(byName('Сыворотка с ниацинамидом')).toBe(false);
    expect(byName('Пенка для умывания мягкая')).toBe(false);
  });

  it('кура-позиции не перепроверяются по названию', () => {
    expect(
      isDecorativeCosmetic({ b: 'Round Lab', n: 'Dokdo Cleanser', face: { category: 'cleanser' } }),
    ).toBe(false);
  });
});

describe('isDecorativeCosmetic на живом каталоге', () => {
  it('отсеивает декоративное и не съедает названия со словом-ловушкой', async () => {
    const db = await loadProductDb();
    const flagged = db.products.filter((p) => isDecorativeCosmetic(p));

    // Санити: фильтр реально что-то отсеивает, иначе проверка пустая.
    expect(flagged.length).toBeGreaterThan(0);
    // Ни одна отсеянная карточка не может содержать слово, где маркер — лишь
    // часть другого слова: это был бы ложный отсев ухода.
    const trap = /растени|нарастени|удовлетвор|облегчен|соответств|проблем|оттен/i;
    const wrong = flagged.filter((p) => trap.test(`${p.b} ${p.n}`));
    expect(wrong.map((p) => `${p.b} ${p.n}`)).toEqual([]);
  });
});

const byFragrance = (name: string, brand = 'Brand') => isFragranceProduct({ b: brand, n: name });

describe('isFragranceProduct — аромат не должен притворяться уходом', () => {
  it('ловит духи, как бы каталог их ни категоризировал', () => {
    expect(byFragrance('Eternity Amber Essence for Women Parfum Intense', 'Calvin Klein')).toBe(
      true,
    );
    expect(byFragrance('Eau de Toilette Blossom', 'Nivea')).toBe(true);
    expect(byFragrance('Парфюмерная вода No.5')).toBe(true);
    expect(byFragrance('Духи с мускусом')).toBe(true);
  });

  it('не трогает реальные средства, у которых в названии есть слово-аромат', () => {
    // Несмываемый уход для волос и солнцезащитный спрей для тела — это уход.
    expect(byFragrance('Hair Perfume', 'DZL')).toBe(false);
    expect(byFragrance('Body Spray Solare SPF', 'near your')).toBe(false);
    // «Sans parfum» = «без отдушки»: косметика, а не аромат.
    expect(byFragrance('Baume sans parfum')).toBe(false);
    expect(byFragrance('Fragrance free body lotion')).toBe(false);
  });

  /**
   * Пересмотр решения 15.10.2026. Раньше карточка «Calvin Klein Cotton Musk
   * Hair & Body Perfume Mist» считалась уходом только потому, что в названии
   * есть «hair» (это и было зафиксировано тестом). Замер живых ответов показал
   * обратное: карточка сидит на полке `hair` и попадает в подбор «крем для
   * волос» (205 ответов), где человек ищет средство ухода, а не парфюм для
   * тела. Новое правило узкое: аромат отсекается только когда название говорит
   * «body» — «Hair Perfume» (несмываемый аромат-уход для волос) остаётся.
   */
  it('парфюм «для тела и волос» — всё-таки парфюм, а не уход', () => {
    expect(byFragrance('Cotton Musk Hair & Body Perfume Mist', 'Calvin Klein')).toBe(true);
    // Граница решения: без слова «body» волосной аромат-уход не отсекается.
    expect(byFragrance('Hair Perfume', 'DZL')).toBe(false);
  });

  it('кура-позиции не перепроверяются по названию', () => {
    expect(isFragranceProduct({ b: 'Chanel', n: 'Coco Parfum', face: { category: 'cream' } })).toBe(
      false,
    );
  });

  it('isNonCareProduct — один ответ для декоративки и ароматов', () => {
    expect(isNonCareProduct({ b: 'Bobbi Brown', n: 'Long-wear cream shadow stick' })).toBe(true);
    expect(isNonCareProduct({ b: 'Calvin Klein', n: 'Amber Essence Parfum Intense' })).toBe(true);
    expect(isNonCareProduct({ b: 'CeraVe', n: 'Hydrating Cleanser' })).toBe(false);
  });

  it('в каталоге ароматов не осталось', async () => {
    const db = await loadProductDb();
    expect(db.products.filter((p) => isFragranceProduct(p)).map((p) => p.n)).toEqual([]);
  });
});

describe('isHairDyeProduct — краска не уход', () => {
  it('узнаёт перманентную краску на разных языках', () => {
    expect(isHairDyeProduct({ b: 'Wella', n: 'Koleston Intense Saç Boyası 7/17' })).toBe(true);
    expect(isHairDyeProduct({ b: 'Green Therapy', n: 'Hair Dye Cream 6.3' })).toBe(true);
    expect(isHairDyeProduct({ b: 'biokap', n: 'tinta per capelli' })).toBe(true);
    expect(isHairDyeProduct({ b: 'Revlon', n: 'ColorSilk Beautiful Color 51' })).toBe(true);
    expect(isHairDyeProduct({ b: 'Garnier', n: 'Coloration permanente Blonde' })).toBe(true);
  });

  it('НЕ трогает уход с защитой цвета — иначе «шампунь для защиты цвета» исчез бы из подбора', () => {
    expect(isHairDyeProduct({ b: 'Elvive', n: 'Color Vive Shampoo protector' })).toBe(false);
    expect(isHairDyeProduct({ b: "L'Oréal", n: 'Elseve Color Vive Mor Şampuan' })).toBe(false);
    expect(isHairDyeProduct({ b: 'Omia', n: 'Balsamo per capelli colorati con mirtillo' })).toBe(
      false,
    );
    expect(isHairDyeProduct({ b: 'Brand', n: 'Шампунь для защиты цвета' })).toBe(false);
    expect(isNonCareProduct({ b: 'Elvive', n: 'Color Vive Shampoo protector' })).toBe(false);
  });

  it('курированная карточка не отсекается правилом', () => {
    expect(isHairDyeProduct({ b: 'Wella', n: 'Koleston Kit', face: { category: 'hair' } })).toBe(
      false,
    );
  });

  it('красок в каталоге нет ни по названию, ни по составу', async () => {
    const db = await loadProductDb();
    const dyes = db.products.filter((p) => isHairDyeProduct(p) || isHairDyeFormula(p.ci));
    expect(dyes.map((p) => `${p.b} ${p.n}`)).toEqual([]);
  });

  it('окислительный краситель в составе выдаёт краску под любым названием', () => {
    expect(isHairDyeFormula(['aqua', 'glycerin', 'p-phenylenediamine'])).toBe(true);
    expect(isHairDyeFormula(['aqua', 'panthenol', 'hydrogen peroxide'])).toBe(false);
  });
});
