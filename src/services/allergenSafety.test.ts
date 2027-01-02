/**
 * Аллергены на всём каталоге. Для каждой записи в профиле есть независимый
 * образец того, что она значит на этикетке: пропуск — это чьё-то «Да» на средство
 * с аллергеном, лишнее совпадение — бесполезное «Лучше не брать».
 */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MatchProduct } from './match/types';
import { ensureCosingLoaded } from './cosingLoader';
import { RU_TO_EN_INGREDIENT } from './ruIngredientNames';
import {
  evaluateAllergySafety,
  findAllergyDerivatives,
  findAllergyMatches,
  isRecognizedAllergy,
  isSameAllergy,
  namedAllergies,
} from './allergenSafety';

let names: string[];
beforeAll(async () => {
  await ensureCosingLoaded();
  const catalog = JSON.parse(
    readFileSync('src/data/products-compiled.json', 'utf8'),
  ) as MatchProduct[];
  names = [...new Set(catalog.flatMap((product) => product.ci))];
}, 60_000);

const found = (allergy: string, list = names) =>
  new Set(findAllergyMatches(list, [allergy]).map((match) => match.ingredient));

const MEANS: Array<[string[], RegExp]> = [
  [['парабены', 'Парабен', 'parabens', 'paraben'], /paraben$/],
  [['масло ши', 'ши', 'shea', 'shea butter', 'карите'], /butyrospermum/],
  [['миндаль', 'миндальное масло', 'almond', 'almonds'], /prunus amygdalus|prunus dulcis/],
  [['орехи', 'орех', 'nuts', 'nut'], /prunus amygdalus|juglans|macadamia|corylus/],
  [['кокос', 'кокосовое масло', 'coconut oil'], /cocos nucifera/],
  [['ромашка', 'chamomile'], /chamomilla|anthemis/],
  [['мёд', 'мед', 'honey'], /^mel$|^honey/],
  [['лаванда', 'lavender', 'масло лаванды'], /lavandula/],
  [['fragrances', 'fragrance mix', 'Отдушка', 'отдушки', 'parfum', 'ароматизаторы'], /^parfum$/],
  [
    ['Отдушка', 'fragrance'],
    /^(?:linalool|limonene|citral|geraniol|citronellol|coumarin|eugenol)$/,
  ],
  [
    ['Отдушка', 'эфирные масла', 'essential oils'],
    /^citrus .*(?:peel|fruit) oil$|^lavandula .*oil$/,
  ],
  [['SLS', 'слс'], /^sodium lauryl sulfate$/],
  [['сульфаты', 'sulfates'], /^sodium (?:lauryl|laureth) sulfate$/],
  [['MIT', 'метилизотиазолинон', 'methylisothiazolinone'], /^methylisothiazolinone$/],
  [['C.I. 77491', 'ci 77491'], /^ci 77491$/],
  [['ланолин', 'lanolin'], /^lanolin/],
  [['чайное дерево', 'tea tree'], /melaleuca alternifolia/],
  [['соя', 'soy'], /glycine soja/],
  [['глютен', 'пшеница', 'wheat'], /^triticum vulgare/],
  [['силиконы'], /^dimethicone$|^cyclopentasiloxane$/],
  [['ретинол', 'ретиноиды', 'retinol'], /^retinol$|^retinyl palmitate$/],
  [['витамин С', 'витамин C', 'vitamin c'], /^ascorbic acid$|^sodium ascorbyl phosphate$/],
  [['салициловая кислота', 'аспирин'], /^salicylic acid$/],
];

describe('аллергены из профиля', () => {
  it.each(MEANS.flatMap(([said, printed]) => said.map((name) => [name, printed] as const)))(
    '«%s» находит всё, что так называется на этикетке',
    (allergy, printed) => {
      const expected = names.filter((name) => printed.test(name));
      expect(expected.length, 'образец ничего не нашёл в каталоге').toBeGreaterThan(0);
      const hits = found(allergy);
      expect(expected.filter((name) => !hits.has(name))).toEqual([]);
      expect(isRecognizedAllergy(allergy)).toBe(true);
    },
  );

  it('каждое имя каталога и словаря находит само себя', () => {
    // Группа не должна подменять названное вещество: «молочная кислота» — не молоко.
    const lost = names.filter((name) => found(name, [name]).size === 0);
    expect(lost).toEqual([]);
    const silent = Object.entries(RU_TO_EN_INGREDIENT).filter(
      ([said, printed]) => isRecognizedAllergy(said) && found(said, [printed]).size === 0,
    );
    expect(silent).toEqual([]);
  });

  it.each([
    ['отдушки орехи', ['parfum', 'prunus amygdalus dulcis oil']],
    ['лавандовая отдушка', ['parfum', 'lavandula angustifolia oil']],
    ['ланолин. никель. отдушки', ['lanolin', 'parfum']],
    ['молочная кислота', ['lactic acid']],
    ['миндальная кислота', ['mandelic acid']],
    ['сульфат цинка', ['zinc sulfate']],
    ['1,2-гександиол', ['1,2-hexanediol']],
    ['каприлик/каприк триглицерид', ['caprylic/capric triglyceride']],
    ['бета-глюкан', ['beta-glucan']],
    ['Disodium Cocoamphodiacetate', ['disodium cocoamphodiacetate']],
  ])('запись «%s» находит всё названное в ней', (allergy, printed) => {
    for (const name of printed) expect(found(allergy, [name]).size, name).toBe(1);
  });

  // Перебор всех пар: по одному такие случаи не угадать. Частями, чтобы каждая
  // укладывалась в свой срок и на занятой машине.
  it.each([0, 1, 2, 3])(
    'два аллергена через пробел, часть %i: найдены оба либо запись не понята',
    (part) => {
      const list: Array<[string, string]> = [
        ['парабены', 'methylparaben'],
        ['орехи', 'prunus amygdalus dulcis oil'],
        ['ланолин', 'lanolin'],
        ['отдушки', 'parfum'],
        ['эфирные масла', 'lavandula angustifolia oil'],
        ['масло ши', 'butyrospermum parkii butter'],
        ['ромашка', 'chamomilla recutita flower extract'],
        ['лаванда', 'lavandula angustifolia oil'],
        ['витамин с', 'ascorbic acid'],
        ['витамин е', 'tocopherol'],
        ['соя', 'glycine soja oil'],
        ['цинк', 'zinc oxide'],
        ['рис', 'oryza sativa bran oil'],
        ['эдта', 'disodium edta'],
        ['силиконы', 'dimethicone'],
        ['спирт', 'alcohol denat.'],
        ['ниацинамид', 'niacinamide'],
        ['пантенол', 'panthenol'],
        ['линалоол', 'linalool'],
        ['гераниол', 'geraniol'],
        ['молочная кислота', 'lactic acid'],
        ['бензойная кислота', 'sodium benzoate'],
        ['сорбат калия', 'potassium sorbate'],
        ['глицерин', 'glycerin'],
        ['nuts', 'prunus amygdalus dulcis oil'],
        ['fragrance', 'parfum'],
        ['lanolin', 'lanolin'],
        ['benzyl alcohol', 'benzyl alcohol'],
        ['limonene', 'limonene'],
        ['carbomer', 'carbomer'],
        ['parabens', 'methylparaben'],
        ['zinc oxide', 'zinc oxide'],
        ['никель', 'никель'],
        ['хлорка', 'хлорка'],
      ];
      const lost: string[] = [];
      for (const [a, printedA] of list.filter((_, i) => i % 4 === part))
        for (const [b, printedB] of list)
          for (const entry of [
            `${a} ${b}`,
            `аллергия на ${a} и ${b}`,
            ...['-', '.', '_', '|', ':', '\\', '*'].map((mark) => a + mark + b),
            `${a}(${b})`,
            `${a} (${b})`,
          ]) {
            if (!isRecognizedAllergy(entry)) continue;
            if (found(entry, [printedA]).size === 0 || found(entry, [printedB]).size === 0)
              lost.push(entry);
          }
      expect(lost).toEqual([]);
    },
  );

  it('запись с лишним словом и склонение читаются верно', () => {
    expect(isRecognizedAllergy('витамин с ниацинамид')).toBe(true);
    expect(found('яблочной кислоты', ['pyrus malus fruit extract']).size).toBe(0);
    expect(found('диметиконола', ['dimethiconol']).size).toBe(1);
  });

  it('слитная запись — два аллергена, а дефис в названии остаётся', () => {
    const list = ['prunus amygdalus dulcis oil', 'mel', 'parfum', 'lanolin'];
    expect(found('орехи.мёд', list).size).toBe(2);
    expect(found('nuts-honey', list).size).toBe(2);
    expect(found('ланолин(отдушка)', list).size).toBe(2);
    for (const [said, printed] of [
      ['бета-глюкан', 'beta-glucan'],
      ['1,2-hexanediol', '1,2-hexanediol'],
      ['PEG-40 Hydrogenated Castor Oil', 'peg-40 hydrogenated castor oil'],
    ]) {
      expect(found(said, [printed]).size, said).toBe(1);
      expect(isRecognizedAllergy(said), said).toBe(true);
    }
  });

  it('у каждой буквы свой витамин', () => {
    for (const said of [
      'витамин а е',
      'витамин А-Е',
      'витамины А, Е',
      'витамин а и е',
      'vitamin a e',
      'аллергия на витамин а/е и орехи',
    ])
      expect(found(said, ['retinol', 'tocopherol']).size, said).toBe(2);
    for (const said of [
      'витамин с е',
      'витамин с, е',
      'витамин е и с',
      'витамины а, е, с',
      'витамины А, Е и С',
      'vitamins A, C and E',
      'vitamin c e',
    ]) {
      expect(isRecognizedAllergy(said), said).toBe(true);
      for (const printed of ['ascorbic acid', 'tocopherol'])
        expect(evaluateAllergySafety([printed], [said]).status, said).toBe('match');
    }
    expect(found('витамин с и ниацинамид', ['ascorbic acid', 'niacinamide']).size).toBe(2);
    expect(isRecognizedAllergy('витамин с и ниацинамид')).toBe(true);
    expect(isRecognizedAllergy('орехи е')).toBe(false);
    expect(isRecognizedAllergy('1) орехи')).toBe(true);
  });

  it('бытовое название находит латинское', () => {
    for (const [said, printed] of [
      ['clay', 'kaolin'],
      ['глина', 'bentonite'],
      ['sea salt', 'maris sal'],
      ['морская соль', 'maris sal'],
      ['cotton', 'gossypium herbaceum seed oil'],
      ['хлопок', 'gossypium herbaceum seed oil'],
    ])
      expect(found(said, [printed]).size, said).toBe(1);
    expect(found('kaolin', ['bentonite']).size).toBe(0);
  });

  it('обёртка и падеж не меняют смысл', () => {
    const lost = Object.entries(RU_TO_EN_INGREDIENT)
      .filter(([said]) => /^[а-яё -]+$/i.test(said))
      .flatMap(([said, printed]) =>
        // Падеж — только там, где «-а» даёт настоящее слово: «ланолин» → «ланолина».
        [`аллергия на ${said}`, ...(/^[а-я]+[бвгдзклмнпрст]$/.test(said) ? [`${said}а`] : [])].map(
          (entry) => [entry, printed] as const,
        ),
      )
      .filter(
        ([entry, printed]) => isRecognizedAllergy(entry) && found(entry, [printed]).size === 0,
      );
    expect(lost).toEqual([]);
  });

  it('кедровые орехи — это сосна, а соли кислоты — та же аллергия', () => {
    for (const said of ['кедровые орехи', 'кедровое масло', 'орехи'])
      expect(found(said, ['pinus sibirica seed oil']).size, said).toBe(1);
    for (const said of ['бензойная кислота', 'benzoic acid'])
      expect(found(said, ['sodium benzoate']).size, said).toBe(1);
    expect(found('sorbic acid', ['potassium sorbate']).size).toBe(1);
  });

  it('названо одно вещество семейства — остальные лишь родственные', () => {
    const zinc = ['zinc pyrithione', 'zinc oxide'];
    expect([...found('пиритион цинка', zinc)]).toEqual(['zinc pyrithione']);
    expect(findAllergyDerivatives(zinc, ['пиритион цинка'])).toEqual(['zinc oxide']);
    expect(found('цинк', zinc).size).toBe(2);
    expect(found('сорбат калия', ['polysorbate 80']).size).toBe(0);
    expect(found('бензоат натрия', ['c12-15 alkyl benzoate']).size).toBe(0);
    expect(found('ethylhexyl methoxycinnamate', ['hexyl cinnamal']).size).toBe(0);
  });

  it('подбор не предлагает средства, пока запись понята не вся', () => {
    expect(evaluateAllergySafety(['aqua'], ['грецкий орех'])).toEqual({ status: 'clear' });
    expect(evaluateAllergySafety(['aqua'], ['орехи хлорка']).status).toBe('unknown');
    expect(evaluateAllergySafety(['aqua'], ['хлорка']).status).toBe('unknown');
  });

  it('понятой считается только запись, где понятно каждое слово', () => {
    for (const name of ['ланолин никель', 'орехи хлорка', 'ланолин. никель. отдушки'])
      expect(isRecognizedAllergy(name), name).toBe(false);
    for (const name of ['аллергия на орехи', 'масло ши', 'эфирное масло лимона'])
      expect(isRecognizedAllergy(name), name).toBe(true);
  });

  it('кислота не путается с сырьём, а сырьё — с кислотой', () => {
    expect(found('молочная кислота', ['hydrolyzed milk protein']).size).toBe(0);
    expect(found('молоко', ['lactic acid']).size).toBe(0);
    expect(found('сульфат цинка', ['sodium laureth sulfate']).size).toBe(0);
  });

  it('производные кокоса — повод предупредить, а не запретить', () => {
    const list = ['cocamidopropyl betaine', 'cocos nucifera oil', 'aqua'];
    expect([...found('кокос', list)]).toEqual(['cocos nucifera oil']);
    expect(findAllergyDerivatives(list, ['кокос'])).toEqual(['cocamidopropyl betaine']);
  });

  it.each([
    ['чайное дерево', 'mel'],
    ['глицерин', 'ethylhexylglycerin'],
    ['benzyl alcohol', 'alcohol'],
    ['бензиловый спирт', 'alcohol'],
    ['imidazolidinyl urea', 'urea'],
    ['спирт', 'cetearyl alcohol'],
    ['alcohol', 'cetyl alcohol'],
    ['орехи', 'coconut acid'],
    ['роза', 'sucrose'],
    ['rice', 'glycyrrhiza glabra (licorice) root extract'],
    ['tea tree', 'tea-lauryl sulfate'],
    ['мёд', 'melaleuca alternifolia leaf oil'],
    ['соя', 'magnesium sulfate'],
    ['сульфаты', 'magnesium sulfate'],
    ['пропиленгликоль', 'dipropylene glycol'],
    ['корица', 'hexyl cinnamal'],
  ])('«%s» не ловит %s', (allergy, ingredient) => {
    expect(found(allergy, [ingredient]).size).toBe(0);
  });

  it('точное имя остаётся точным', () => {
    expect([...found('benzyl alcohol', ['benzyl alcohol', 'alcohol denat.'])]).toEqual([
      'benzyl alcohol',
    ]);
    expect(found('масло лаванды', ['citrus limon peel oil']).size).toBe(0);
  });

  it('несколько аллергенов в одной строке считаются все', () => {
    const list = ['mel', 'prunus amygdalus dulcis oil', 'aqua'];
    expect(found('орехи, мёд', list).size).toBe(2);
    expect(isRecognizedAllergy('орехи, бабушкина мазь')).toBe(false);
  });

  it('незнакомое имя не выдаётся за «в составе нет», на любом языке', () => {
    for (const name of ['никель', 'latex gloves', 'хлорка', 'tea'])
      expect(isRecognizedAllergy(name), name).toBe(false);
  });

  it('«нет» в поле аллергий — это не аллерген', () => {
    const empty = ['нет', 'Нет аллергий', 'аллергии нет', 'у меня нет аллергии', '-', ' ', 'none'];
    expect(namedAllergies([...empty, 'ланолин'])).toEqual(['ланолин']);
    expect(evaluateAllergySafety(['aqua'], ['нет'])).toEqual({ status: 'clear' });
  });

  it('узнаёт одну аллергию под разными именами', () => {
    expect(isSameAllergy('Отдушки', 'parfum')).toBe(true);
    expect(isSameAllergy('Линалоол', 'linalool')).toBe(true);
    expect(isSameAllergy('Ланолин', 'parfum')).toBe(false);
    // Одинаковая первая группа — ещё не одинаковая аллергия.
    expect(isSameAllergy('орехи и шерсть', 'Ланолин')).toBe(false);
    expect(isSameAllergy('отдушки и орехи', 'Отдушка')).toBe(false);
  });
});
