/**
 * Переносы строк и сноски с НАСТОЯЩИМ справочником: парсер спрашивает у него,
 * что считать именем ингредиента, и ошибка в ответе склеивает соседние строки.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { ensureCosingLoaded } from './cosingLoader';
import { splitInci } from '../utils/inciParser';

const names = (raw: string) => splitInci(raw).map((token) => token.toLowerCase());

describe('разбор русских списков со справочником', () => {
  beforeAll(ensureCosingLoaded, 60_000);

  it('список по одному в строке не склеивается, даже если в имени есть запятая', () => {
    expect(names('Вода\nГлицерин\nНиацинамид\n1,2-Гександиол\nРетинол\nЛиналоол')).toEqual([
      ...['вода', 'глицерин', 'ниацинамид', '1,2-гександиол', 'ретинол', 'линалоол'],
    ]);
  });

  it.each(['Церамид', 'Ceramide'])('«%s» и «1,2-…» на следующей строке — два имени', (name) => {
    expect(names(`Вода\n${name}\n1,2-Гександиол\nРетинол`)).toEqual([
      ...['вода', name.toLowerCase(), '1,2-гександиол', 'ретинол'],
    ]);
  });

  it('соседние ингредиенты на разных строках остаются разными', () => {
    expect(names('Вода, глицерин\nниацинамид, пантенол')).toEqual([
      ...['вода', 'глицерин', 'ниацинамид', 'пантенол'],
    ]);
  });

  it('название средства над составом не съедает первый ингредиент', () => {
    expect(
      names('Сыворотка с ниацинамидом\nRetinol, Aqua, Glycerin, Panthenol, Linalool'),
    ).toContain('retinol');
  });

  it.each([
    'Aqua, Glycerin, Panthenol*, Retinol.\n*глицерин из органического сырья',
    'Aqua, Jojoba Oil*, Glycerin, Panthenol, Retinol\n*масло жожоба органическое',
  ])('русская сноска не подменяет последний ингредиент: %s', (raw) => {
    expect(names(raw).at(-1)?.replace(/\.$/, '')).toBe('retinol');
  });

  it('имя, разорванное переносом, собирается', () => {
    expect(names('Aqua, Glycerin, Sodium\nHyaluronate, Niacinamide, Panthenol')).toContain(
      'sodium hyaluronate',
    );
  });
});
