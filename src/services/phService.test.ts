import { describe, expect, it } from 'vitest';
import { PH_MAP, checkPHConflicts, phZoneClashes, phZoneFor } from './phService';
import type { Ingredient } from '../types';

/**
 * Реестр pH живёт в двух местах: движок строит по нему конфликты, аудит сверяет
 * с ним же заявление бренда о pH. Эти тесты держат оба использования — иначе
 * «конфликт pH» на экране становится украшением (дефект D-29: в legacy-ветке
 * conflicts вообще не доезжали до результата, а харнесс этого не видел).
 */

function ingredient(name: string, position = 0): Ingredient {
  return { name, position } as Ingredient;
}

const emptyMap = new Map<string, never[]>();

describe('checkPHConflicts: только обоснованные конфликты', () => {
  it('ENG-07: витамин C + гиалуроновая кислота — ложного конфликта НЕТ', () => {
    // HA стабильна в диапазоне pH готовой формулы; прежний «конфликт» с
    // советом «разнести на 20–30 минут» внутри одного флакона был мифом.
    const conflicts = checkPHConflicts(
      [ingredient('Ascorbic Acid'), ingredient('Hyaluronic Acid')],
      emptyMap as never,
    );
    expect(conflicts).toEqual([]);
  });

  it('ENG-07: ниацинамид + кислоты — ложного конфликта НЕТ', () => {
    const conflicts = checkPHConflicts(
      [ingredient('Niacinamide'), ingredient('Glycolic Acid'), ingredient('Ascorbic Acid')],
      emptyMap as never,
    );
    expect(conflicts).toEqual([]);
  });

  it('две кислоты с пересекающимися зонами — ложного конфликта нет', () => {
    const conflicts = checkPHConflicts(
      [ingredient('Glycolic Acid'), ingredient('Lactic Acid'), ingredient('Salicylic Acid')],
      emptyMap as never,
    );
    expect(conflicts).toEqual([]);
  });

  it('актив вне реестра не рождает конфликт', () => {
    const conflicts = checkPHConflicts(
      [ingredient('Ascorbic Acid'), ingredient('Glycerin'), ingredient('Squalane')],
      emptyMap as never,
    );
    expect(conflicts).toEqual([]);
  });

  it('нейтральные соседи (ниацинамид + церамид) не конфликтуют', () => {
    const conflicts = checkPHConflicts(
      [ingredient('Niacinamide'), ingredient('Ceramide NP')],
      emptyMap as never,
    );
    expect(conflicts).toEqual([]);
  });
});

describe('phZoneFor / phZoneClashes: сверка заявления бренда с зонами активов', () => {
  it('имя с примесью („2% Salicylic Acid“) узнаётся по подстроке', () => {
    expect(phZoneFor('2% Salicylic Acid')).toEqual(PH_MAP['salicylic acid']);
    expect(phZoneFor('Titanium Dioxide')).toBeNull();
  });

  it('заявленный pH 5.5 вне зоны гликолевой кислоты — расхождение видно', () => {
    const clashes = phZoneClashes([5, 6], ['Glycolic Acid', 'Squalane']);
    expect(clashes).toHaveLength(1);
    expect(clashes[0]!.name).toBe('Glycolic Acid');
  });

  it('заявленный pH внутри зоны актива — чистая сверка', () => {
    expect(phZoneClashes([3, 4], ['Glycolic Acid', 'Salicylic Acid'])).toEqual([]);
  });
});
