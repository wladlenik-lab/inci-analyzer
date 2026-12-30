/**
 * Аллергены на всём каталоге. Для каждой записи в профиле есть независимый
 * образец того, что она значит на этикетке: пропуск — это чьё-то «Да» на средство
 * с аллергеном, лишнее совпадение — бесполезное «Лучше не брать».
 */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MatchProduct } from './match/types';
import { ensureCosingLoaded } from './cosingLoader';
import {
  evaluateAllergySafety,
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
    expect(namedAllergies(['нет', 'Нет аллергии', '-', ' ', 'none', 'ланолин'])).toEqual([
      'ланолин',
    ]);
    expect(evaluateAllergySafety(['aqua'], ['нет'])).toEqual({ status: 'clear' });
  });

  it('узнаёт одну аллергию под разными именами', () => {
    expect(isSameAllergy('Отдушки', 'parfum')).toBe(true);
    expect(isSameAllergy('Линалоол', 'linalool')).toBe(true);
    expect(isSameAllergy('Ланолин', 'parfum')).toBe(false);
  });
});
