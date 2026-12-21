/**
 * Правило «технологический компонент ≠ актив» проверяется на живых записях БД:
 * именно на них оно и может ошибиться (и ошибалось, пока не измерили).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadCosingData } from './cosingLoader';
import { resolveIngredientsByNamesSync } from './ingredientDbService';
import { normalizeIngredientName } from '../data/ingestRegistry';
import { hasBenefitSignal, isAuxiliaryIngredient, normalizeFunction } from './auxiliaryIngredients';

const lookup = (name: string) =>
  resolveIngredientsByNamesSync([name]).get(normalizeIngredientName(name.toLowerCase()));

beforeAll(async () => {
  await loadCosingData();
});

describe('раздел «Активы и их дозы»', () => {
  it('убирает технологические компоненты из списка активов', () => {
    // Sodium Chloride: функции bulking/fragrance/oral care/thickener, пользы нет.
    expect(isAuxiliaryIngredient(lookup('Sodium Chloride'))).toBe(true);
    expect(isAuxiliaryIngredient(lookup('Disodium EDTA'))).toBe(true);
  });

  it('не трогает реальные активы — ни один не исчезает из списка', () => {
    for (const name of [
      'Hyaluronic Acid',
      'Petrolatum',
      'Caffeine',
      'Panthenol',
      'Niacinamide',
      'Ketoconazole',
      'Hydrolyzed Keratin',
      'Zinc Pyrithione',
      'Piroctone Olamine',
      'Zinc Oxide',
      'Urea',
      'Glycerin',
      'Centella Asiatica Extract',
    ]) {
      expect(isAuxiliaryIngredient(lookup(name)), name).toBe(false);
    }
  });

  it('ENG-09: силиконы — база на коже, но рабочий кондиционер на волосах', () => {
    const dimethicone = lookup('Dimethicone');
    expect(isAuxiliaryIngredient(dimethicone)).toBe(true);
    expect(isAuxiliaryIngredient(dimethicone, { hairContext: true })).toBe(false);
  });

  it('ENG-09: BHT и гликоли-растворители — технологические, не активы', () => {
    expect(isAuxiliaryIngredient(lookup('BHT'))).toBe(true);
    expect(isAuxiliaryIngredient(lookup('Propanediol'))).toBe(true);
    expect(isAuxiliaryIngredient(lookup('Pentylene Glycol'))).toBe(true);
    // На волосах гликоли всё равно технологические (не кондиционеры).
    expect(isAuxiliaryIngredient(lookup('Propanediol'), { hairContext: true })).toBe(true);
  });

  it('смягчающие и кондиционирующие функции остаются работой формулы', () => {
    // 'emollient' и 'conditioning' намеренно не считаются технологическими.
    expect(isAuxiliaryIngredient({ functions: ['emollient'], name: 'X' } as never)).toBe(false);
    expect(isAuxiliaryIngredient({ functions: ['cleansing', 'foaming'], name: 'X' } as never)).toBe(
      true,
    );
  });

  it('без функций компонент не считается технологическим (ketoconazole-случай)', () => {
    expect(isAuxiliaryIngredient({ functions: [], name: 'X' } as never)).toBe(false);
    expect(isAuxiliaryIngredient(null)).toBe(false);
  });
});

describe('вспомогательные хелперы', () => {
  it('нормализует функции в нижний регистр с подчёркиваниями', () => {
    expect(normalizeFunction('Skin Conditioning - Emollient')).toBe('skin_conditioning_emollient');
    expect(normalizeFunction('  oral care ')).toBe('oral_care');
  });

  it('считает пользой только нетехнологический токен', () => {
    expect(hasBenefitSignal(['thickener', 'stabilizer'])).toBe(false);
    expect(hasBenefitSignal(['thickener', 'dandruff'])).toBe(true);
    expect(hasBenefitSignal(undefined)).toBe(false);
  });
});
