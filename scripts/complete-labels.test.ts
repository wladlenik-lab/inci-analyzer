import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildInciNameIndex } from '../src/services/match/productsCompile';
import { missingClaim } from './lib/labelClaims';
import { distance, LabelResolver } from './lib/labelResolver';

/** Правило каталога: этикетка целиком или карточки нет. Здесь проверяется её чтение. */
const load = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const index = buildInciNameIndex(
  load('src/data/cosing-compiled.json'),
  Object.keys(load('src/data/ingredient-knowledge.json')),
  [['fragrance', 'parfum']],
);
const label = new LabelResolver(
  index,
  ['phenoxyethanol', 'niacinamide', 'sodium hyaluronate', 'caprylyl glycol', 'glycerin'],
  load('data/label-fixes.json'),
);

describe('чтение этикетки', () => {
  it('обычный состав читается весь и по порядку', () => {
    const { names, unresolved } = label.resolve(
      'Ingredients: Aqua, Glycerin, Niacinamide, Parfum (Fragrance), CI 77891.',
    );
    expect(unresolved).toEqual([]);
    expect(names.slice(0, 3)).toEqual(['aqua', 'glycerin', 'niacinamide']);
    expect(names).toContain('parfum');
  });

  it('опечатка исправляется, только если догадка одна', () => {
    expect(label.fuzzy('phenoxyethanoI'.toLowerCase())).toBe('phenoxyethanol');
    expect(label.fuzzy('совсем другое слово')).toBeNull();
  });

  it('номер красителя, которого нет в реестре, не проходит', () => {
    expect(label.resolve('Aqua, Glycerin, CI 47005').unresolved).toEqual([]);
    expect(label.resolve('Aqua, Glycerin, CI 47605').unresolved).not.toEqual([]);
  });

  it('незнакомое слово остаётся непрочитанным, а не пропадает молча', () => {
    expect(label.resolve('Aqua, Glycerin, Unobtainium Extractide').unresolved).toHaveLength(1);
  });

  it('вещество внутри рекламной приписки не теряется', () => {
    const read = (text: string) => label.resolve(`Aqua, Glycerin, ${text}`);
    expect(read('Phthalate-Free Fragrance').names).toContain('parfum');
    expect(read('Organic Geranium Oil').names).toContain('pelargonium graveolens flower oil');
    // Имени не знаем: честное «не прочитали», а не тишина.
    expect(read('Organic Moonflower Oil').unresolved).toHaveLength(1);
    expect(read('Fragrance Free').names).not.toContain('parfum');
    expect(read('sans parfum').names).not.toContain('parfum');
  });

  it('«Leaf Extract» без растения не превращается в сорок чужих', () => {
    expect(label.resolve('Aqua, Glycerin, Leaf Extract').names).toEqual(['aqua', 'glycerin']);
  });

  it('расстояние между словами', () => {
    expect(distance('glycerin', 'glycerin', 3)).toBe(0);
    expect(distance('glycerin', 'glycerine', 3)).toBe(1);
  });
});

describe('название против состава', () => {
  it('обещанный актив обязан быть в списке', () => {
    expect(missingClaim('Retinol 0.5% Serum', ['aqua', 'glycerin'])).toBe('ретинол');
    expect(missingClaim('Retinol 0.5% Serum', ['aqua', 'retinol'])).toBeNull();
    expect(missingClaim('Крем с мочевиной', ['aqua', 'urea'])).toBeNull();
  });

  it('«без» значит без', () => {
    expect(missingClaim('Night cream without retinol', ['aqua'])).toBeNull();
  });
});
