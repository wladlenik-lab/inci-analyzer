import { describe, expect, it } from 'vitest';
import { kindOf } from './qa-add-source';

/**
 * Классификатор «кто стоит за страницей» (D-47).
 *
 * Метка «brand» даёт числу право быть принятым в одиночку — харнесс верит
 * изготовителю без второго домена. Поэтому brand-метка обязана требовать
 * совпадения домена с брендом, а не выдаваться за неизвестность.
 */
describe('kindOf', () => {
  it('узнаёт домен бренда и не выдаёт за него чужую витрину', () => {
    expect(kindOf('https://theordinary.com/en-us/x.html', 'The Ordinary')).toBe('brand');
    expect(kindOf('https://www.cosrx.com/products/x', 'COSRX')).toBe('brand');
    expect(kindOf('https://roundlab.com/product/x', 'Round Lab')).toBe('brand');
    // Неизвестный хост — продавец: его заявление обязано подтверждать второй домен.
    expect(kindOf('https://random-beauty-shop.example/x', 'CeraVe')).toBe('retailer');
    expect(kindOf('https://beautyculturegroup.com/product/x', 'Medik8')).toBe('retailer');
  });

  it('базы и регуляторы не становятся брендами', () => {    expect(kindOf('https://incidecoder.com/products/x', 'Nivea')).toBe('database');
    expect(kindOf('https://world.openbeautyfacts.org/product/123', 'Nivea')).toBe('database');
    expect(
      kindOf('https://www.legislation.gov.uk/eur/2009/1223/annex/III', 'Librederm'),
    ).toBe('regulatory');
  });

  it('человеческое подтверждение перекрывает эвристику', () => {
    expect(kindOf('https://deciem.com/x', 'The Ordinary', 'brand')).toBe('brand');
    expect(kindOf('https://theordinary.com/x', 'The Ordinary', 'retailer')).toBe('retailer');
  });

  it('узнаёт бренд с ударением в имени и короткий бренд', () => {
    // Нормализация без снятия диакритики давала «avne» и теряла настоящий сайт
    // бренда; правило «не короче 4 букв» теряло K18.
    expect(kindOf('https://www.eau-thermale-avene.my/p/x', 'Avène')).toBe('brand');
    expect(kindOf('https://www.k18hair.com/products/x', 'K18')).toBe('brand');
    expect(kindOf('https://www.strawberrynet.com/en/x', 'It\'s A 10')).toBe('retailer');
    expect(kindOf('https://www.harrods.com/en-xk/p/x', 'Redken')).toBe('retailer');
  });

  it('узнаёт сайт изготовителя, где имя марки не в домене', () => {
    // Belita — производитель Vitex: это страница изготовителя, а не пересказ.
    expect(kindOf('https://belita.by/katalog/mussy/1293.html', 'Vitex')).toBe('brand');
    // Но чужой марке тот же домен брендом не становится.
    expect(kindOf('https://belita.by/katalog/mussy/1293.html', 'Librederm')).toBe('retailer');
  });

  it('битая ссылка не роняет инструмент и не получает brand', () => {
    expect(kindOf('не url', 'Nivea')).toBe('retailer');
  });
});
