/**
 * Тест заготовщика черновиков. Сеть не дёргается: разбирается representative-HTML
 * страницы товара, а живой прогон — это отдельная команда.
 */
import { describe, expect, it } from 'vitest';
import { parseProductPage } from './draft-curated-card';

const PAGE = `
<html><body>
<div class="breadcrumbs">Главная / Базовый уход для лица / Тонизирование / Пэды</div>
<h1>Отшелушивающие пэды для сужения пор medicube Zero Pore Pad 2.0</h1>
<script type="application/ld+json">
{"@context":"https://schema.org","@type":"Product",
 "name":"Отшелушивающие пэды medicube Zero Pore Pad 2.0",
 "sku":"8800256108374",
 "brand":{"@type":"Brand","name":"Medicube"},
 "image":"/upload/iblock/9f4/hash/hollyshop-_26_-_1_.jpg",
 "offers":{"@type":"Offer","price":"2950","priceCurrency":"RUB",
           "availability":"https://schema.org/InStock"}}
</script>
<div class="product__about"><div class="tabs__item" data-rel="specs">
<p class="product__about-specs"><em>Производитель</em><strong>Medicube</strong></p>
<p class="product__about-specs"><em>Вес (гр)</em><strong>155</strong></p>
<p class="product__about-specs"><em>Страна</em><strong>Южная Корея</strong></p>
<p class="product__about-specs"><em>Штрихкод</em><strong>8800256108374</strong></p>
<p class="product__about-specs"><em>Активные компоненты</em><strong>AHA-кислоты, BHA-кислота</strong></p>
</div></div>
<div class="tabs__nav"><div class="tabs__link" data-rel="ingredients">Состав</div></div>
<div class="tabs__item" data-rel="ingredients">Water, Methylpropanediol, Trometamin,
Lactic Acid, Alcohol Denat., 1,2-Hexanediol, Panthenol, Salicylic Acid, Limonene</div>
<div class="tabs__item" data-rel="description"><div>Отшелушивающие пэды абсорбируют излишки себума, растворяют комедоны, помогают в борьбе с чёрными точками, выравнивают тон и избавляют от тусклости, смягчают.</div></div>
<p>Активные компоненты Anti-Sebum P&trade;</p>
</body></html>`;

describe('parseProductPage', () => {
  it('снимает цену, наличие, sku, категорию и состав со страницы', () => {
    const { draft, problems } = parseProductPage(PAGE, 'https://hollyshop.ru/catalog/product/x/');
    expect(problems).toEqual([]);
    expect(draft!.price).toBe(2950);
    expect(draft!.stock).toBe('in_stock');
    expect(draft!.sku).toBe('8800256108374');
    expect(draft!.brand).toBe('Medicube');
    expect(draft!.category).toBe('pads');
    expect(draft!.package).toEqual({ quantity: 155, unit: 'g' });
    expect(draft!.image).toBe('https://hollyshop.ru/upload/iblock/9f4/hash/hollyshop-_26_-_1_.jpg');
    // «1,2-Hexanediol» — не две позиции: состав режется тем же умным сплитом,
    // что и разбор INCI в приложении.
    expect(draft!.rawInci).toContain('1,2-Hexanediol');
    expect(draft!.rawInci[draft!.rawInci.length - 1]).toBe('Limonene');
    expect(draft!.rawInci.some((n) => /Активные компоненты/.test(n))).toBe(false);
  });

  it('черновик помечен needsReview и не содержит выдуманных утверждений', () => {
    const { draft } = parseProductPage(PAGE, 'https://hollyshop.ru/catalog/product/x/');
    expect(draft!.needsReview).toBe(true);
    expect(draft!.support).toEqual([]);
    expect(draft!.role).toBeNull();
  });

  it('нет цены — черновика нет и причина названа (молчаливого нуля быть не может)', () => {
    const noPrice = PAGE.replace(/"price":"2950",\s*/, '');
    const { draft, problems } = parseProductPage(noPrice, 'https://hollyshop.ru/catalog/product/x/');
    expect(draft).toBeUndefined();
    expect(problems.join(' ')).toContain('цены');
  });

  it('кривой список состава тоже блокирует черновик', () => {
    const thin = PAGE.replace(
      /data-rel="ingredients">Water[\s\S]*?<\/div>/,
      'data-rel="ingredients">Water, Parfum</div>',
    );
    const { draft, problems } = parseProductPage(thin, 'https://hollyshop.ru/catalog/product/x/');
    expect(draft).toBeUndefined();
    expect(problems.join(' ')).toContain('INCI');
  });

  it('категория по крошкам не угадывается: явный флаг важнее, без него — причина', () => {
    const noCrumbs = PAGE.replace(/<div class="breadcrumbs">[\s\S]*?<\/div>/, '');
    const { draft, problems } = parseProductPage(noCrumbs, 'https://x/');
    expect(draft).toBeUndefined();
    expect(problems.join(' ')).toContain('категория');
    // С флагом категория перестаёт быть догадкой.
    const ok = parseProductPage(noCrumbs, 'https://x/', { category: 'toner' });
    expect(ok.draft!.category).toBe('toner');
  });

  it('ярлык таба «Состав» не подменяет панель состава', () => {
    // Живая страница даёт два блока data-rel="ingredients": ярлык идёт первым.
    // Старый поиск брал его и добирал текст описания — получался «заполненный»
    // rawInci из фраз, разбитых по запятым.
    const { draft, problems } = parseProductPage(PAGE, 'https://x/');
    expect(problems).toEqual([]);
    expect(draft!.rawInci[0]).toBe('Water');
    expect(draft!.rawInci.every((n) => /^[A-Za-z0-9,()/.\-'° ]+$/.test(n))).toBe(true);
    expect(draft!.rawInci.some((n) => /абсорбируют|излишки|осветляют/.test(n))).toBe(false);
  });

  it('проза вместо состава не проходит проверку правдоподобия', () => {
    const prose = PAGE.replace(
      /data-rel="ingredients">Water[\s\S]*?<\/div>/,
      'data-rel="ingredients">Отшелушивающие пэды абсорбируют излишки себума и растворяют, комедоны и чёрные точки, выравнивают тон</div>',
    );
    const { draft, problems } = parseProductPage(prose, 'https://x/');
    expect(draft).toBeUndefined();
    expect(problems.join(' ')).toContain('INCI');
  });

  it('изображение: объект ImageObject и массив не превращаются в «[object Object]»', () => {
    const asObject = PAGE.replace(
      '"image":"/upload/iblock/9f4/hash/hollyshop-_26_-_1_.jpg"',
      '"image":{"@type":"ImageObject","url":"/upload/iblock/9f4/hash/a.jpg"}',
    );
    expect(parseProductPage(asObject, 'https://x/').draft!.image).toBe(
      'https://hollyshop.ru/upload/iblock/9f4/hash/a.jpg',
    );

    const asArray = PAGE.replace(
      '"image":"/upload/iblock/9f4/hash/hollyshop-_26_-_1_.jpg"',
      '"image":[{"@type":"ImageObject","url":"/upload/iblock/9f4/hash/b.jpg"}]',
    );
    expect(parseProductPage(asArray, 'https://x/').draft!.image).toBe(
      'https://hollyshop.ru/upload/iblock/9f4/hash/b.jpg',
    );

    // Абсолютная ссылка остаётся собой, а не получает чужой домен.
    const absolute = PAGE.replace(
      '"image":"/upload/iblock/9f4/hash/hollyshop-_26_-_1_.jpg"',
      '"image":"https://cdn.example.org/p.jpg"',
    );
    expect(parseProductPage(absolute, 'https://x/').draft!.image).toBe('https://cdn.example.org/p.jpg');
  });

  it('наличие читается и как InStock, и как OutOfStock', () => {
    const oos = PAGE.replace('schema.org/InStock', 'schema.org/OutOfStock');
    expect(parseProductPage(oos, 'https://x/').draft!.stock).toBe('out_of_stock');
  });

  it('цена-артефакт разбора (2 ₽ вместо 2950 ₽) черновик не создаёт', () => {
    // Тот самый баг: захват одной цифры из «2950» дал бы 2 ₽ как «наблюдение».
    const broken = PAGE.replace('"price":"2950"', '"price":"2"');
    const { draft, problems } = parseProductPage(broken, 'https://x/');
    expect(draft).toBeUndefined();
    expect(problems.join(' ')).toContain('артефактом разбора');
  });

  it('AggregateOffer с lowPrice читается', () => {
    const agg = PAGE.replace(
      /"offers":\{[^}]*\}/,
      '"offers":{"@type":"AggregateOffer","lowPrice":"2950","priceCurrency":"RUB","availability":"https://schema.org/InStock"}',
    );
    const { draft, problems } = parseProductPage(agg, 'https://x/');
    expect(problems).toEqual([]);
    expect(draft!.price).toBe(2950);
  });

  it('не-рублёвая валюта не записывается как рубль', () => {
    const usd = PAGE.replace('"priceCurrency":"RUB"', '"priceCurrency":"USD"');
    const { draft, problems } = parseProductPage(usd, 'https://x/');
    expect(draft).toBeUndefined();
    expect(problems.join(' ')).toContain('валюта');
  });

  it('reviewCount не подставляется вместо числа оценок', () => {
    // Витрина отдаёт 4.9 с reviewCount; каталожный count — это оценки.
    const withReviewsOnly = PAGE.replace(
      '"brand":{"@type":"Brand","name":"Medicube"}',
      '"brand":{"@type":"Brand","name":"Medicube"},"aggregateRating":{"@type":"AggregateRating","ratingValue":4.9,"reviewCount":9}',
    );
    const { draft } = parseProductPage(withReviewsOnly, 'https://x/');
    expect(draft!.rating).toEqual({ value: 4.9, reviewCount: 9 });
    expect(draft!.rating?.ratingCount).toBeUndefined();
  });

  it('price числом (как на живой hollyshop) читается', () => {
    const numeric = PAGE.replace('"price":"2950"', '"price":2950');
    const { draft, problems } = parseProductPage(numeric, 'https://x/');
    expect(problems).toEqual([]);
    expect(draft!.price).toBe(2950);
  });

  it('категория берётся из BreadcrumbList, а не из угадывания по CSS-классу', () => {
    // Как на живой странице: отдельный блок JSON-LD с BreadcrumbList.
    const crumbBlock = `<script type="application/ld+json">{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Каталог"},{"@type":"ListItem","position":2,"name":"Пэды"}]}</script>`;
    const withCrumb = PAGE.replace(/<div class="breadcrumbs">[\s\S]*?<\/div>/, crumbBlock);
    const { draft, problems } = parseProductPage(withCrumb, 'https://x/');
    expect(problems).toEqual([]);
    expect(draft!.category).toBe('pads');
  });
});
