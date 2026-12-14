/**
 * Тесты ingredientTags — детерминированная классификация средств
 * косметички по INCI-сигнатурам.
 */

import { describe, it, expect } from 'vitest';
import type { CosmeticBagItem, Ingredient } from '../../types';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { classifyItem, classifyBag, EXFOLIANT_TAGS, PREGNANCY_UNSAFE_TAGS } from './ingredientTags';
import type { ActiveTag } from './types';

// ---------------------------------------------------------------------------
// Фикстуры
// ---------------------------------------------------------------------------

function ing(name: string, position: number): Ingredient {
  return {
    name,
    rating: 'neutral',
    functions: [],
    concentration: '',
    isMarketing: false,
    position,
  };
}

function makeItem(
  id: string,
  name: string,
  productType: CosmeticBagItem['productType'],
  ingredientNames: string[],
  timeOfDay: CosmeticBagItem['timeOfDay'] = 'both',
  rawComposition?: string,
): CosmeticBagItem {
  return {
    id,
    name,
    productType,
    ingredients: ingredientNames.map((n, i) => ing(n, i + 1)),
    rawComposition: rawComposition ?? ingredientNames.join(', '),
    addedAt: '2026-01-01T00:00:00.000Z',
    timeOfDay,
  };
}

/** Пустой dbMap: классификация без COSING-резолва (чистые сигнатуры). */
const EMPTY_DB = new Map<string, IngredientDBEntry>();

function tagsOf(item: CosmeticBagItem): ActiveTag[] {
  return classifyItem(item, EMPTY_DB);
}

// ---------------------------------------------------------------------------
// Активные классы по INCI-сигнатурам
// ---------------------------------------------------------------------------

describe('классификация активов', () => {
  it('retinoid: retinol/retinal/tretinoin/adapalene', () => {
    expect(tagsOf(makeItem('a', 'Сыворотка', 'serum', ['Retinol']))).toContain('retinoid');
    expect(tagsOf(makeItem('b', 'Крем', 'cream', ['Retinal']))).toContain('retinoid');
    expect(tagsOf(makeItem('c', 'Гель', 'cream', ['Tretinoin']))).toContain('retinoid');
    expect(tagsOf(makeItem('d', 'Крем', 'cream', ['Adapalene']))).toContain('retinoid');
  });

  it('vitamin_c: аскорбиновая кислота и производные', () => {
    expect(tagsOf(makeItem('a', 'Сыворотка', 'serum', ['Ascorbic Acid']))).toContain('vitamin_c');
    expect(tagsOf(makeItem('b', 'Сыворотка', 'serum', ['Sodium Ascorbyl Phosphate']))).toContain(
      'vitamin_c',
    );
    expect(tagsOf(makeItem('c', 'Сыворотка', 'serum', ['Ascorbyl Glucoside']))).toContain(
      'vitamin_c',
    );
  });

  it('aha: glycolic/lactic/mandelic', () => {
    expect(tagsOf(makeItem('a', 'Тонер', 'toner', ['Glycolic Acid']))).toContain('aha');
    expect(tagsOf(makeItem('b', 'Тонер', 'toner', ['Lactic Acid']))).toContain('aha');
    expect(tagsOf(makeItem('c', 'Тонер', 'toner', ['Mandelic Acid']))).toContain('aha');
  });

  // Бета-аудит 11.12.2026: citric acid в хвосте состава — буфер pH, а не
  // эксфолиант; ложный тег aha пугал предупреждениями на мягких пенках и SPF.
  it('aha: цитрат в следовой дозе (после 5-й строки INCI) НЕ эксфолиант', () => {
    const gentleCleanser = makeItem('a', 'Мягкая пенка', 'cleanser', [
      'Purified Water',
      'Sodium Cocoyl Isethionate',
      'Glycerin',
      'Sodium Methyl Cocoyl Taurate',
      'Cocobetain',
      'Potassium Cocoyl Glycinate',
      'Potassium Benzoate',
      'Sodium Chloride',
      'Citric Acid',
      'Panthenol',
    ]);
    expect(tagsOf(gentleCleanser)).not.toContain('aha');
    const spf = makeItem(
      'b',
      'SPF50',
      'spf',
      [],
      'both',
      'Water, Oryza Sativa Seed Water, Dibutyl Adipate, Panthenol, Silica, Carbomer, Ferulic Acid, Citric Acid, Tocopherol',
    );
    expect(tagsOf(spf)).not.toContain('aha');
  });

  it('aha: цитрат в начале состава (пилинг) — эксфолиант', () => {
    const peel = makeItem('a', 'Пилинг', 'exfoliant', [
      'Aqua',
      'Citric Acid',
      'Sodium Hydroxide',
      'Panthenol',
    ]);
    expect(tagsOf(peel)).toContain('aha');
  });

  // Реальные каталожные составы из бета-аудита 11.12.2026: рутина «Первый уход»
  // пугала предупреждением об «отшелушивающих кислотах» на мягких средствах.
  it('реальные составы: эксфолиант только там, где он правда есть', () => {
    const dokdo = makeItem(
      'dokdo',
      '1025 Dokdo Cleanser',
      'cleanser',
      [],
      'both',
      'Purified Water, Sodium Cocoyl Isethionate, Glycerin, Sodium Methyl Cocoyl Taurate, Cocobetain, Potassium Cocoyl Glycinate, Potassium Benzoate, Sodium Chloride, Polyquaternium-67, Potassium Cocoate, Citric Acid, Fructooligosaccharides, Saccharide Hydrolysate, Disodium EDTA, Pullulan, 1,2-Hexanediol, Allantoin, Panthenol, Sea Water, Sodium Acetate, Butylene Glycol, Matricaria Flower Oil, Caprylic/Capric Triglyceride, Beta-Glucan, Phosphatidylcholine, Hyaluronic Acid, Ethylhexylglycerin, Ceramide NP, Glycine, Hydrolyzed Hyaluronic Acid, Glutamic Acid, Serine, Sodium Hyaluronate, Lysine, Alanine, Arginine, Threonine, Proline',
    );
    const haB5 = makeItem(
      'hab5',
      'Hyaluronic Acid 2% + B5',
      'essence',
      [],
      'pm',
      'Aqua, Sodium hyaluronate, Pentylene glycol, Propanediol, Sodium hyaluronate crosspolymer, Panthenol, Glycerin, Trisodium ethylenediamine disuccinate, Citric acid, Isoceteth-20, Ethoxydiglycol, Ethylhexylglycerin, 1,2-hexanediol, Hydroxyacetophenone',
    );
    const reliefSun = makeItem(
      'spf',
      'Relief Sun Aqua-fresh Rice+B5 SPF50+ PA++++',
      'spf',
      [],
      'am',
      'Water, Oryza Sativa (Rice) Seed Water, Dibutyl Adipate, Butyloctyl Salicylate, Ethylhexyl Triazone, 1,2-Hexanediol, Drometrizole Trisiloxane, Polyglyceryl-3 Distearate, Terephthalylidene Dicamphor Sulfonic Acid, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Polymethylsilsesquioxane, Tromethamine, Panthenol, Pentylene Glycol, Glyceryl Stearate, Silica, Caprylyl Methicone, Avena Sativa (Oat) Kernel Extract, Cynara Scolymus (Artichoke) Leaf Extract, Camellia Sinensis Leaf Water, Hydrogenated Lecithin, Oryza Sativa (Rice) Bran Oil, Sodium Hyaluronate, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Propanediol, Potassium Cetyl Phosphate, Poly C10-30 Alkyl Acrylate, Methylpropanediol, Carbomer, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Ethylhexylglycerin, Xanthan Gum, Glycerin, Polyether-1, Polyquaternium-51, Beta-Glucan, Biosaccharide Gum-1, Inositol, Tocopherol, Ferulic Acid, Citric Acid, Ceramide Np, Phytosphingosine, Rice Amino Acids, Rice Sh-Oligopeptide-1',
    );
    const bhaToner = makeItem(
      'bha',
      'BHA Blackhead Power Liquid',
      'toner',
      [],
      'am',
      'Water, Butylene glycol, Betaine, Betaine salicylate, 1,2-hexanediol, Panthenol, Sodium hyaluronate',
    );
    for (const item of [dokdo, haB5, reliefSun]) {
      const tags = tagsOf(item);
      expect(tags.some((t) => EXFOLIANT_TAGS.includes(t))).toBe(false);
    }
    expect(tagsOf(bhaToner)).toContain('bha');
  });

  it('bha: salicylic acid', () => {
    expect(tagsOf(makeItem('a', 'Сыворотка', 'serum', ['Salicylic Acid']))).toContain('bha');
  });

  it('enzyme: papain/bromelain', () => {
    expect(tagsOf(makeItem('a', 'Пудра', 'cleanser', ['Papain']))).toContain('enzyme');
    expect(tagsOf(makeItem('b', 'Пудра', 'cleanser', ['Bromelain']))).toContain('enzyme');
  });

  it('niacinamide', () => {
    expect(tagsOf(makeItem('a', 'Сыворотка', 'serum', ['Niacinamide']))).toContain('niacinamide');
  });

  it('tea_tree: melaleuca alternifolia', () => {
    expect(
      tagsOf(makeItem('a', 'Сыворотка', 'serum', ['Melaleuca Alternifolia Leaf Oil'])),
    ).toContain('tea_tree');
  });

  it('copper определяется ДО peptide: copper tripeptide даёт тег copper', () => {
    const tags = tagsOf(makeItem('a', 'Сыворотка', 'serum', ['Copper Tripeptide-1']));
    expect(tags).toContain('copper');
  });

  it('обычные пептиды → peptide без copper', () => {
    const tags = tagsOf(makeItem('a', 'Сыворотка', 'serum', ['Acetyl Hexapeptide-8']));
    expect(tags).toContain('peptide');
    expect(tags).not.toContain('copper');
  });

  it('benzoyl_peroxide', () => {
    expect(tagsOf(makeItem('a', 'Гель', 'cream', ['Benzoyl Peroxide']))).toContain(
      'benzoyl_peroxide',
    );
  });

  it('прочие активы: azelaic, arbutin, tranexamic, hydroquinone, hyaluronic, panthenol, ceramide, centella', () => {
    expect(tagsOf(makeItem('a', 'Крем', 'cream', ['Azelaic Acid']))).toContain('azelaic');
    expect(tagsOf(makeItem('b', 'Сыворотка', 'serum', ['Arbutin']))).toContain('arbutin');
    expect(tagsOf(makeItem('c', 'Сыворотка', 'serum', ['Tranexamic Acid']))).toContain(
      'tranexamic',
    );
    expect(tagsOf(makeItem('d', 'Крем', 'cream', ['Hydroquinone']))).toContain('hydroquinone');
    expect(tagsOf(makeItem('e', 'Сыворотка', 'serum', ['Sodium Hyaluronate']))).toContain(
      'hyaluronic',
    );
    expect(tagsOf(makeItem('f', 'Крем', 'cream', ['Panthenol']))).toContain('panthenol');
    expect(tagsOf(makeItem('g', 'Крем', 'cream', ['Ceramide NP']))).toContain('ceramide');
    expect(
      tagsOf(makeItem('h', 'Крем', 'cream', ['Centella Asiatica Extract', 'Madecassoside'])),
    ).toContain('centella');
  });
});

// ---------------------------------------------------------------------------
// SPF
// ---------------------------------------------------------------------------

describe('spf', () => {
  it('UV-фильтр в составе → spf', () => {
    expect(tagsOf(makeItem('a', 'Крем', 'cream', ['Titanium Dioxide']))).toContain('spf');
    expect(tagsOf(makeItem('b', 'Флюид', 'cream', ['Avobenzone', 'Octocrylene']))).toContain('spf');
  });

  it('productType=spf → spf даже без распознанного фильтра', () => {
    expect(tagsOf(makeItem('a', 'Санскрин', 'spf', ['Aqua']))).toContain('spf');
  });

  it('слово SPF в названии → spf', () => {
    expect(tagsOf(makeItem('a', 'Крем SPF 30', 'cream', ['Aqua', 'Glycerin']))).toContain('spf');
  });

  it('COSING-пометка uv-фильтра через dbMap → spf', () => {
    const db = new Map<string, IngredientDBEntry>([
      [
        'mysterious filter',
        {
          name: 'Mysterious Filter',
          functions: ['UV filter'],
        } as unknown as IngredientDBEntry,
      ],
    ]);
    const item = makeItem('a', 'Крем', 'cream', ['Mysterious Filter']);
    expect(classifyItem(item, db)).toContain('spf');
  });

  it('обычный крем без фильтров → без spf', () => {
    expect(tagsOf(makeItem('a', 'Крем', 'cream', ['Aqua', 'Glycerin', 'Squalane']))).not.toContain(
      'spf',
    );
  });
});

// ---------------------------------------------------------------------------
// Типы средств: cleansing_oil / hydrating_toner / cleanser / moisturizer
// ---------------------------------------------------------------------------

describe('классификация типов средств', () => {
  it('cleansing_oil: PEG-глицериды + масло в очищающем средстве', () => {
    const item = makeItem(
      'a',
      'Гидрофильное масло',
      'cleanser',
      ['PEG-7 Glyceryl Cocoate', 'Helianthus Annuus Seed Oil'],
      'pm',
    );
    expect(tagsOf(item)).toContain('cleansing_oil');
  });

  it('cleansing_oil по названию «гидрофильное масло»', () => {
    const item = makeItem('a', 'Гидрофильное масло для снятия макияжа', 'other', [
      'Caprylic/Capric Triglyceride',
    ]);
    expect(tagsOf(item)).toContain('cleansing_oil');
  });

  it('обычное масло для тела без маркеров очищения → НЕ cleansing_oil', () => {
    const item = makeItem('a', 'Масло для тела', 'other', ['Prunus Amygdalus Dulcis Oil']);
    expect(tagsOf(item)).not.toContain('cleansing_oil');
  });

  it('hydrating_toner: тонер с увлажнителями', () => {
    const item = makeItem('a', 'Тонер', 'toner', ['Water', 'Glycerin', 'Sodium Hyaluronate']);
    expect(tagsOf(item)).toContain('hydrating_toner');
  });

  it('cleanser: по productType или по ПАВ', () => {
    expect(tagsOf(makeItem('a', 'Гель', 'cleanser', ['Aqua']))).toContain('cleanser');
    expect(
      tagsOf(makeItem('b', 'Пенка', 'other', ['Coco-Glucoside', 'Cocamidopropyl Betaine'])),
    ).toContain('cleanser');
  });

  it('moisturizer: крем по типу или по эмолентам', () => {
    expect(tagsOf(makeItem('a', 'Крем', 'cream', ['Aqua']))).toContain('moisturizer');
    expect(tagsOf(makeItem('b', 'Эмульсия', 'other', ['Squalane', 'Shea Butter']))).toContain(
      'moisturizer',
    );
  });
});

// ---------------------------------------------------------------------------
// Детерминированность и classifyBag
// ---------------------------------------------------------------------------

describe('детерминированность и classifyBag', () => {
  it('одинаковый вход → одинаковый отсортированный результат', () => {
    const make = () =>
      makeItem('a', 'Сыворотка', 'serum', ['Niacinamide', 'Retinol', 'Salicylic Acid']);
    expect(classifyItem(make(), EMPTY_DB)).toEqual(classifyItem(make(), EMPTY_DB));
    const tags = classifyItem(make(), EMPTY_DB);
    expect(tags).toEqual([...tags].sort());
  });

  it('сырой состав (rawComposition) тоже участвует в классификации', () => {
    const item = makeItem('a', 'Сыворотка', 'serum', [], 'both', 'Aqua, Retinol, Glycerin');
    expect(tagsOf(item)).toContain('retinoid');
  });

  it('classifyBag возвращает Map itemId → теги', () => {
    const bag = [
      makeItem('vitc', 'Сыворотка C', 'serum', ['Ascorbic Acid']),
      makeItem('ret', 'Сыворотка R', 'serum', ['Retinol']),
    ];
    const result = classifyBag(bag, EMPTY_DB);
    expect(result.size).toBe(2);
    expect(result.get('vitc')).toContain('vitamin_c');
    expect(result.get('ret')).toContain('retinoid');
  });

  it('константы эксфолиантов и беременности согласованы', () => {
    expect(EXFOLIANT_TAGS).toEqual(['aha', 'bha', 'enzyme']);
    expect(PREGNANCY_UNSAFE_TAGS).toContain('retinoid');
    expect(PREGNANCY_UNSAFE_TAGS).toContain('bha');
    expect(PREGNANCY_UNSAFE_TAGS).toContain('hydroquinone');
    expect(PREGNANCY_UNSAFE_TAGS).toContain('benzoyl_peroxide');
  });
});
