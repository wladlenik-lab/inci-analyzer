import { describe, expect, it } from 'vitest';
import { findPhStatement } from './qa-find-ph';

/**
 * Парсер заявления о pH. Сверка с экраном уже показала (D-46), что «не нашло»
 * и «не умело читать» выглядят одинаково, если нет контроль-фикстур. Здесь
 * настоящие формулировки страниц и ловушки, где pH-числа в тексте нет.
 */
describe('findPhStatement', () => {
  it('читает одиночное значение, диапазон и версию «pH of 5.5»', () => {
    expect(
      findPhStatement('The formula is slightly acidic with a pH 5.5 to respect the skin barrier.')?.ph,
    ).toBe('5.5');
    expect(findPhStatement('Product pH: 5.0-6.0, balanced for daily cleansing.')?.ph).toBe('5.0–6.0');
    expect(findPhStatement('This toner has a pH level of 4.0 ~ 5.0.')?.ph).toBe('4.0–5.0');
  });

  it('различает запятую как десятичный разделитель', () => {
    expect(findPhStatement('Cleanser pH 5,5 — physiological for skin.')?.ph).toBe('5.5');
  });

  it('не принимает «pH balanced» без числа', () => {
    expect(findPhStatement('A pH balanced formula for sensitive skin.')).toBeNull();
  });

  it('не принимает число вне контекста формулы', () => {
    // «pH» рядом с отзывом/водой/ценами — не заявление о продукте.
    expect(findPhStatement('pH 7.2 of the tap water in our region')).toBeNull();
  });

  it('берёт первое годное утверждение, если в тексте их несколько', () => {
    const text = 'pH 9.0 of the rinse water. Our formula is pH 5.5 for a balanced skin.';
    expect(findPhStatement(text)?.ph).toBe('5.5');
  });

  it('принимает одиночную ячейку спецификации без контекстных слов', () => {
    // В таблицах состава слов «formula/skin» нет вообще.
    expect(findPhStatement('pH: 5.5')?.ph).toBe('5.5');
    expect(findPhStatement('pH 4.0 ~ 5.0')?.ph).toBe('4.0–5.0');
  });

  it('не берёт число из прозы, где pH не относится к формуле', () => {
    expect(findPhStatement('pH 9.0 of the rinse water in our region')).toBeNull();
    expect(findPhStatement('we asked about pH 7 and they answered later')).toBeNull();
  });

  it('возвращает fragment-доказательство, а не только число', () => {
    const hit = findPhStatement('Gentle gel cleanser with pH 5.5, close to healthy skin.');
    expect(hit?.fragment).toMatch(/pH 5\.5/i);
    expect(hit?.fragment.length).toBeGreaterThan(20);
  });
});
