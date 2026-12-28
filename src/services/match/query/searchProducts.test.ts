/**
 * searchProducts.test.ts — обещания поиска по строке запроса.
 *
 * Проверяем не «нашли что-то», а три честности:
 *  1) бренд и категория применяются жёстко, и если совпадений нет — рядом
 *     кладётся именно то, что объясняет причину (а не случайный товар);
 *  2) страна выдаётся только подтверждённой, иначе — отдельной корзиной;
 *  3) безопасность (аллергии, беременность, декоративка) не ослабляется никогда,
 *     даже если из-за неё выдача пустая.
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { diversify, ladderFor, searchProducts, type Scored } from './searchProducts';
import { parseMatchQuery, _resetBrandIndexForTests } from './parseMatchQuery';
import { faceFixture } from '../../../test/matchFixtures';
import type { MatchProduct, MatchProfileContext } from '../types';

const profile: MatchProfileContext = {
  pregnancy: false,
  sensitivity: 'low',
  strictMode: false,
  allergies: [],
};

const make = (
  i: string,
  b: string,
  n: string,
  c: MatchProduct['c'],
  extra: Partial<MatchProduct> = {},
): MatchProduct => ({
  i,
  b,
  n,
  c,
  ci: ['aqua', 'glycerin'],
  tr: ['no-fragrance', 'no-alcohol'],
  t: 1,
  img: '',
  q: 80,
  pop: 50,
  src: 'obf',
  ...extra,
});

const catalog: MatchProduct[] = [
  make('obf:mamonde-toner', 'Mamonde', 'Rose Water Toner', ['toner'], { cf: ['hydration'] }),
  make('obf:cosrx-clean', 'COSRX', 'Low PH Good Morning Gel Cleanser', ['cleanser']),
  make('obf:boss-clean', 'Bobbi Brown', 'Soothing Cleansing Oil Face Cleanser', ['cleanser']),
  make('obf:ldw-clean', 'La Roche-Posay', 'Micellar Water', ['cleanser']),
  make('obf:acme-clean', 'Acme Care', 'Micellar Cleansing Water', ['cleanser']),
  make('obf:bo-joseon-serum', 'Beauty of Joseon', 'Glow Serum Propolis', ['serum'], {
    cf: ['pigmentation', 'dull'],
  }),
  make('obf:retinol-serum', 'Mediheal', 'Retinol Barrier Serum', ['serum'], {
    ci: ['aqua', 'retinol', 'squalane'],
  }),
  make('obf:nivea-shadow', 'Nivea', 'Long-Wear Cream Shadow Stick', ['cream']),
  make('obf:fragrance-heavy', 'Some Brand', 'Perfumed Face Cream', ['cream'], {
    ci: ['aqua', 'parfum'],
    tr: [],
  }),
  make('obf:preg-avoid', 'Preg Brand', 'Retinoid Night Cream', ['cream'], { p: 1 }),
];

const search = (query: string, ctx = profile) =>
  searchProducts(catalog, parseMatchQuery(query, catalog), ctx);

/**
 * Сквозная защита на дефект, который пользователь видел как «100% совпадение»
 * не по тому органу (проклик 15.10.2026): сырая OBF-карточка кондиционера для
 * волос несла лицевые полки `serum`+`cream`, и честный подсчёт совпадений
 * поднимал её в топ лицевого запроса. Проверяется ровно тот путь, что идёт в
 * приложении: нормализация полок → поиск.
 */
it('лицевой запрос не выдаёт средство для волос, даже с двойной полкой в карточке', async () => {
  const { normalizeProductCategories } = await import('../productsCompile');
  const raw: MatchProduct[] = [
    make(
      'obf:elidor-serum',
      'Elidor',
      'Brezilya Keratin Terapisi Serum Bakım Kremi',
      ['serum', 'cream', 'hair'] as MatchProduct['c'],
      {
        hc: 'conditioner',
        cf: ['hydration', 'repair'],
      } as Partial<MatchProduct>,
    ),
    make('obf:ordinary-ha', 'The Ordinary', 'Hyaluronic Acid 2% + B5', ['serum'], {
      cf: ['hydration', 'dryness'],
    }),
  ];
  const fixed = raw.map((p) => normalizeProductCategories(p));
  expect(fixed[0].c).toEqual(['hair']);

  const facets = parseMatchQuery('увлажняющая сыворотка для сухой кожи', fixed);
  const out = searchProducts(fixed, facets, profile);
  expect(out.results.map((r) => r.product.i)).not.toContain('obf:elidor-serum');
  expect(out.results[0]?.product.i).toBe('obf:ordinary-ha');
});

describe('searchProducts', () => {
  beforeEach(() => _resetBrandIndexForTests());

  it('finds a Korean cleanser and does not invent a brand', () => {
    const r = search('мне нужна корейская умывалка');
    expect(r.facets.category).toBe('cleanser');
    expect(r.facets.origin).toBe('korean');
    expect(r.results.map((x) => x.product.i)).toContain('obf:cosrx-clean');
    // LRP — французский, в точной выдаче его быть не должно.
    expect(r.results.map((x) => x.product.i)).not.toContain('obf:ldw-clean');
  });

  it('separates an unverified country instead of guessing', () => {
    const r = search('средство для снятия макияжа от европейского бренда');
    expect(r.facets.makeupRemover).toBe(true);
    const ids = r.results.map((x) => x.product.i);
    // Подтверждённая Европа — в выдаче.
    expect(ids).toEqual(['obf:ldw-clean']);
    // Не подтверждённая страна — отдельно, и без ярлыка «европейский».
    expect(r.unverified.map((x) => x.product.i)).toEqual(['obf:acme-clean']);
    // Америкa и Корея не «европейские» — их нет ни там, ни там.
    expect(r.unverified.map((x) => x.product.i)).not.toContain('obf:boss-clean');
  });

  it('keeps a named brand hard and explains a missing category', () => {
    const r = search('умывалка Mamonde');
    expect(r.facets.brand).toBe('Mamonde');
    // Бренд остался жёстким, а категория снята и названа вслух.
    expect(r.results.map((x) => x.product.i)).toEqual(['obf:mamonde-toner']);
    expect(r.relaxed).toContain('category');
  });

  it('combines brand + category into a real filter', () => {
    const r = search('крем Bobbi Brown');
    expect(r.results.map((x) => x.product.i)).toEqual(['obf:boss-clean']);
  });

  it('treats an ingredient as a hard wish with an honest note when dropped', () => {
    const withRetinol = search('сыворотка с ретинолом');
    expect(withRetinol.facets.ingredients).toEqual(['retinol']);
    expect(withRetinol.results.map((x) => x.product.i)).toEqual(['obf:retinol-serum']);

    const missing = search('сыворотка с бакучиолом');
    expect(missing.relaxed).toContain('ingredients');
    expect(missing.results.length).toBeGreaterThan(0);
  });

  it('ranks goal support above the rest', () => {
    const r = search('сыворотка от пигментных пятен');
    expect(r.facets.goals[0]).toBe('marks');
    expect(r.results[0].product.i).toBe('obf:bo-joseon-serum');
    expect(r.results[0].matchedConcerns.length).toBeGreaterThan(0);
  });

  it('never surfaces decorative cosmetics, pregnancy-unsafe or allergen products', () => {
    expect(search('крем').results.map((x) => x.product.i)).not.toContain('obf:nivea-shadow');
    const preg = search('крем при беременности', { ...profile, pregnancy: true });
    expect(preg.results.map((x) => x.product.i)).not.toContain('obf:preg-avoid');
    const allergy = search('крем', { ...profile, allergies: ['парфюм'] });
    expect(allergy.results.map((x) => x.product.i)).not.toContain('obf:fragrance-heavy');
    expect(allergy.safetyExcluded).toBeGreaterThan(0);
  });

  it('reports words that matched nothing instead of hiding them', () => {
    const r = search('сыворотка с улиточным муцином и экстреное слово');
    expect(r.unmatchedTerms.length).toBeGreaterThan(0);
  });

  it('фильтр цены работает классом, а не наблюдённым рублём', () => {
    // Раньше лимит в рублях резал только те 14 карточек, у которых цена была,
    // а остальные 1413 проходили мимо фильтра — то есть «до 900 ₽» означало
    // «почти всё». Теперь ограничение честно для всего каталога: класс `t`.
    const affordable = make('obf:cheap-cleanser', 'Balea', 'Cleansing gel', ['cleanser'], { t: 0 });
    const premium = make('obf:rich-cleanser', 'Clinique', 'Cleansing foam', ['cleanser'], { t: 2 });
    const pool = [affordable, premium, ...catalog];

    const within = searchProducts(pool, parseMatchQuery('умывалка до 1500 рублей', pool), profile);
    expect(within.facets.priceClass).toBe(0);
    expect(within.facets.statedBudget).toBe(1500);
    expect(within.results.map((r) => r.product.i)).toContain('obf:cheap-cleanser');
    expect(within.results.map((r) => r.product.i)).not.toContain('obf:rich-cleanser');

    // Класс 2 уже пускает премиум: снятый человеком фильтр возвращается,
    // а не «до 5000» = «ничего не фильтруем».
    const wider = searchProducts(pool, parseMatchQuery('умывалка до 5000 рублей', pool), profile);
    expect(wider.facets.priceClass).toBe(2);
    expect(wider.results.map((r) => r.product.i)).toContain('obf:rich-cleanser');
  });

  describe('подтип волос — настоящий фильтр, а не украшение запроса', () => {
    const hair: MatchProduct[] = [
      make('obf:mask-garnier', 'Garnier', 'Fructis Masque Nutrition', ['hair'], {
        hc: 'hair_mask',
      }),
      make('obf:mask-lanza', 'Lanza', 'Healing Value Hair Mask', ['hair'], {
        hc: 'hair_mask',
        q: 95,
      }),
      make('obf:shampoo-timotei', 'Timotei', 'Deep Clean Shampoo', ['hair'], { hc: 'shampoo' }),
      make('obf:oil-argan', 'The Ordinary', '100% Organic Argan Oil', ['hair'], { hc: 'hair_oil' }),
      // Карточка без распознанного шага участвует только в общих волосных потоках.
      make('obf:mystery-hair', 'BrandX', 'Hair Ritual concentrate', ['hair']),
    ];
    const hairSearch = (query: string) =>
      searchProducts(hair, parseMatchQuery(query, hair), profile);

    it('«маска для волос» не выдаёт шампунь и масло', () => {
      const r = hairSearch('нужна маска для волос');
      expect(r.facets.hairSub).toBe('hair_mask');
      expect(r.results.length).toBe(2);
      expect(r.results.every((x) => x.product.hc === 'hair_mask')).toBe(true);
      expect(r.relaxed).toEqual([]);
    });

    it('разные названные шаги дают разную выдачу, а не один и тот же список', () => {
      const masks = hairSearch('маска для волос').results.map((x) => x.product.i);
      const shampoo = hairSearch('шампунь для волос').results.map((x) => x.product.i);
      const oil = hairSearch('масло для волос').results.map((x) => x.product.i);
      expect(new Set([masks.join(), shampoo.join(), oil.join()]).size).toBe(3);
      expect(shampoo).toEqual(['obf:shampoo-timotei']);
      expect(oil).toEqual(['obf:oil-argan']);
    });

    it('шага нет в каталоге — снимаем только его и честно об этом говорим', () => {
      const r = hairSearch('скраб для кожи головы');
      expect(r.facets.hairSub).toBe('scalp');
      expect(r.relaxed).toEqual(['hairSub']);
      // Категория осталась: показаны волосы, а не чужой орган.
      expect(r.results.every((x) => x.product.c.includes('hair'))).toBe(true);
    });

    it('карточка без распознанного шага не притворяется маской', () => {
      const r = hairSearch('маска для волос');
      expect(r.results.map((x) => x.product.i)).not.toContain('obf:mystery-hair');
      // …а без требования к шагу она в выдаче обычное дело.
      expect(hairSearch('уход для волос').results.map((x) => x.product.i)).toContain(
        'obf:mystery-hair',
      );
    });

    it('с названным брендом подтип снимается раньше категории и даёт верный шаг сверху', () => {
      const r = hairSearch('маска Garnier для волос');
      expect(r.facets.brand).toBe('Garnier');
      // У бренда есть только маска → ничего снимать не пришлось.
      expect(r.results.map((x) => x.product.i)).toEqual(['obf:mask-garnier']);

      const noMask = searchProducts(
        hair.filter((p) => p.b === 'Timotei' || p.b === 'BrandX'),
        parseMatchQuery('маска Timotei для волос', hair),
        profile,
      );
      expect(noMask.relaxed).toContain('hairSub');
      expect(noMask.results.map((x) => x.product.i)).toContain('obf:shampoo-timotei');
    });
  });

  describe('запрос, который ни на что не совпал, не выдаёт весь каталог', () => {
    it('бессмысленный текст — пустая выдача при честном списке нераспознанного', () => {
      const r = searchProducts(catalog, parseMatchQuery('zzzqqq', catalog), profile);
      expect(r.results).toHaveLength(0);
      expect(r.unverified).toHaveLength(0);
      expect(r.unmatchedTerms.length).toBeGreaterThan(0);
      // Каталог просмотрен целиком: пустой ответ — это «не нашли», а не «не искали».
      expect(r.scanned).toBeGreaterThan(0);
    });

    it('нераспознанный текст про не-косметику тоже не показывает случайные товары', () => {
      const r = searchProducts(
        catalog,
        parseMatchQuery('подарок маме на юбилей', catalog),
        profile,
      );
      expect(r.results).toHaveLength(0);
    });

    it('текст без ограничений поднимает совпадение наверх, а не прячет его', () => {
      const r = searchProducts(catalog, parseMatchQuery('propolis', catalog), profile);
      expect(r.results.length).toBeGreaterThan(0);
      // Без жёстких фасетов текст не отсекает каталог, а ранжирует: карточка с
      // совпадением обязана быть вверху, и «не учли» при этом пустое.
      expect(r.results.slice(0, 3).map((x) => x.product.i)).toContain('obf:bo-joseon-serum');
      expect(r.unmatchedTerms).toHaveLength(0);
    });

    it('распознанное ограничение не превращает выдачу в пустую: его снимает лестница', () => {
      const r = searchProducts(catalog, parseMatchQuery('маска для лица', catalog), profile);
      expect(r.results.length).toBeGreaterThan(0);
    });

    it('пустая строка — режим просмотра каталога, а не «ничего не найдено»', () => {
      const r = searchProducts(catalog, parseMatchQuery('', catalog), profile);
      expect(r.results.length).toBeGreaterThan(0);
    });

    it('разговорное «какой-нибудь хороший уход» не выдаёт случайные карточки', () => {
      // Замер 07.10.2026: такой запрос получал 30 карточек каталога, потому что
      // разбор отбрасывает шум как textTerms=[] и прежний `nothingFound` не
      // срабатывал. Пустой строке (режим просмотра) противостоит НЕ пустой
      // запрос, из которого мы не поняли ничего.
      for (const q of ['какой-нибудь хороший уход', 'посоветуй средство', 'подбери что-нибудь']) {
        const r = search(q);
        expect(r.results, `«${q}» вернул случайную выдачу`).toHaveLength(0);
      }
    });
  });

  describe('зона вокруг глаз — фильтр, а не пожелание', () => {
    const eyePool: MatchProduct[] = [
      make('obf:face-cream', 'CeraVe', 'Moisturising Cream', ['cream']),
      make('obf:eye-cream', 'La Roche-Posay', 'Redermes Rides Eye Cream', ['cream'], {
        eye: 1,
      }),
      make('obf:eye-pad', 'Eveline', 'Hydrogel eye pads', ['pads'], { eye: 1 }),
      // Кура-карточка лица без флага eye: она проходит порог качества, поэтому
      // тем более не должна попадать в глазной запрос.
      faceFixture({ i: 'curated:face-cream-2', b: 'Facetheory', n: 'Barrier Repair Cream' }),
    ];
    const eyeSearch = (query: string) =>
      searchProducts(eyePool, parseMatchQuery(query, eyePool), profile);

    it('«крем для кожи вокруг глаз» не отдаёт обычный крем для лица', () => {
      const r = eyeSearch('крем для кожи вокруг глаз');
      expect(r.facets.eyeOnly).toBe(true);
      expect(r.results.length).toBeGreaterThan(0);
      expect(r.results.every((x) => x.product.eye === 1)).toBe(true);
      expect(r.results.map((x) => x.product.i)).not.toContain('obf:face-cream');
    });

    it('глазное средство вне названной категории всё равно находится', () => {
      // Патчи для глаз — не cream; требование к зоне важнее догадки о формате.
      const r = eyeSearch('средство для кожи вокруг глаз');
      expect(r.results.map((x) => x.product.i)).toContain('obf:eye-pad');
    });

    it('если глазных карточек нет вовсе — фильтр снимается и это сказано вслух', () => {
      const noEyes = eyePool.filter((p) => p.eye !== 1);
      const facets = parseMatchQuery('крем для кожи вокруг глаз', noEyes);
      expect(facets.eyeOnly).toBe(true);
      const r = searchProducts(noEyes, facets, profile);
      expect(r.results.length).toBeGreaterThan(0);
      expect(r.relaxed).toContain('eyeOnly');
    });

    it('глазное требование — это распознанный фасет, а не «пустой запрос»', () => {
      // Регрессия: `eyeOnly` не входил в список признанных фасетов, и запрос
      // «средство от отёков под глазами» (слово «отёков» ни с чем не совпал)
      // получало честный пустой экран вместо глазных средств.
      const r = eyeSearch('средство от отёков под глазами');
      expect(r.facets.eyeOnly).toBe(true);
      expect(r.results.length).toBeGreaterThan(0);
      expect(r.results.every((x) => x.product.eye === 1)).toBe(true);
    });

    it('зона снимается последней: класс цены и пожелания уходят раньше', () => {
      const ladder = ladderFor(parseMatchQuery('крем для кожи вокруг глаз до 2000 рублей', []));
      expect(ladder.indexOf('eyeOnly')).toBeGreaterThan(ladder.indexOf('priceClass'));
      expect(ladder.indexOf('eyeOnly')).toBeGreaterThan(ladder.indexOf('category'));
    });
  });

  describe('цель ухода за волосами подтверждается составом, а не названием', () => {
    const hair: MatchProduct[] = [
      make('obf:zpt-shampoo', 'Vichy', 'Anti-Dandruff Shampoo', ['hair'], {
        hc: 'shampoo',
        ci: ['aqua', 'zinc pyrithione', 'salicylic acid'],
      }),
      make('obf:plain-shampoo', 'Timotei', 'Deep Clean Shampoo', ['hair'], {
        hc: 'shampoo',
        ci: ['aqua', 'sodium laureth sulfate'],
      }),
      make('obf:panthenol-mask', 'Brand', 'Hydrating Hair Mask', ['hair'], {
        hc: 'hair_mask',
        ci: ['aqua', 'panthenol', 'glycerin'],
      }),
    ];
    const search = (q: string) => searchProducts(hair, parseMatchQuery(q, hair), profile);

    it('«средство от перхоти» поднимает наверх то, что подтверждает цель', () => {
      const r = search('средство от перхоти');
      expect(r.facets.goals).toContain('hair-dandruff');
      expect(r.results[0].product.i).toBe('obf:zpt-shampoo');
      expect(r.results[0].matchedConcerns).toContain('hair-dandruff');
    });

    it('нажатая цель становится жёстким фильтром: без маркеров карточка не проходит', () => {
      const facets = parseMatchQuery('шампунь от перхоти', hair);
      const r = searchProducts(
        hair,
        { ...facets, explicit: [...facets.explicit, 'goals'] },
        profile,
      );
      expect(r.results.map((x) => x.product.i)).toEqual(['obf:zpt-shampoo']);
    });

    it('цель не выдумывается: у простого шампуня нет подтверждения hair-loss', () => {
      const r = search('шампунь для роста волос');
      expect(r.facets.goals).toContain('hair-loss');
      const plain = r.results.find((x) => x.product.i === 'obf:plain-shampoo');
      expect(plain).toBeTruthy();
      expect(plain?.matchedConcerns ?? []).not.toContain('hair-loss');
    });

    it('«увлажнение волос» — это hair-dry, и маска с пантенолом его подтверждает', () => {
      const r = search('маска для увлажнения волос');
      expect(r.facets.goals).toEqual(['hair-dry']);
      expect(r.results[0].product.i).toBe('obf:panthenol-mask');
      expect(r.results[0].matchedConcerns).toContain('hair-dry');
    });
  });
});

/**
 * Диагноз 07.10.2026: «средств по моему запросу не нашлось, хотя их тысячи».
 * Отдельная полка — точные списки в основных тестах не должны зависеть от этих
 * карточек.
 */
describe('searchProducts — пустая выдача на том, что в каталоге есть', () => {
  const shelf: MatchProduct[] = [
    make('obf:nivea-cream', 'Nivea', 'Soft Cream', ['cream'], { q: 30 }),
    make('obf:nivea-sun', 'Nivea Sun', 'Sun Protect Spray', ['spf'], { q: 41 }),
    make('obf:nivea-men', 'Nivea Men', 'Deep Impact Wash', ['cleanser'], { q: 70 }),
    make('obf:garnier-hair', 'Garnier Ultra Doux', 'Olive Oil Mask', ['hair'], {
      hc: 'hair_mask',
      q: 33,
    }),
    make('obf:syoss-shampoo', 'Syoss', 'Repair Shampoo', ['hair'], { hc: 'shampoo', q: 53 }),
    make('obf:scrub-wash', 'TestLab', 'Sugar Face Scrub', ['cleanser'], { q: 60 }),
    make('obf:hand-creme', 'dm Balea', 'Handcreme Urea 5%', ['cream'], { q: 62 }),
    // Мусорное значение поля `b`: в живом каталоге такие «марки» есть, и раньше
    // слово-актив превращало запрос в фильтр по ним.
    make('obf:retinol-garbage', 'RETINOL', 'Retinol Night Cream', ['cream'], { q: 40 }),
    make('obf:expect-cream', 'Expect Brand', 'Retinoid Night Cream', ['cream'], { p: 1, q: 80 }),
  ];
  const searchShelf = (q: string, ctx = profile) =>
    searchProducts(shelf, parseMatchQuery(q, shelf), ctx);

  it('марка находит и свои линейки, а не только точкое написание', () => {
    const r = searchShelf('nivea');
    expect(r.facets.brand).toBeTruthy();
    expect(r.results.map((x) => x.product.i).sort()).toEqual([
      'obf:nivea-cream',
      'obf:nivea-men',
      'obf:nivea-sun',
    ]);
    expect(r.results.map((x) => x.product.i)).not.toContain('obf:garnier-hair');
  });

  it('порог качества не прячет карточки названной марки', () => {
    // Единственная карточка Syoss ниже порога подбора, но искали именно её.
    expect(searchShelf('syoss').results.map((x) => x.product.i)).toEqual(['obf:syoss-shampoo']);
  });

  it('обзор категории остаётся подбором: порог качества продолжает работать', () => {
    const r = searchShelf('крем');
    expect(r.results.map((x) => x.product.i)).toContain('obf:hand-creme');
    // q<55 — гигиена формулы, и в «подбери крем» такая карточка не едет.
    expect(r.results.map((x) => x.product.i)).not.toContain('obf:nivea-cream');
  });

  it('русское название формы находит латинское название карточки', () => {
    const scrub = searchShelf('скраб для лица');
    expect(scrub.results.map((x) => x.product.i)).toContain('obf:scrub-wash');
    // Слово не должно светиться в «не учли»: мы его поняли и перевели.
    expect(scrub.unmatchedTerms).toEqual([]);

    const hand = searchShelf('крем для рук');
    expect(hand.unmatchedTerms).toEqual([]);
    expect(hand.results[0].product.i).toBe('obf:hand-creme');
  });

  it('обычное слово-актив не становится фильтром по мусорной марке', () => {
    const r = searchShelf('retinol cream');
    expect(r.facets.brand).toBeUndefined();
    expect(r.facets.category).toBe('cream');
    expect(r.facets.textTerms).toContain('retinol');
    expect(r.results.length).toBeGreaterThan(0);
  });

  it('марка замыкает лестницу и обязана быть названа, когда её сняли', () => {
    const ladder = ladderFor(parseMatchQuery('умывалка Nivea', shelf));
    expect(ladder[ladder.length - 1]).toBe('brand');

    // Под маркой нет ни одной карточки, которую разрешает безопасность: выдача
    // не пустая, а снятие названа.
    const r = searchShelf('Expect Brand', { ...profile, pregnancy: true });
    expect(r.results.length).toBeGreaterThan(0);
    expect(r.relaxed).toEqual(['brand']);
    expect(r.results.map((x) => x.product.i)).not.toContain('obf:expect-cream');
  });

  it('diversify preserves monotonically non-increasing match percent within uniform-relevance head', () => {
    const mkScored = (id: string, brand: string, q: number, dem: number, face = false): Scored => {
      const p = make(id, brand, `${brand} Cream`, ['cream'], { q, dem });
      if (face) return { ...scoredBase(faceFixture(p)), bonus: q / 25 + dem / 60 + 6 };
      return { ...scoredBase(p), bonus: q / 25 + dem / 60 };
    };
    const scoredBase = (p: MatchProduct): Scored => ({
      product: p,
      score: 25,
      relevance: 25,
      bonus: 0,
      matched: [],
      matchedConcerns: [],
      matchedTraits: [],
      originVerified: true,
      signals: 1,
      hits: 1,
    });

    // Two top-tier items from the same brand (pct ~90), followed by a different-brand item with lower pct (~69)
    const items = [
      mkScored('a1', 'BrandA', 90, 60, true),
      mkScored('a2', 'BrandA', 90, 60, true),
      mkScored('b1', 'BrandB', 90, 60, true),
      mkScored('c1', 'BrandC', 75, 10, false),
      mkScored('c2', 'BrandD', 70, 5, false),
    ];
    const diversified = diversify(items);
    const pcts = diversified.map((s) => Math.round(55 + Math.min(1, s.bonus / 11.67) * 40));
    for (let i = 1; i < pcts.length; i++) {
      expect(pcts[i]).toBeLessThanOrEqual(pcts[i - 1]);
    }
    // Within the tied top tier, BrandB should still be interleaved before the second BrandA
    expect(diversified[0].product.b).toBe('BrandA');
    expect(diversified[1].product.b).toBe('BrandB');
    expect(diversified[2].product.b).toBe('BrandA');
  });

  it('searchProducts category results never invert percent across head cards', () => {
    const brands = ['BrandOne', 'BrandOne', 'BrandOne', 'BrandTwo', 'BrandThree', 'BrandFour'];
    const bigPool: MatchProduct[] = Array.from({ length: 18 }, (_, idx) =>
      make(`obf:item-${idx}`, brands[idx % brands.length], `Cream ${idx}`, ['cream'], {
        q: 95 - (idx % 6) * 5,
        dem: 80 - (idx % 5) * 15,
      }),
    );
    const r = searchProducts(bigPool, parseMatchQuery('крем', bigPool), profile);
    for (let i = 1; i < r.results.length; i++) {
      expect(r.results[i].percent).toBeLessThanOrEqual(r.results[i - 1].percent);
    }
  });
});
