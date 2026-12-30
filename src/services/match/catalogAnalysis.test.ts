import { describe, expect, it } from 'vitest';
import {
  analyzeCatalogProduct,
  catalogCompleteness,
  catalogComposition,
  catalogTitle,
  findCatalogProduct,
  weakestCompleteness,
} from './catalogAnalysis';
import { loadProductDb } from './productDb';
import type { MatchProduct } from './types';

// Partial в хвосте не доказывает обязательные поля, поэтому база полная,
// а приводение к типу стоит после слияния overrides.
const BASE = {
  b: 'Mamonde',
  c: ['cleanser'],
  ci: ['aqua', 'glycerin'],
  i: 'obf:test',
  img: '',
  n: 'Водичка',
  src: 'seed',
  t: 1,
  tr: [],
} satisfies MatchProduct;

const card = (over: Partial<MatchProduct> = {}): MatchProduct => ({ ...BASE, ...over });

describe('catalogComposition — из чего строится разбор', () => {
  it('кура-формула полнее распознанного подмножества', () => {
    expect(catalogComposition(card({ ci: ['aqua'] }))).toBe('Aqua');
    expect(
      catalogComposition(
        card({ face: { rawInci: ['aqua', 'butylene glycol', 'propanediol'] } as never }),
      ),
    ).toBe('Aqua, Butylene glycol, Propanediol');
  });

  /**
   * Полнота — три состояния, а не два. Раньше `cmp === undefined` (а таких в
   * дампе 1411 карточка из 1423) означало «полный состав», и плашка о
   * неполноте не могла появиться ни на одном средстве.
   */
  it('различает подтверждённый, неполный и неизвестный состав', () => {
    expect(catalogCompleteness(card({}))).toBe('unknown');
    expect(catalogCompleteness(card({ cmp: 0.62 }))).toBe('partial');
    expect(catalogCompleteness(card({ cmp: 1 }))).toBe('verified');
    expect(catalogCompleteness(card({ cmp: 0.62, face: {} as never }))).toBe('verified');
  });

  it('сравнение берёт самый слабый из двух составов', () => {
    expect(weakestCompleteness('verified', 'partial')).toBe('partial');
    expect(weakestCompleteness('unknown', 'partial')).toBe('partial');
    expect(weakestCompleteness('verified', 'unknown')).toBe('unknown');
    expect(weakestCompleteness('verified', 'verified')).toBe('verified');
  });

  it('заголовок содержит бренд и название', () => {
    expect(catalogTitle(card({ b: 'Bobbi Brown', n: 'Long-wear shadow' }))).toBe(
      'Bobbi Brown · Long-wear shadow',
    );
  });
});

describe('analyzeCatalogProduct — тот же движок, что и у ручного ввода', () => {
  it('разбирает реальную карточку каталога и не выдумывает её', async () => {
    const db = await loadProductDb();
    const target = db.products.find((p) => p.ci.some((n) => /retinol/i.test(n)));
    expect(target).toBeTruthy();

    const built = await analyzeCatalogProduct(target!.i, {
      skinType: 'normal',
      concerns: [],
      ageRange: '25-34',
      sensitivity: 'low',
      pregnancy: false,
      hairType: 'straight',
      scalpType: 'normal',
      goals: ['clear'],
      language: 'ru',
      allergies: [],
    } as never);

    expect(built).not.toBeNull();
    expect(built!.product.i).toBe(target!.i);
    // Живой каталог сегодня не несёт `cmp` ни у одной нераспознанной карточки,
    // поэтому «подтверждённый состав» — только про кура-позиции.
    expect(built!.completeness).not.toBe('verified');
    expect(built!.analysis.ingredients.length).toBeGreaterThan(3);
    expect(Number.isFinite(built!.analysis.overallScore)).toBe(true);
    expect(built!.analysis.productTypeRu).toContain(target!.b);
    expect(built!.analysis.productName).toBe(catalogTitle(target!));
    // Разбор детерминирован: тот же состав даёт те же ингредиенты.
    const again = await analyzeCatalogProduct(target!.i, {
      skinType: 'normal',
      concerns: [],
      ageRange: '25-34',
      sensitivity: 'low',
      pregnancy: false,
      hairType: 'straight',
      scalpType: 'normal',
      goals: ['clear'],
      language: 'ru',
      allergies: [],
    } as never);
    expect(again!.analysis.ingredients.map((i) => i.name)).toEqual(
      built!.analysis.ingredients.map((i) => i.name),
    );
    expect(again!.analysis.overallScore).toBe(built!.analysis.overallScore);
    // id нарратива: вариант формулировок выбирается хешем analysis.id, поэтому
    // повторный расчёт той же карточки обязан дать тот же id, а не новый UUID.
    expect(built!.analysis.id).toBe(`catalog-${target!.i}`);
    expect(again!.analysis.id).toBe(built!.analysis.id);
  }, 30_000);

  it('ушедшей карточки нет — и это null, а не пустой разбор', async () => {
    expect(await findCatalogProduct('obf:нет-такого')).toBeUndefined();
    expect(await analyzeCatalogProduct('obf:нет-такого', { language: 'ru' } as never)).toBeNull();
  });
});
