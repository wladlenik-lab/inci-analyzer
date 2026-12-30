/**
 * parseMatchQuery.test.ts — разбор живой строки поиска.
 *
 * Тест написан на формулировках пользователя: «мне нужна умывалка от корейского
 * бренда Mamonde», «мне нужна французская косметика для снятия макияжа». Смысл
 * проверки не в том, что regex сработал, а в том, ЧТО ИМЕННО мы обещаем:
 * фильтры, которые действительно умеет применить каталог, и честный список того,
 * что осталось текстом.
 */
import { describe, expect, it, beforeEach } from 'vitest';
import {
  brandFamilyMatches,
  parseMatchQuery,
  stemMatches,
  termSearchVariants,
  _resetBrandIndexForTests,
} from './parseMatchQuery';
import { classifyHairSubtype } from '../productsCompile';
import type { MatchProduct } from '../types';

const product = (i: string, b: string, n: string, c: MatchProduct['c']): MatchProduct => ({
  i,
  b,
  n,
  c,
  ci: ['aqua'],
  tr: [],
  t: 1,
  img: '',
  src: 'obf',
});

const products = [
  product('obf:1', 'Mamonde', 'Rose Water Toner', ['toner']),
  product('obf:2', 'COSRX', 'Low PH good morning gel cleanser', ['cleanser']),
  product('obf:3', 'Bobbi Brown', 'Soothing Cleansing Oil Face Cleanser', ['cleanser']),
  product('obf:4', 'Bobbi Brown', 'Extra Repair Cream', ['cream']),
  product('obf:5', 'La Roche-Posay', 'Micellar Water', ['cleanser']),
  product('obf:6', 'NIVEA', 'Sun Protect SPF50+', ['spf']),
  product('obf:7', 'Beauty of Joseon', 'Glow Serum: Propolis + Niacinamide', ['serum']),
  product('obf:8', 'The Ordinary', 'Niacinamide 10% + Zinc 1%', ['serum']),
  product('obf:9', "Kiehl's Since 1851", 'Ultra Facial Cream', ['cream']),
  product('obf:10', 'CeraVe', 'Hydrating cream-to-foam cleanser', ['cleanser']),
];

describe('stemMatches', () => {
  it('accepts inflection from four letters on, keeps short stems exact', () => {
    expect(stemMatches('сыворотку', 'сыворот')).toBe(true);
    expect(stemMatches('крема', 'крем')).toBe(true);
    expect(stemMatches('зрелой', 'зрел')).toBe(true);
    expect(stemMatches('тонзиллярный', 'тон')).toBe(false);
    expect(stemMatches('тоник', 'тон')).toBe(false);
    expect(stemMatches('тон', 'тон')).toBe(true);
  });
});

describe('parseMatchQuery', () => {
  beforeEach(() => _resetBrandIndexForTests());

  it('handles the empty and the noise-only query', () => {
    expect(parseMatchQuery('', products).textTerms).toEqual([]);
    expect(parseMatchQuery('   ', products).brand).toBeUndefined();
    expect(parseMatchQuery('мне нужно что-нибудь', products).textTerms).toEqual([]);
  });

  it('reads «мне нужна умывалка от корейского бренда Mamonde»', () => {
    const f = parseMatchQuery('мне нужна умывалка от корейского бренда Mamonde', products);
    expect(f.category).toBe('cleanser');
    expect(f.origin).toBe('korean');
    expect(f.brand).toBe('Mamonde');
    expect(f.textTerms).toEqual([]);
  });

  it('reads «мне нужна корейская умывалка» without a brand', () => {
    const f = parseMatchQuery('мне нужна корейская умывалка', products);
    expect(f.category).toBe('cleanser');
    expect(f.origin).toBe('korean');
    expect(f.brand).toBeUndefined();
    expect(f.brandGuess).toBeUndefined();
  });

  it('reads «средство для снятия макияжа от европейского бренда»', () => {
    const f = parseMatchQuery(
      'мне нужно средство для снятия макияжа от европейского бренда',
      products,
    );
    expect(f.category).toBe('cleanser');
    expect(f.makeupRemover).toBe(true);
    expect(f.origin).toBe('european');
  });

  it('reads «нужна сыворотка от французского бренда Bobbi Brown»', () => {
    const f = parseMatchQuery('нужна сыворотка от французского бренда Bobbi Brown', products);
    expect(f.category).toBe('serum');
    expect(f.brand).toBe('Bobbi Brown');
    // Страна не выбрасывается: конфликт с реальным происхождением brands показывает позже.
    expect(f.origin).toBe('french');
  });

  it('resolves a Cyrillic brand spelling through the alias table', () => {
    expect(parseMatchQuery('крем бобби браун антиэйдж', products).brand).toBe('Bobbi Brown');
    expect(parseMatchQuery('сыворотка ля рош позе', products).brand).toBe('La Roche-Posay');
    expect(parseMatchQuery('средство цераве для лица', products).brand).toBe('CeraVe');
  });

  it('keeps an unknown brand as text, never as a filter', () => {
    const f = parseMatchQuery('сыворотка Глиняная Барыня', products);
    expect(f.brand).toBeUndefined();
    expect(f.textTerms).toContain('глиняная');
  });

  it('maps goals, budget, traits and ingredients', () => {
    const f = parseMatchQuery(
      'бюджетный антиэйдж крем до 2000 рублей без отдушки с ниацинамидом',
      products,
    );
    expect(f.category).toBe('cream');
    expect(f.goals[0]).toBe('lines');
    // Рубль больше не фильтр: названная сумма живёт рядом с классом, который из
    // неё вышел (2000 ₽ ≤ 3000 → класс 1), и чип показывает обе.
    expect(f.statedBudget).toBe(2000);
    expect(f.priceClass).toBe(1);
    expect(f.tierHint).toBe('low');
    expect(f.traits).toContain('no-fragrance');
    expect(f.ingredients).toContain('niacinamide');
  });

  it('границы классов цены покрывают названный рубль целиком', () => {
    expect(parseMatchQuery('до 1500 рублей', products).priceClass).toBe(0);
    expect(parseMatchQuery('до 3000 рублей', products).priceClass).toBe(1);
    expect(parseMatchQuery('до 5000 рублей', products).priceClass).toBe(2);
    expect(parseMatchQuery('до 50000 рублей', products).priceClass).toBe(3);
    // Сумма без контекста ценой не считается — иначе «2000 карточек» стало бы
    // фильтром, о котором человека не спрашивали.
    expect(parseMatchQuery('сыворотка 2000', products).priceClass).toBeUndefined();
  });

  it('turns Russian actives into INCI filters and keeps Latin ones as text', () => {
    expect(parseMatchQuery('сыворотка с ретинолом', products).ingredients).toContain('retinol');
    expect(parseMatchQuery('увлажняющая сыворотка с ниацинамидом', products).ingredients).toContain(
      'niacinamide',
    );
    // Латиницу ищет сам поиск (по INCI и названию), а не разбор: «vitamin c»
    // в каталоге — это и ascorbic acid, и tocopherol, угадывать не будем.
    const latin = parseMatchQuery('serum with vitamin c', products);
    expect(latin.ingredients).toEqual([]);
    expect(latin.category).toBe('serum');
    expect(latin.textTerms).toContain('vitamin');
  });

  it('recognises hair products and their sub-type', () => {
    const f = parseMatchQuery('нужен шампунь от выпадения волос', products);
    expect(f.category).toBe('hair');
    // Шаг — это формат, который назвал пользователь (шампунь), а не проблема.
    // Раньше фраза «от выпадения» переопределяла шаг на scalp, и запрос
    // «шампунь от выпадения» искал средства для кожи головы, а не шампунь.
    // Выпадение теперь уезжает в цель (hair-loss), где ему и место.
    expect(f.hairSub).toBe('shampoo');
    expect(f.goals).toContain('hair-loss');
  });

  /**
   * Раньше «маска Mamonde для волос» давало category=hair без подтипа: слова
   * разнесены брендом, а «маска» сама по себе — общая и для лица. Следствие:
   * поиск молча приносил шампуни вместо маски.
   */
  it('keeps the hair step when a brand separates the words', () => {
    const f = parseMatchQuery('маска Mamonde для волос', products);
    expect(f.brand).toBe('Mamonde');
    expect(f.category).toBe('hair');
    expect(f.hairSub).toBe('hair_mask');
  });

  it('reads an isolated hair word as the hair step', () => {
    expect(parseMatchQuery('гель для волос', products).hairSub).toBe('styling');
    expect(parseMatchQuery('сыворотка для волос', products).hairSub).toBe('hair_serum');
    expect(parseMatchQuery('тоник для волос', products).hairSub).toBe('scalp');
    // Без названия шага запрос остаётся общим волосным.
    expect(parseMatchQuery('уход для волос', products).hairSub).toBeUndefined();
  });

  it('does not steal a face word into the hair step', () => {
    const f = parseMatchQuery('маска для лица', products);
    expect(f.category).toBe('mask');
    expect(f.hairSub).toBeUndefined();
  });

  /**
   * Классификатор каталога (`classifyHairSubtype`) и разбор запроса обязаны
   * понимать одно и то же название одинаково: карточка лежит в одном шаге, а
   * запрос за ней приходит в другой — и выдача выглядит случайной.
   */
  it('ставит тот же приоритет шага, что и классификатор каталога', () => {
    const names = [
      "It's a 10 Leave-In Miracle Detangler",
      'Несмываемый кондиционер 2-в-1',
      'Кондиционер для волос',
      'Шампунь от перхоти',
      'Термозащитный спрей',
      'Hair Masque Nutrition',
      'Гель для волос',
      'Сыворотка для волос',
    ];
    for (const n of names) {
      const parsed = parseMatchQuery(`${n} для волос`, products);
      expect(parsed.hairSub, `запрос «${n}»`).toBe(classifyHairSubtype('', n) ?? undefined);
    }
  });

  it('understands sensitivity and pregnancy wording', () => {
    const calm = parseMatchQuery('уход для чувствительной кожи', products);
    expect(calm.reactive).toBe('yes');
    const preg = parseMatchQuery('крем при беременности', products);
    expect(preg.pregnancySafe).toBe(true);
    expect(preg.category).toBe('cream');
  });

  it('matches a brand written together, the way OBF stores variants', () => {
    // Опечатка в бренде не должна превращаться в чужой бренд: Nivea ≠ «Nivaa».
    expect(parseMatchQuery('nivaa крем', products).brand).toBeUndefined();
    expect(parseMatchQuery('Kiehls крем', products).brand).toBe("Kiehl's Since 1851");
    expect(parseMatchQuery('the ordinary сыворотка', products).brand).toBe('The Ordinary');
  });

  it('общее слово категории никогда не становится брендом', () => {
    // Реальный случай из каталога: у карточки в поле бренда записано название
    // товара — «Serum aktywne do twarzy C.B3». Догадка по префиксу принимала
    // запрос «serum» за этот бренд, и поиск сывороток превращался в фильтр по
    // одной мусорной марке.
    const dirty = [
      ...products,
      product('obf:junk', 'Serum aktywne do twarzy C.B3', 'Serum aktywne do twarzy C.B3', [
        'serum',
      ]),
    ];
    _resetBrandIndexForTests();
    const en = parseMatchQuery('serum', dirty);
    expect(en.brand).toBeUndefined();
    expect(en.category).toBe('serum');
    const enTwo = parseMatchQuery('face serum', dirty);
    expect(enTwo.brand).toBeUndefined();
    expect(enTwo.category).toBe('serum');
    // Настоящий бренд при этом никуда не делся.
    _resetBrandIndexForTests();
    expect(parseMatchQuery('serum the ordinary', dirty).brand).toBe('The Ordinary');
  });

  it('орган сильнее формата: «сыворотка для роста волос» — это волосы', () => {
    const parsed = parseMatchQuery('сыворотка для роста волос', products);
    expect(parsed.category).toBe('hair');
    expect(parsed.hairSub).toBe('hair_serum');
  });

  it('лицо остаётся лицом: правило органа не ломает «маска для лица»', () => {
    expect(parseMatchQuery('маска для лица', products).category).toBe('mask');
    expect(parseMatchQuery('крем для лица', products).category).toBe('cream');
    expect(parseMatchQuery('сыворотка для лица с ниацинамидом', products).category).toBe('serum');
    expect(parseMatchQuery('гель для умывания', products).category).toBe('cleanser');
  });

  it('«без sls» — это трейт, а не текст (аббревиатуру пишут чаще полного слова)', () => {
    const parsed = parseMatchQuery('шампунь без sls', products);
    expect(parsed.traits).toContain('no-sls');
    expect(parsed.textTerms).not.toContain('sls');
    expect(parseMatchQuery('шампунь без сульфатов', products).traits).toContain('no-sls');
  });

  /**
   * Проблема волос — это ЦЕЛЬ, а не шаг. Пока «перхоть» и «выпадение» стояли в
   * HAIR_SUB_STEMS, слово съедалось раньше разбора целей: «средство от перхоти»
   * давало hairSub=scalp, ни одной цели и одну карточку скраба вместо 73 средств
   * от перхоти (замер по живому каталогу).
   */
  it('«средство от перхоти» — цель, а не шаг', () => {
    const f = parseMatchQuery('средство от перхоти', products);
    expect(f.category).toBe('hair');
    expect(f.goals).toContain('hair-dandruff');
    expect(f.hairSub).toBeUndefined();
  });

  it('шаг и цель сосуществуют: «шампунь от перхоти»', () => {
    const f = parseMatchQuery('шампунь от перхоти', products);
    expect(f.hairSub).toBe('shampoo');
    expect(f.goals).toEqual(['hair-dandruff']);
  });

  it('«термозащита» — это и формат, и цель', () => {
    const f = parseMatchQuery('термозащита для волос', products);
    expect(f.hairSub).toBe('styling');
    expect(f.goals).toContain('hair-heat');
  });

  it('защита цвета узнаётся в любом падеже и в другой формулировке', () => {
    expect(parseMatchQuery('шампунь для защиты цвета', products).goals).toContain('hair-color');
    expect(parseMatchQuery('бальзам для окрашенных волос', products).goals).toContain('hair-color');
  });

  it('выпадение и рост — одна цель hair-loss', () => {
    expect(parseMatchQuery('шампунь от выпадения волос', products).goals).toContain('hair-loss');
    expect(parseMatchQuery('сыворотка для роста волос', products).goals).toContain('hair-loss');
  });

  it('в волосном запросе лицевые цели не появляются (и наоборот)', () => {
    const hair = parseMatchQuery('шампунь для увлажнения', products);
    expect(hair.goals).toEqual(['hair-dry']);
    expect(hair.goals).not.toContain('dryness');

    const face = parseMatchQuery('крем для увлажнения лица', products);
    expect(face.goals).toContain('dryness');
    expect(face.goals).not.toContain('hair-dry');
  });

  /**
   * Зона вокруг глаз — отдельное требование. Глазные средства лежат в
   * cream/gel/pads, поэтому без фасета «крем для кожи вокруг глаз» давал 3
   * глазных карточки из 30 обычных кремов (замер по живому каталогу).
   */
  it('понимает «для кожи вокруг глаз» и не оставляет слова в остатке', () => {
    const f = parseMatchQuery('крем для кожи вокруг глаз', products);
    expect(f.eyeOnly).toBe(true);
    expect(f.category).toBe('cream');
    expect(f.textTerms).toEqual([]);
  });

  it('узнаёт зону в других формулировках и языках', () => {
    expect(parseMatchQuery('средство от отёков под глазами', products).eyeOnly).toBe(true);
    expect(parseMatchQuery('under-eye roller', products).eyeOnly).toBe(true);
    expect(parseMatchQuery('contour des yeux', products).eyeOnly).toBe(true);
    expect(parseMatchQuery('гель для век', products).eyeOnly).toBe(true);
  });

  it('обычные запросы не становятся глазными (ресницы и брови — не зона ухода за кожей вокруг глаз)', () => {
    expect(parseMatchQuery('увлажняющий крем для лица', products).eyeOnly).toBe(false);
    expect(parseMatchQuery('тушь для ресниц', products).eyeOnly).toBe(false);
    expect(parseMatchQuery('гель для бровей', products).eyeOnly).toBe(false);
  });

  it('глазные слова съедаются целиком и не светятся «не учли»', () => {
    // Инвариант: слово про ЗОНУ не должно оставаться в textTerms (иначе интерфейс
    // сказал бы «не учли: кожи», хотя мы всё поняли). Прочие содержательные слова
    // («отёков», «морщин») оставаться вправе — их мы честно не умеем фильтровать.
    const zoneWords = [
      'глаз',
      'глаза',
      'глазами',
      'кожи',
      'вокруг',
      'век',
      'под',
      'eye',
      'under',
      'yeux',
      'des',
      'contour',
    ];
    const phrasings = [
      'для кожи вокруг глаз',
      'вокруг глаз',
      'для век',
      'отёков под глазами',
      'under eye',
      'eye',
      'contour des yeux',
    ];
    for (const phrase of phrasings) {
      const f = parseMatchQuery(`крем ${phrase}`, products);
      expect(f.eyeOnly, `формулировка «${phrase}» не распознана`).toBe(true);
      const leaked = f.textTerms.filter((t) => zoneWords.some((w) => t.includes(w)));
      expect(leaked, `«${phrase}» оставило глазные слова: ${leaked.join(', ')}`).toEqual([]);
    }
  });
});

/**
 * Обычные слова не должны становиться маркой (диагноз 07.10.2026), и русская
 * форма обязана переводиться на язык каталога.
 */
describe('parseMatchQuery — слово предметной области не бренд', () => {
  beforeEach(() => _resetBrandIndexForTests());

  const shelf: MatchProduct[] = [
    product('obf:1', 'Mamonde', 'Rose Water Toner', ['toner']),
    product('obf:2', "Kiehl's Since 1851", 'Ultra Facial Cream', ['cream']),
    // Мусорные значения `b`, которые живьём ловились догадкой о бренде.
    product('obf:3', 'RETINOL', 'Retinol Cream', ['cream']),
    product('obf:4', 'Collagen By Watsons', 'Collagen Balm', ['cream']),
    product('obf:5', 'VitaminSea.beauty', 'After Sun Lotion', ['spf']),
    product('obf:6', 'Clean & Clear', 'Cleansing Toner', ['toner']),
  ];

  for (const phrase of ['retinol cream', 'collagen cream', 'vitamin cream', 'clean skin']) {
    it(`«${phrase}» читается как свойство, а не как марка`, () => {
      const f = parseMatchQuery(phrase, shelf);
      expect(f.brand, `«${phrase}» всё ещё съедается брендом`).toBeUndefined();
      expect(f.brandGuess).toBeUndefined();
    });
  }

  it('настоящая марка по-прежнему находится, в том числе по началу названия', () => {
    expect(parseMatchQuery('cream mamonde', shelf).brand).toBe('Mamonde');
    expect(parseMatchQuery('kiehls', shelf).brand).toBe("Kiehl's Since 1851");
  });
});

describe('помощники текстового поиска', () => {
  it('русская форма переводится на язык каталога', () => {
    expect(termSearchVariants('скраб')).toEqual([
      'скраб',
      'scrub',
      'exfoliat',
      'peeling',
      'gommage',
    ]);
    expect(termSearchVariants('мыла')).toContain('soap');
    expect(termSearchVariants('рук')).toContain('hand');
    // Мёд после фолдинга ё→е попадает на ту же основу.
    expect(termSearchVariants('мёд')).toContain('honey');
  });

  it('незнакомое слово остаётся самим собой', () => {
    expect(termSearchVariants('zzzqqq')).toEqual(['zzzqqq']);
    expect(termSearchVariants('terminka')).toEqual(['terminka']);
  });

  it('семья бренда ловит линейки, но не чужие имена', () => {
    expect(brandFamilyMatches('Nivea Sun', 'Nivea')).toBe(true);
    expect(brandFamilyMatches('nivea', 'NIVEA SUN')).toBe(false);
    expect(brandFamilyMatches('Niveax', 'Nivea')).toBe(false);
    expect(brandFamilyMatches('La roche-posay', 'La Roche-Posay')).toBe(true);
  });
});

/**
 * Замер 07.10.2026: из 20 бытовых формулировок цель терялась в 10 — словарь
 * знал только именительный падеж («сухост», но не «сухой/сухого»). Теперь 0.
 * Эти кейсы — не «regex сработал», а обещание, что самое важное слово в
 * запросе не будет выброшено.
 */
describe('parseMatchQuery — падежные формы цели (регрессия 10/20 потерянных целей)', () => {
  const cases: Array<[string, string]> = [
    ['крем для сухой кожи', 'dryness'],
    ['крем для сухого лица', 'dryness'],
    ['тоник для сухой кожи', 'dryness'],
    ['крем от шелушений', 'dryness'],
    ['крем от высыпаний', 'breakouts'],
    ['средство от раздражения', 'redness'],
    ['умывалка для чувствительной кожи', 'redness'],
    ['солнцезащитный крем', 'sun'],
    ['крем с spf', 'sun'],
    ['средство от солнца', 'sun'],
    ['санскрин для лица', 'sun'],
  ];

  for (const [query, goal] of cases) {
    it(`«${query}» → цель ${goal}`, () => {
      const facets = parseMatchQuery(query, products);
      expect(facets.goals, `цель не распознана: goals=[${facets.goals}]`).toContain(goal);
    });
  }

  it('чувствительность остаётся собственностью шага реактивности', () => {
    // Регрессия на правке: «чувствит», добавленный в GOAL_STEMS, съедал токен
    // раньше шага 8 и запрос терял reactive:'yes'. Один токен — один владелец.
    const facets = parseMatchQuery('уход для чувствительной кожи', products);
    expect(facets.reactive).toBe('yes');
    expect(facets.goals).toContain('redness');
  });

  it('солнцезащита не притворяется подсолнечником', () => {
    expect(parseMatchQuery('крем с подсолнечным маслом', products).goals).not.toContain('sun');
  });

  it('вода — не актив: «мицеллярная вода» ищет мицеллярную воду', () => {
    const f = parseMatchQuery('мицеллярная вода', products);
    expect(f.ingredients).toEqual([]);
    expect(f).toMatchObject({ category: 'cleanser', makeupRemover: true });
    expect(f.textTerms).toEqual(['мицеллярная']);
  });

  it('витамин понимается в любом падеже', () => {
    expect(parseMatchQuery('сыворотка с витамином с', products).ingredients).toEqual(['vitamin c']);
  });

  it.each(['солнцезащитный крем 50', 'крем с spf'])('«%s» — это полка SPF', (query) => {
    expect(parseMatchQuery(query, products).category).toBe('spf');
  });

  it('различает эксфолианты и составные категории с пилингом', () => {
    expect(parseMatchQuery('пилинг-скатка', products).category).toBe('exfoliant');
    expect(parseMatchQuery('peeling gel', products).category).toBe('exfoliant');
    expect(parseMatchQuery('эксфолиант', products).category).toBe('exfoliant');
    expect(parseMatchQuery('пилинг пэды', products).category).toBe('pads');
    expect(parseMatchQuery('peeling pad', products).category).toBe('pads');
    expect(parseMatchQuery('exfoliating toner', products).category).toBe('toner');
    expect(parseMatchQuery('peeling cleanser', products).category).toBe('cleanser');
    expect(parseMatchQuery('пилинг маска', products).category).toBe('mask');
  });
});
