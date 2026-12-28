/**
 * Тесты autoDetectProductType — автоопределение типа продукта по INCI.
 * Кейс из пользовательского фидбека (11.08.2026): увлажняющий тонер с
 * цветочной водой и гиалуронкой распознавался как сыворотка.
 */

import { describe, it, expect } from 'vitest';
import {
  autoDetectProductType,
  detectedUvFilters,
  detectExplicitLabel,
} from './autoDetectProductType';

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

  it('распознаёт сыворотку с ниацинамидом по названию', () => {
    expect(
      autoDetectProductType(
        'Aqua, Niacinamide, Glycerin, Sodium Hyaluronate, Phenoxyethanol',
        'Niacinamide Glow Repair Serum',
      ),
    ).toBe('serum');
  });

  it('тот же состав БЕЗ названия — other, а не «вечно сыворотка»', () => {
    // Водичный состав с активами и без загустителя — это тоник ЭЛИ сыворотка:
    // по INCI они неразличимы. Прежний fallback назначал «сыворотку» по одному
    // активу, и именно так рождалась жалоба «все составы определяются как
    // сыворотка». Честный ответ — ничего не утверждать.
    expect(
      autoDetectProductType('Aqua, Niacinamide, Glycerin, Sodium Hyaluronate, Phenoxyethanol'),
    ).toBe('other');
  });

  it('гелевая база различает сыворотку — без названия', () => {
    // Вода + загуститель + актив — уже форма, а не гадание.
    expect(
      autoDetectProductType(
        'Water, Butylene Glycol, Glycerin, Sodium Hyaluronate, Panthenol, Carbomer, Arginine',
      ),
    ).toBe('serum');
  });

  it('«Sébo-régulateur» в названии маски не открывает волосяной слой', () => {
    // Стем 'sebo' превращал лицевую маску Effaclar в hair_mask.
    expect(
      autoDetectProductType('Aqua, Kaolin, Glycerin, Zinc PCA', 'Effaclar Masque Sébo-régulateur'),
    ).toBe('mask');
  });

  it('распознаёт очищение (ПАВы)', () => {
    expect(autoDetectProductType('Aqua, Coco-Glucoside, Cocamidopropyl Betaine, Glycerin')).toBe(
      'cleanser',
    );
  });

  it('«clarifying» в названии не перебивает слово «toner»', () => {
    // Проклик 24.10.2026: COSRX AHA/BHA Clarifying Treatment Toner уезжал в
    // умывалку только из-за прилагательного «clarifying» в слое cleanser.
    const inci =
      'Water, Salix Alba (Willow) Bark Water, Pyrus Malus (Apple) Fruit Water, Butylene Glycol, ' +
      '1,2-Hexanediol, Sodium Lactate, Glycolic Acid, Betaine Salicylate, Allantoin, Panthenol, Ethyl Hexanediol';
    expect(autoDetectProductType(inci, 'AHA/BHA Clarifying Treatment Toner')).toBe('toner');
  });

  it('очищающее название без формы по-прежнему остаётся очищением', () => {
    expect(autoDetectProductType('Aqua, Coco-Glucoside, Glycerin', 'Purifying Gel Wash')).toBe(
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
      autoDetectProductType(
        'Aqua, Niacinamide, Salicylic Acid, Zinc PCA, Pentylene Glycol',
        'Sebum Control Serum',
      ),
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

/**
 * Волосяные средства. Аудит 15.10.2026 на каталоге из 1411 средств: из 315
 * волосяных карточек по одному INCI верной была ни одна, а с названием — 11%:
 * орган искался только по слову «hair», поэтому «Biotin & Collagen Shampoo»
 * ехал в лицевое «очищение», а «Coconut Miracle Oil conditioner» — в «крем».
 */
describe('autoDetectProductType — волосы', () => {
  const SHAMPOO_INCI =
    'Aqua, Sodium Laureth Sulfate, Glycerin, Cocamidopropyl Betaine, Dimethicone, ' +
    'Behentrimonium Chloride, Citric Acid, Sodium Chloride, Parfum';
  const CONDITIONER_INCI =
    'Aqua, Cetearyl Alcohol, Behentrimonium Chloride, Amodimethicone, Panthenol, ' +
    'Hydrolyzed Keratin, Cetrimonium Chloride, Citric Acid';

  it('слово «шампунь» само по себе уже про волосы, без слова «hair»', () => {
    expect(autoDetectProductType(SHAMPOO_INCI, 'Ogx Biotin & Collagen Shampoo')).toBe('shampoo');
  });

  it('многоязычная этикетка читается: şampuan, odżywka, champú', () => {
    expect(autoDetectProductType(SHAMPOO_INCI, 'Ultrex Şampuan Anticaspa')).toBe('shampoo');
    expect(autoDetectProductType(CONDITIONER_INCI, 'Wella Invigor odżywka do włosów')).toBe(
      'conditioner',
    );
    expect(autoDetectProductType(SHAMPOO_INCI, 'Ducray Champú Kertyol')).toBe('shampoo');
  });

  it('«2 в 1» остаётся шампунем, а не уезжает в лицевое очищение', () => {
    expect(autoDetectProductType(SHAMPOO_INCI, 'Pantene PRO-V Daily Moisture Renewal 2 in 1')).toBe(
      'shampoo',
    );
  });

  it('кондиционирующий катион определяет форму и без названия', () => {
    // Катионные соли, которых не бывает в лицевых средствах: шампунь с ними
    // перестает быть «очищением», кондиционер — «кремом».
    expect(autoDetectProductType(SHAMPOO_INCI)).toBe('shampoo');
    expect(autoDetectProductType(CONDITIONER_INCI)).toBe('conditioner');
  });

  it('бегентримония МЕТОСУЛЬФАТ не превращает крем для лица в кондиционер', () => {
    // CeraVe Moisturizing Cream: метосульфат — эмульгатор эмульсии для лица,
    // в список волосяных признаков он не входит намеренно.
    expect(
      autoDetectProductType(
        'Aqua, Glycerin, Caprylic/Capric Triglyceride, Cetearyl Alcohol, Dimethicone, ' +
          'Cetearyl Glucoside, Behentrimonium Methosulfate, Ceramide NP, Phenoxyethanol',
      ),
    ).toBe('cream');
  });

  it('солнцезащитный спрей для волос — SPF для волос, а не для лица', () => {
    expect(
      autoDetectProductType(
        'Aqua, Alcohol Denat., Ethylhexyl Methoxycinnamate, Butyl Methoxydibenzoylmethane, ' +
          'Panthenol, Hydrolyzed Wheat Protein',
        'Schwarzkopf Sun Protect Hair Spray',
      ),
    ).toBe('hair_spf');
  });
});

describe('autoDetectProductType — очищение без «классических» ПАВ', () => {
  it('мицеллярная вода — очищение', () => {
    expect(
      autoDetectProductType('Aqua, Butylene Glycol, Peg-4, Poloxamer 184, Disodium Edta, Parfum'),
    ).toBe('cleanser');
  });

  it('гидрофильное масло для снятия макияжа — очищение, а не крем и не масло для лица', () => {
    expect(
      autoDetectProductType(
        'Ethylhexyl Palmitate, Isopropyl Myristate, Peg-10 Oleate, ' +
          'Caprylic/Capric Triglyceride, Paraffinum Liquidum, Tocopherol',
      ),
    ).toBe('cleanser');
  });
});

describe('autoDetectProductType — формы из расширенного корпуса', () => {
  it('Tone Balancing Essence — эссенция, а не тонер (promise-слово не форма)', () => {
    expect(
      autoDetectProductType(
        'Galactomyces Ferment Filtrate, Niacinamide, Panthenol, Glycerin, 1,2-Hexanediol',
        'COSRX Galactomyces 95 Tone Balancing Essence',
      ),
    ).toBe('essence');
  });

  it('BHA Blackhead Power Liquid — эксфолиант, а не тоник', () => {
    expect(
      autoDetectProductType(
        'Water, Butylene Glycol, Betaine, Betaine Salicylate, 1,2-Hexanediol, Panthenol',
        'COSRX BHA Blackhead Power Liquid',
      ),
    ).toBe('exfoliant');
  });

  it('Kérastase Masquintense — маска для волос без слова hair в названии', () => {
    expect(
      autoDetectProductType(
        'Aqua, Cetearyl Alcohol, Behentrimonium Chloride, Glycerin, Hydrolyzed Wheat Protein',
        'Kérastase Resistance Masquintense',
      ),
    ).toBe('hair_mask');
  });

  it('Living Proof Mousse и Bumble Surf Spray — стайлинг, а не leave-in', () => {
    expect(
      autoDetectProductType(
        'Water, Butane, VP/Methacrylamide/Vinyl Imidazole Copolymer',
        'Living Proof Full Thickening Mousse',
      ),
    ).toBe('styling');
    expect(
      autoDetectProductType(
        'Water, Magnesium Sulfate, Algae Extract, Fragrance',
        'Bumble and Bumble Surf Spray',
      ),
    ).toBe('styling');
  });

  it('Christophe Robin Scrub — скраб кожи головы, а не очищение лица', () => {
    expect(
      autoDetectProductType(
        'Sodium Chloride, Sodium Laureth Sulfate, Aqua, Bisabolol, Parfum',
        'Christophe Robin Cleansing Purifying Scrub with Sea Salt',
      ),
    ).toBe('scalp_scrub');
  });

  it('Sébium Sensitive не утверждает «сыворотку» по гелевой базе', () => {
    const result = autoDetectProductType(
      'Aqua/Water/Eau, Glycerin, Methyl Methacrylate Crosspolymer, Dipropylene Glycol, ' +
        'Zinc Gluconate, Coco-Caprylate/Caprate, Vinyl Dimethicone/Methicone Silsesquioxane Crosspolymer, ' +
        'Caprylic/Capric Triglyceride, Arachidyl Alcohol, Behenyl Alcohol, Polyacrylate Crosspolymer-6, ' +
        'Sodium Polyacrylate, Glycyrrhetinic Acid, Bakuchiol, Fragrance (Parfum)',
      'Bioderma Sébium Sensitive',
    );
    expect(result).not.toBe('serum');
  });

  it('бакучиол — альтернатива ретинолу, а не ретиноид (D-33)', () => {
    // «Bakuchiol Firming Daily Moisturizer» — крем с активом. Раньше слово
    // «bakuchiol» стояло в стемах типа `retinol` и перекрывало форму: пользователь
    // получал разбор ретиноида (и его стоп-лист беременности) для крема, где
    // ретиноидов нет вообще.
    expect(
      autoDetectProductType(
        'Aqua, Propanediol, Butyrospermum Parkii (Shea) Butter, Bakuchiol, Tocopherol',
        'Facetheory Bakuchiol Firming Daily Moisturizer (unscented)',
      ),
    ).toBe('cream');
    // Настоящий ретиноид при этом остаётся ретиноидом.
    expect(autoDetectProductType('Aqua, Retinol, Tocopherol', 'Retinol Serum 0.3%')).toBe(
      'retinol',
    );
  });

  it('гель-крем на эмульсионной паре — крем, а не сыворотка (D-39)', () => {
    // Neutrogena Hydro Boost Water Gel: вода + диметиконы + оливатная пара
    // (cetearyl olivate + sorbitan olivate) + гиалуронат и загустители. Ветка
    // крема считалась только по плотной фазе, набирала 0,6 и проигрывала
    // «водно-гелевой сыворотке» с весом 3 — без названия-подсказки пользователь
    // получал сыворотку там, где на упаковке крем.
    expect(
      autoDetectProductType(
        'Water, Dimethicone, Glycerin, Dimethicone/Vinyl Dimethicone Crosspolymer, Phenoxyethanol, ' +
          'Polyacrylamide, Cetearyl Olivate, Sorbitan Olivate, Dimethiconol, C13-14 Isoparaffin, ' +
          'Dimethicone Crosspolymer, Chlorphenesin, Carbomer, Laureth-7, Sodium Hyaluronate, ' +
          'Ethylhexylglycerin, Fragrance, C12-14 Pareth-12, Sodium Hydroxide, Blue 1',
        'Neutrogena Hydro Boost Water Gel',
      ),
    ).toBe('cream');
    // Водно-гелевая сыворотка без эмульгатора остаётся сывороткой: правило
    // не должно превратить в крем всё, где есть загуститель.
    expect(
      autoDetectProductType(
        'Aqua, Glycerin, Propanediol, Niacinamide, Pentylene Glycol, Sclerotium Gum, Sodium Hyaluronate',
        'Niacinamide 10% + Zinc',
      ),
    ).toBe('serum');
  });

  it('лицевая пенка с Polyquaternium-7 + Hydrolyzed Hyaluronic Acid + Rosmarinus не становится шампунем', () => {
    // COSRX Hydrium Triple Hyaluronic Moisturizing Cleanser (без названия)
    const hydriumInci =
      'Water, Stearic Acid, Myristic Acid, Lauric Acid, Palmitic Acid, Potassium Cocoyl Glycinate, ' +
      'Palm Kernel/Coco Glucoside, Glyceryl Stearate, Parfum, Polyquaternium-7, Sodium Cocoyl Isethionate, ' +
      'Arachidic Acid, Disodium EDTA, Oleic Acid, Quillaja Saponaria Bark Extract, Panthenol, ' +
      'Hyaluronic Acid, Ethylhexylglycerin, Hydrolyzed Hyaluronic Acid, Sodium Hyaluronate';
    expect(autoDetectProductType(hydriumInci)).toBe('cleanser');

    // Лицевая умывалка с Hydroxypropyltrimonium Hyaluronate, Rosmarinus Officinalis, Ceramide NP, Polyquaternium-7
    const barrierCleanserInci =
      'Water, Glycerin, Sodium Cocoyl Glycinate, Coco-Glucoside, Polyquaternium-7, ' +
      'Phytosteryl/Octyldodecyl Lauroyl Glutamate, Sodium Metabisulfite, Ceramide NP, ' +
      'Chamomilla Recutita (Matricaria) Flower Extract, Rosmarinus Officinalis (Rosemary) Leaf Extract, ' +
      'Hydroxypropyltrimonium Hyaluronate, Lactobacillus/Soymilk Ferment Filtrate, ' +
      'Hydrolyzed Hyaluronic Acid, Sodium Hyaluronate';
    expect(autoDetectProductType(barrierCleanserInci)).toBe('cleanser');
  });

  it('detectExplicitLabel распознаёт явную этикетку в имени или шапке перед Ingredients:, но не в самом INCI', () => {
    expect(detectExplicitLabel('Aqua, Sodium Laureth Sulfate, Parfum', '')).toBeNull();
    expect(
      detectExplicitLabel('Aqua, Sodium Laureth Sulfate, Parfum', 'Pantene Daily Shampoo'),
    ).toBe('shampoo');
    expect(
      detectExplicitLabel('Шампунь увлажняющий\nСостав: Aqua, Sodium Laureth Sulfate, Parfum', ''),
    ).toBe('shampoo');
  });

  it('Piroctone Olamine в лицевом креме (Effaclar Duo+M) не уводит в scalp_care, а с ПАВ остаётся шампунем', () => {
    const effaclarDuoM =
      'Aqua / Water, Glycerin, Dimethicone, Isocetyl Stearate, Niacinamide, Isopropyl Lauroyl Sarcosinate, ' +
      'Silica, Ammonium Polyacryloyldimethyl Taurate, Oryza Sativa Starch, Punica Granatum Pericarp Extract, ' +
      'Potassium Cetyl Phosphate, Sorbitan Oleate, Zinc PCA, Glyceryl Stearate SE, Isohexadecane, ' +
      'Sodium Hydroxide, Myristyl Myristate, 2-Oleamido-1,3-Octadecanediol, Mannose, Poloxamer 338, ' +
      'Propanediol, Hydroxyethoxyphenyl Butanone, Capryloyl Salicylic Acid, Caprylyl Glycol, ' +
      'Vitreoscilla Ferment, Citric Acid, Trisodium Ethylenediamine Disuccinate, Maltodextrin, ' +
      'Xanthan Gum, Pentylene Glycol, Polysorbate 80, Acrylamide/Sodium Acryloyldimethyltaurate Copolymer, ' +
      'Salicylic Acid, Piroctone Olamine, Parfum / Fragrance';
    expect(autoDetectProductType(effaclarDuoM)).not.toBe('scalp_care');

    expect(
      autoDetectProductType(
        'Aqua, Sodium Laureth Sulfate, Cocamidopropyl Betaine, Piroctone Olamine',
      ),
    ).toBe('shampoo');
  });

  it('classifies CeraVe Foaming/Hydrating Cleanser, Bioderma Sensibio H2O without name as cleanser, and Geltek shampoo as shampoo', () => {
    const ceraveFoaming =
      'Aqua / Water, Cocamidopropyl Hydroxysultaine, Glycerin, Sodium Lauroyl Sarcosinate, Propanediol, PEG-150 Pentaerythrityl Tetrastearate, Niacinamide, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Sodium Methyl Cocoyl Taurate, Sodium Benzoate, Sodium Chloride, Sodium Lauroyl Lactylate, Cholesterol, Phenoxyethanol, Disodium EDTA, Citric Acid, Tetrasodium EDTA, Phytosphingosine, Xanthan Gum, Ethylhexylglycerin';
    expect(autoDetectProductType(ceraveFoaming)).toBe('cleanser');

    const ceraveHydrating =
      'Aqua / Water, Glycerin, Cetearyl Alcohol, PEG-40 Stearate, Stearyl Alcohol, Potassium Phosphate, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Glyceryl Stearate, Behentrimonium Methosulfate, Sodium Lauroyl Lactylate, Sodium Hyaluronate, Cholesterol, Phenoxyethanol, Disodium EDTA, Dipotassium Phosphate, Tocopherol, Phytosphingosine, Xanthan Gum, Cetyl Alcohol, Polysorbate 20, Ethylhexylglycerin';
    expect(autoDetectProductType(ceraveHydrating)).toBe('cleanser');

    const biodermaSensibio =
      'Aqua/Water/Eau, PEG-6 Caprylic/Capric Glycerides, Fructooligosaccharides, Mannitol, Xylitol, Rhamnose, Cucumis Sativus (Cucumber) Fruit Extract, Propylene Glycol, Cetrimonium Bromide, Disodium EDTA';
    expect(autoDetectProductType(biodermaSensibio)).toBe('cleanser');

    expect(
      autoDetectProductType(
        'Aqua, Sodium Laureth Sulfate, Cocamidopropyl Betaine, Panthenol',
        'Geltek Шампунь увлажняющий для всех типов волос',
      ),
    ).toBe('shampoo');
  });
});
