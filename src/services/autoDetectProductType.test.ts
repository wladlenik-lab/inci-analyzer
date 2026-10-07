/**
 * Тесты autoDetectProductType — автоопределение типа продукта по INCI.
 * Кейс из пользовательского фидбека (11.08.2026): увлажняющий тонер с
 * цветочной водой и гиалуронкой распознавался как сыворотка.
 */

import { describe, it, expect } from 'vitest';
import { autoDetectProductType, detectedUvFilters } from './autoDetectProductType';

// Реальный состав пользовательского тонера (Aravia Hyaluron Filler Hydrating)
const USER_TONER =
  'Aqua, Centaurea Cyanus Flower Water, Glycerin, Phenoxyethanol, Betaine, ' +
  'Sodium Hyaluronate, Panthenol, Centella Asiatica Extract, Ethylhexylglycerin';

describe('autoDetectProductType', () => {
  it('распознаёт увлажняющий тонер с цветочной водой (фидбек-кейс)', () => {
    expect(autoDetectProductType(USER_TONER)).toBe('toner');
  });

  it('распознаёт тонер с гамамелисом', () => {
    expect(autoDetectProductType('Aqua, Hamamelis Virginiana Water, Glycerin')).toBe('toner');
  });

  it('распознаёт сыворотку с ниацинамидом', () => {
    expect(
      autoDetectProductType('Aqua, Niacinamide, Glycerin, Sodium Hyaluronate, Phenoxyethanol'),
    ).toBe('serum');
  });

  it('распознаёт очищение (ПАВы)', () => {
    expect(autoDetectProductType('Aqua, Coco-Glucoside, Cocamidopropyl Betaine, Glycerin')).toBe(
      'cleanser',
    );
  });

  it('распознаёт крем (эмоленты/окклюзивы)', () => {
    expect(autoDetectProductType('Aqua, Shea Butter, Squalane, Dimethicone, Ceramide NP')).toBe(
      'cream',
    );
  });

  it('распознаёт SPF по UV-фильтрам', () => {
    expect(autoDetectProductType('Aqua, Zinc Oxide, Titanium Dioxide, Glycerin')).toBe('spf');
  });

  it('возвращает other без сигналов', () => {
    expect(autoDetectProductType('Aqua, Glycerin, Phenoxyethanol')).toBe('other');
  });
});

/**
 * Регрессия на РЕАЛЬНЫХ солнцезащитных формулах (фидбек 05.10.2026): SPF
 * распознавался как сыворотка, потому что ключевые слова SPF знали только
 * минеральные и старые американские фильтры. Ниацинамид есть почти в каждой
 * SPF-формуле, и без реестра фильтров «сыворотка» побеждала.
 */
const RELIEF_SUN =
  'Water, Dibutyl Adipate, Propanediol, Diethylamino Hydroxybenzoyl Hexyl Benzoate, ' +
  'Polymethylsilsesquioxane, Ethylhexyl Triazone, Niacinamide, ' +
  'Methylene Bis-Benzotriazolyl Tetramethylbutylphenol, Coco-Caprylate/Caprate, ' +
  'Caprylyl Methicone, Diethylhexyl Butamido Triazone, Glycerin, Butylene Glycol, ' +
  'Oryza Sativa (Rice) Extract, 1,2-Hexanediol, Tocopherol';

const ANTHELIOS =
  'Aqua, Alcohol Denat., Diisopropyl Sebacate, Silica, Isopropyl Palmitate, ' +
  'Ethylhexyl Salicylate, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Dibutyl Adipate, ' +
  'Butyl Methoxydibenzoylmethane, Diethylhexyl Butamido Triazone, Dimethicone, ' +
  'Glyceryl Stearate, Drometrizole Trisiloxane, Caprylyl Glycol, Tocopherol';

describe('autoDetectProductType — современные UV-фильтры (реестр, не ключевые слова)', () => {
  it('узнаёт фильтры нового поколения в составе', () => {
    expect(detectedUvFilters(RELIEF_SUN).sort()).toEqual(
      ['Iscotrizinol', 'Tinosorb M', 'Uvinul A Plus', 'Uvinul T 150'].sort(),
    );
  });

  it('солнцезащитное средство с ниацинамидом — SPF, а не сыворотка', () => {
    expect(autoDetectProductType(RELIEF_SUN)).toBe('spf');
  });

  it("Anthelios UVMune (фильтры L'Oréal) — SPF", () => {
    expect(autoDetectProductType(ANTHELIOS)).toBe('spf');
  });

  it('тонированный минеральный санскрин — SPF', () => {
    expect(
      autoDetectProductType(
        'Aqua, Zinc Oxide, Titanium Dioxide, Caprylic/Capric Triglyceride, Glycerin, Iron Oxides',
      ),
    ).toBe('spf');
  });

  it('один фильтр в смываемом средстве не превращает его в SPF', () => {
    expect(
      autoDetectProductType(
        'Aqua, Sodium Laureth Sulfate, Glycerin, Cocamidopropyl Betaine, Ethylhexyl Triazone',
      ),
    ).toBe('cleanser');
  });

  it('один фильтр не перебивает ясную форму средства (тоник)', () => {
    expect(autoDetectProductType('Aqua, Rosa Damascena Flower Water, Ethylhexyl Triazone')).toBe(
      'toner',
    );
  });

  it('обычная сыворотка без фильтров остаётся сывороткой', () => {
    expect(
      autoDetectProductType(
        'Aqua, Niacinamide, Pentylene Glycol, Zinc PCA, Dimethyl Isosorbide, Xanthan Gum, Phenoxyethanol',
      ),
    ).toBe('serum');
  });

  it('не путает Zinc PCA с оксидом цинка', () => {
    expect(detectedUvFilters('Aqua, Niacinamide, Zinc PCA')).toEqual([]);
  });
});

/**
 * Формы, ставшие доступными после расширения `ProductType`. Раньше их было
 * нечем выразить: экран выбора предлагает «Эксфолиант», «Масло для лица»,
 * «Ретинол-средство», «Точечное средство», а косметичка и детектор умели
 * только «сыворотка»/«крем» — и разбор уходил в чужой анализатор.
 */
describe('autoDetectProductType — новые формы (exfoliant, retinol, spot_treatment, face_oil)', () => {
  it('раствор с несколькими кислотами — эксфолиант, а не сыворотка', () => {
    expect(
      autoDetectProductType(
        'Aqua, Glycolic Acid, Lactic Acid, Citric Acid, Salicylic Acid, Aloe Barbadensis Leaf Juice, Panthenol',
      ),
    ).toBe('exfoliant');
  });

  it('одна кислота в сыворотке не превращает её в эксфолиант', () => {
    // Граница «актив vs форма»: две кислоты — уже отшелушивание, одна — нет.
    expect(
      autoDetectProductType('Aqua, Niacinamide, Salicylic Acid, Zinc PCA, Pentylene Glycol'),
    ).toBe('serum');
  });

  it('«peeling» и «скраб» на этикетке — эксфолиант', () => {
    expect(autoDetectProductType('Aqua, Glycerin', 'Гоммаж-пилинг мягкий')).toBe('exfoliant');
  });

  it('ретинол в названии важнее слова «сыворотка»', () => {
    expect(autoDetectProductType('Aqua, Squalane, Retinol, Tocopherol', 'Retinol Serum 0.3%')).toBe(
      'retinol',
    );
  });

  it('точечное средство не уезжает в сыворотку', () => {
    expect(autoDetectProductType('Aqua, Niacinamide, Salicylic Acid', 'Blemish Spot Cover')).toBe(
      'spot_treatment',
    );
  });

  it('безводная смесь масел — масло для лица, а не «очень жирный крем»', () => {
    expect(
      autoDetectProductType(
        'Simmondsia Chinolia Seed Oil, Argania Spinosa Kernel Oil, Rosa Canina Fruit Oil, Tocopherol',
      ),
    ).toBe('face_oil');
  });

  it('вода первой и эмольенты — крем, а не масло', () => {
    // Тот же набор масел, но с водной фазой: безводность здесь решающая.
    expect(
      autoDetectProductType(
        'Aqua, Simmondsia Chinolia Seed Oil, Argania Spinosa Kernel Oil, Rosa Canina Fruit Oil, Glycerin, Cetearyl Alcohol',
      ),
    ).toBe('cream');
  });

  it('«Oil Control» не принимается за масло для лица', () => {
    expect(
      autoDetectProductType('Aqua, Glycerin, Niacinamide', 'Oil Control Mattifying Fluid'),
    ).not.toBe('face_oil');
  });
});
