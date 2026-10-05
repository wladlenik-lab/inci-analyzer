import { describe, it, expect } from 'vitest';
import { pickIngredientDisplay } from './inciParser';

describe('pickIngredientDisplay', () => {
  it('химический синоним заменяется на канонический INCI пользователя', () => {
    expect(pickIngredientDisplay('phenoxyethanol', '2-Phenoxyethanol')).toBe('PHENOXYETHANOL');
    expect(pickIngredientDisplay('salicylic acid', 'Benzoic acid, 2-hydroxy-')).toBe(
      'SALICYLIC ACID',
    );
    expect(
      pickIngredientDisplay(
        'ethoxydiglycol',
        '2-(2-ethoxyethoxy)ethanol Diethylene Glycol Monoethyl Ether (DEGEE), Ethoxydiglycol',
      ),
    ).toBe('ETHOXYDIGLYCOL');
    // IUPAC без знаков препинания, но начинается с цифры («2H-1-Benzopyran-2-one»).
    expect(pickIngredientDisplay('coumarin', '2H-1-Benzopyran-2-one')).toBe('COUMARIN');
  });

  it('нормальное каноническое имя не меняется (канонизация сохраняется)', () => {
    expect(pickIngredientDisplay('niacinamide', 'NIACINAMIDE')).toBe('NIACINAMIDE');
    // «Vitamin B3» → канонический Niacinamide остаётся каноническим.
    expect(pickIngredientDisplay('vitamin b3', 'Niacinamide')).toBe('Niacinamide');
    // Легитимный INCI со слэшем без пробелов не считается блобом.
    expect(pickIngredientDisplay('x', 'Acrylates/C10-30 Alkyl Acrylate Crosspolymer')).toBe(
      'Acrylates/C10-30 Alkyl Acrylate Crosspolymer',
    );
  });

  it('без имени записи — отдаём ввод как есть', () => {
    expect(pickIngredientDisplay('  Myo-Inositol  ', undefined)).toBe('Myo-Inositol');
  });
});
