/**
 * INCI Parser Tests
 */

import { describe, it, expect } from 'vitest';
import {
  extractInciList,
  normalizeInci,
  extractConcentration,
  declaredFromProductName,
} from './inciParser';
import { normalizeIngredientName } from '../data/ingestRegistry';

/**
 * Аннотация формы частицы — не отдельный ингредиент: «Methylene Bis-Benzotriazolyl
 * Tetramethylbutylphenol [Nano]» (Bioderma Photoderm) резолвится в то же вещество,
 * иначе честный санскрин получает «неизвестный ингредиент» (дефект D-35).
 */
describe('normalizeIngredientName — форма частицы в скобках', () => {
  it('срезает [Nano] и (nano), не трогая остальное имя', () => {
    const base = normalizeIngredientName('Methylene Bis-Benzotriazolyl Tetramethylbutylphenol');
    expect(
      normalizeIngredientName('Methylene Bis-Benzotriazolyl Tetramethylbutylphenol [Nano]'),
    ).toBe(base);
    expect(normalizeIngredientName('Styrene/Acrylates copolymer (nano)')).toBe(
      normalizeIngredientName('Styrene/Acrylates copolymer'),
    );
  });

  it('CI-код красителя остаётся частью имени', () => {
    expect(normalizeIngredientName('Red 33 (CI 17200)')).toContain('ci 17200');
  });
});

describe('normalizeInci', () => {
  it('splits by commas', () => {
    const result = normalizeInci('Water, Glycerin, Niacinamide');
    expect(result).toEqual(['water', 'glycerin', 'niacinamide']);
  });

  it('splits by semicolons', () => {
    const result = normalizeInci('Water; Glycerin; Niacinamide');
    expect(result).toEqual(['water', 'glycerin', 'niacinamide']);
  });

  it('splits by newlines', () => {
    const result = normalizeInci('Water\nGlycerin\nNiacinamide');
    expect(result).toEqual(['water', 'glycerin', 'niacinamide']);
  });

  it('resolves slash aliases (Aqua/Water/Eau → Aqua)', () => {
    const result = normalizeInci('Aqua/Water/Eau, Glycerin');
    expect(result).toContain('aqua');
    expect(result).not.toContain('aqua/water/eau');
  });

  it('убирает невидимые zero-width символы и пробелы вокруг слэша', () => {
    // Bioderma/Living Proof копипастятся с U+200B между слэшами, из-за чего
    // PEG-6 и VP-сополимер не находились в COSING.
    expect(normalizeIngredientName('Peg-6 Caprylic/\u200BCapric Glycerides')).toBe(
      'peg-6 caprylic/capric glycerides',
    );
    expect(
      normalizeIngredientName('Vp/\u200B Methacrylamide/\u200B Vinyl Imidazole Copolymer'),
    ).toBe('vp/methacrylamide/vinyl imidazole copolymer');
  });

  it('сводит степень очистки воды к water', () => {
    expect(normalizeIngredientName('Deionized Water')).toBe('water');
    expect(normalizeIngredientName('Aqua Purificata')).toBe('water');
  });

  it('strips parenthetical synonyms (Water (Aqua) → Water)', () => {
    const result = normalizeInci('Water (Aqua), Glycerin');
    expect(result).toContain('water');
    expect(result).not.toContain('water (aqua)');
  });

  it('keeps CI color codes intact', () => {
    const result = normalizeInci('Titanium Dioxide (CI 77891)');
    expect(result).toContain('titanium dioxide (ci 77891)');
  });

  it('strips percentage suffixes (Glycerin 5% → Glycerin)', () => {
    const result = normalizeInci('Glycerin 5%, Niacinamide 10%');
    expect(result).toContain('glycerin');
    expect(result).not.toContain('glycerin 5%');
  });

  it('strips trailing dots (Alcohol Denat. → Alcohol Denat)', () => {
    const result = normalizeInci('Alcohol Denat., Glycerin');
    expect(result).toContain('alcohol denat');
  });

  it('preserves numeric fractions (C10/30, PEG/PPG-10/1)', () => {
    const result = normalizeInci('PEG/PPG-10/1 Dimethicone, C10/30');
    expect(result).toContain('peg/ppg-10/1 dimethicone');
    expect(result).toContain('c10/30');
  });

  it('filters out short fragments', () => {
    const result = normalizeInci('Water, A, B, OK ingredient');
    expect(result).not.toContain('a');
    expect(result).not.toContain('b');
  });

  it('handles empty string', () => {
    const result = normalizeInci('');
    expect(result).toEqual([]);
  });

  it('handles single ingredient', () => {
    const result = normalizeInci('Water');
    expect(result).toEqual(['water']);
  });

  it('strips trace annotation from parentheticals', () => {
    const result = normalizeInci('Water, Retinol (trace), Glycerin');
    // normalizeToken strips parenthetical content → 'retinol'
    expect(result).toContain('retinol');
    expect(result).not.toContain('retinol (trace)');
  });

  it('handles mixed delimiters', () => {
    const result = normalizeInci('Water; Glycerin, Niacinamide\nZinc PCA');
    expect(result).toEqual(['water', 'glycerin', 'niacinamide', 'zinc pca']);
  });

  it('handles malformed input gracefully', () => {
    const result = normalizeInci(',,, Water ,,, Glycerin ,,,,');
    expect(result).toEqual(['water', 'glycerin']);
  });

  it('strips common INCI headers in manual input', () => {
    const result = normalizeInci('Ingredients: Water, Glycerin, Niacinamide');
    expect(result).toEqual(['water', 'glycerin', 'niacinamide']);
  });

  it('treats bullet separators as delimiters', () => {
    const result = normalizeInci('Water • Glycerin · Niacinamide');
    expect(result).toEqual(['water', 'glycerin', 'niacinamide']);
  });

  it('preserves commas between digits in PPM values (770,000ppm)', () => {
    const result = normalizeInci('Melaleuca Alternifolia Leaf Extract 770,000ppm, Water, Glycerin');
    expect(result).toEqual(['melaleuca alternifolia leaf extract 770,000ppm', 'water', 'glycerin']);
  });

  it('preserves commas in large numbers like 1,000,000ppm', () => {
    const result = normalizeInci('Niacinamide 1,000,000ppm, Aqua');
    expect(result).toContain('niacinamide 1,000,000ppm');
    expect(result).toContain('aqua');
  });
});

describe('extractConcentration', () => {
  it('extracts simple PPM value', () => {
    expect(extractConcentration('10000ppm')).toBe('10000ppm');
  });

  it('extracts PPM with comma thousands separator', () => {
    expect(extractConcentration('770,000ppm')).toBe('770000ppm');
  });

  it('extracts PPM with multiple comma separators', () => {
    expect(extractConcentration('1,000,000ppm')).toBe('1000000ppm');
  });

  it('extracts PPM with space before unit', () => {
    expect(extractConcentration('500 ppm')).toBe('500ppm');
  });

  it('extracts percentage value', () => {
    expect(extractConcentration('Niacinamide 10%')).toBe('10%');
  });

  it('extracts percentage from equals syntax', () => {
    expect(extractConcentration('Citric Acid = 5%')).toBe('5%');
  });

  it('returns empty for non-concentration tokens', () => {
    expect(extractConcentration('Water')).toBe('');
    expect(extractConcentration('Glycerin')).toBe('');
  });
});

describe('extractInciList', () => {
  it('extracts from "Ingredients:" prefix', () => {
    const result = extractInciList('Ingredients: Water, Glycerin, Niacinamide');
    expect(result).toContain('water');
    expect(result).toContain('glycerin');
  });

  it('extracts from "INCI:" prefix', () => {
    const result = extractInciList('INCI: Water, Glycerin');
    expect(result).toContain('water');
  });

  it('extracts from "Состав:" prefix (Russian)', () => {
    const result = extractInciList('Состав: Вода, Глицерин');
    expect(result).toContain('вода');
  });

  it('handles OCR text with noise', () => {
    const ocr = 'Ingredients: Water, Glycerin... page 1 www.example.com';
    const result = extractInciList(ocr);
    expect(result).toContain('water');
    expect(result).toContain('glycerin');
    // Should filter noise
    expect(result.some((r) => r.includes('www.example.com'))).toBe(false);
  });

  it('handles empty input', () => {
    const result = extractInciList('');
    expect(result).toEqual([]);
  });

  it('handles text without "Ingredients" marker', () => {
    const result = extractInciList('Water, Glycerin, Niacinamide');
    expect(result).toContain('water');
    expect(result).toContain('glycerin');
  });

  it('processes chemical names with numeric prefixes', () => {
    const result = extractInciList('Water, 1, 2-Hexanediol, Glycerin');
    // The parser handles orphaned numbers; exact join behavior depends on current logic
    expect(result.some((r) => r.includes('hexanediol'))).toBe(true);
    expect(result).toContain('water');
    expect(result).toContain('glycerin');
  });
});

/**
 * Проценты из НАЗВАНИЯ средства. В INCI их не бывает, поэтому без этого шага
 * экран разбора утверждал «~22.5% — выше комфортного порога» про сыворотку,
 * на этикетке которой написано «Niacinamide 10%» (проклик 15.10.2026).
 */
describe('declaredFromProductName', () => {
  it('читает «<актив> <число>%»', () => {
    expect(declaredFromProductName('The Ordinary Niacinamide 10% + Zinc 1%', 'Niacinamide')).toBe(
      10,
    );
    expect(declaredFromProductName('The Ordinary Niacinamide 10% + Zinc 1%', 'Zinc PCA')).toBe(1);
    expect(declaredFromProductName('Retinol Serum 0.3%', 'Retinol')).toBeCloseTo(0.3);
    expect(declaredFromProductName('Caffeine Solution 5% + EGCG', 'Caffeine')).toBe(5);
  });

  it('читает и обратный порядок «<число>% <актив>»', () => {
    expect(declaredFromProductName('Clarins Double Bite 2% Salicylic Acid', 'Salicylic Acid')).toBe(
      2,
    );
    expect(declaredFromProductName('15% Ascorbic Acid Booster', 'Ascorbic Acid')).toBe(15);
    // Французское написание того же актива — другое имя, его не угадываем.
    expect(declaredFromProductName('Serum avec 2% Acide Salicylique', 'Salicylic Acid')).toBeNull();
  });

  it('не матчит числа без процента и чужие активы', () => {
    expect(declaredFromProductName('Anthelios UVMune 400 SPF 50+', 'Niacinamide')).toBeNull();
    expect(
      declaredFromProductName('Oil Control Mattifying Fluid', 'Simmondsia Chinolia'),
    ).toBeNull();
    // «Vitamin C 15%» — другое имя; угадывать соответствие нельзя.
    expect(declaredFromProductName('Vitamin C 15% Serum', 'Ascorbic Acid')).toBeNull();
  });

  it('берёт имя от 4 букв («zinc»), но не сокращения вроде «B5»', () => {
    expect(declaredFromProductName('B5 Panthenol 10%', 'Panthenol')).toBe(10);
    expect(declaredFromProductName('Zinc 1%', 'Zinc')).toBe(1);
    // Само по себе «B5» — не имя актива в INCI, и матчить его смысла нет.
    expect(declaredFromProductName('B5 10% Serum', 'B5')).toBeNull();
  });

  it('пустой ввод не роняет функцию', () => {
    expect(declaredFromProductName('', 'Niacinamide')).toBeNull();
    expect(declaredFromProductName('Niacinamide 10%', '')).toBeNull();
  });

  it('не приклеивает чужой процент к слову из хвоста названия (дефект D-29)', () => {
    // «Retinol 0.5% in Squalane» — про ретинол. Сквалан получает 0.5%, если
    // обратный порядок («число% … имя») разрешает перепрыгивать через слова.
    expect(declaredFromProductName('The Ordinary Retinol 0.5% in Squalane', 'Squalane')).toBeNull();
    expect(declaredFromProductName('The Ordinary Retinol 0.5% in Squalane', 'Retinol')).toBeCloseTo(
      0.5,
    );
    // «100% Plant-Derived Squalane» — заявленная чистота сырья, а не доля.
    expect(
      declaredFromProductName('The Ordinary 100% Plant-Derived Squalane', 'Squalane'),
    ).toBeNull();
    // «Niacinamide 10% + Zinc PCA» — цинку число не принадлежит.
    expect(declaredFromProductName('Art&Fact Niacinamide 10% + Zinc PCA', 'Zinc PCA')).toBeNull();
    // Прямой порядок при этом продолжает работать через связочные слова.
    expect(declaredFromProductName('Caffeine Solution 5% + EGCG', 'Caffeine')).toBe(5);
  });
});
