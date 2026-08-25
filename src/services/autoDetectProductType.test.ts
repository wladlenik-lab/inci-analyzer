/**
 * Тесты autoDetectProductType — автоопределение типа продукта по INCI.
 * Кейс из пользовательского фидбека (11.08.2026): увлажняющий тонер с
 * цветочной водой и гиалуронкой распознавался как сыворотка.
 */

import { describe, it, expect } from 'vitest';
import { autoDetectProductType } from './autoDetectProductType';

// Реальный состав пользовательского тонера (Aravia Hyaluron Filler Hydrating)
const USER_TONER =
  'Aqua, Centaurea Cyanus Flower Water, Glycerin, Phenoxyethanol, Betaine, ' +
  'Sodium Hyaluronate, Panthenol, Centella Asiatica Extract, Ethylhexylglycerin';

describe('autoDetectProductType', () => {
  it('распознаёт увлажняющий тонер с цветочной водой (фидбек-кейс)', () => {
    expect(autoDetectProductType(USER_TONER)).toBe('toner');
  });

  it('распознаёт тонер с гамамелисом', () => {
    expect(autoDetectProductType('Aqua, Hamamelis Virginiana Water, Glycerin')).toBe('toner');
  });

  it('распознаёт сыворотку с ниацинамидом', () => {
    expect(
      autoDetectProductType('Aqua, Niacinamide, Glycerin, Sodium Hyaluronate, Phenoxyethanol'),
    ).toBe('serum');
  });

  it('распознаёт очищение (ПАВы)', () => {
    expect(autoDetectProductType('Aqua, Coco-Glucoside, Cocamidopropyl Betaine, Glycerin')).toBe(
      'cleanser',
    );
  });

  it('распознаёт крем (эмоленты/окклюзивы)', () => {
    expect(autoDetectProductType('Aqua, Shea Butter, Squalane, Dimethicone, Ceramide NP')).toBe(
      'cream',
    );
  });

  it('распознаёт SPF по UV-фильтрам', () => {
    expect(autoDetectProductType('Aqua, Zinc Oxide, Titanium Dioxide, Glycerin')).toBe('spf');
  });

  it('возвращает other без сигналов', () => {
    expect(autoDetectProductType('Aqua, Glycerin, Phenoxyethanol')).toBe('other');
  });
});
