import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { packCatalog, unpackCatalog } from './catalogPack';
import type { CompactProduct } from './productsCompile';

const catalog = JSON.parse(
  readFileSync('src/data/products-compiled.json', 'utf8'),
) as CompactProduct[];

describe('catalogPack', () => {
  it('распакованный каталог совпадает с исходным до последнего ингредиента', () => {
    const wire = JSON.parse(JSON.stringify(packCatalog(catalog)));
    expect(unpackCatalog(wire)).toEqual(catalog);
  });

  it('принимает и обычный массив: старый файл мог остаться в кэше', () => {
    expect(unpackCatalog(catalog.slice(0, 2))).toEqual(catalog.slice(0, 2));
  });
});
