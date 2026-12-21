import { describe, it, expect } from 'vitest';
import { findSafetyFlags } from './safetyFlagRegistry';

describe('findSafetyFlags (Ступень 4 — курируемые safety-флаги)', () => {
  it('оксибензон → эндокринный дизраптор (оба имени)', () => {
    expect(findSafetyFlags('Benzophenone-3')?.endocrineDisruptor).toBe(true);
    expect(findSafetyFlags('Oxybenzone')?.endocrineDisruptor).toBe(true);
  });

  it('формальдегид → канцероген (IARC Group 1)', () => {
    expect(findSafetyFlags('Formaldehyde')?.carcinogenFlag).toBe(true);
  });

  it('сквалан → fungal-safe; кокосовое масло (COSING-имя со скобками) → fungal-unsafe', () => {
    expect(findSafetyFlags('Squalane')?.fungalAcneSafe).toBe(true);
    expect(findSafetyFlags('Cocos Nucifera (Coconut) Oil')?.fungalAcneSafe).toBe(false);
  });

  it('не помечает нейтральный ингредиент (глицерин не в реестре)', () => {
    expect(findSafetyFlags('Glycerin')).toBeUndefined();
  });

  it('не даёт ложных срабатываний на похожих именах (бутилпарабен ≠ этилпарабен)', () => {
    expect(findSafetyFlags('Butylparaben')?.endocrineDisruptor).toBe(true);
    expect(findSafetyFlags('Ethylparaben')).toBeUndefined();
  });

  it('каждая запись реестра несёт провенанс и уровень доказательности', () => {
    const f = findSafetyFlags('Triclosan');
    expect(f?.source).toBeTruthy();
    expect(['A', 'B', 'C']).toContain(f?.evidenceGrade);
  });

  it('EU-запрещённые длинноцепочечные парабены → эндокринные дизрапторы', () => {
    for (const n of ['Pentylparaben', 'Benzylparaben', 'Phenylparaben']) {
      expect(findSafetyFlags(n)?.endocrineDisruptor).toBe(true);
    }
    // Изоформы ловятся подстроками propyl-/butylparaben (регресс-гард).
    expect(findSafetyFlags('Isopropylparaben')?.endocrineDisruptor).toBe(true);
    expect(findSafetyFlags('Isobutylparaben')?.endocrineDisruptor).toBe(true);
  });

  it('короткоцепочечные парабены намеренно НЕ помечены (консервативный реестр)', () => {
    expect(findSafetyFlags('Methylparaben')).toBeUndefined();
    expect(findSafetyFlags('Ethylparaben')).toBeUndefined();
  });

  it('формальдегид-релизеры отмечены отдельно от канцерогена', () => {
    for (const n of [
      'DMDM Hydantoin',
      'Quaternium-15',
      'Diazolidinyl Urea',
      'Imidazolidinyl Urea',
      'Sodium Hydroxymethylglycinate',
      'Bronopol',
    ]) {
      expect(findSafetyFlags(n)?.formaldehydeReleaser).toBe(true);
      expect(findSafetyFlags(n)?.carcinogenFlag).toBeUndefined();
    }
  });

  it('точные совпадения исключают похожие INCI-имена', () => {
    expect(findSafetyFlags('Polyquaternium-15')?.carcinogenFlag).toBeUndefined();
    expect(findSafetyFlags('Silicone Quaternium-15')?.carcinogenFlag).toBeUndefined();
    expect(findSafetyFlags('Cocos Nucifera Fruit Water')?.fungalAcneSafe).toBeUndefined();
    expect(findSafetyFlags('Dilinoleic Acid')?.fungalAcneSafe).toBeUndefined();
    expect(findSafetyFlags('Benzophenone-30')?.endocrineDisruptor).toBeUndefined();
  });

  it('релизеры не дают ложных срабатываний на обычной мочевине', () => {
    expect(findSafetyFlags('Urea')).toBeUndefined();
    expect(findSafetyFlags('Hydroxyethyl Urea')).toBeUndefined();
  });

  it('пальмитиновая/стеариновая кислоты → fungal-unsafe; металлические мыла — нет', () => {
    expect(findSafetyFlags('Palmitic Acid')?.fungalAcneSafe).toBe(false);
    expect(findSafetyFlags('Stearic Acid')?.fungalAcneSafe).toBe(false);
    expect(findSafetyFlags('Sodium Stearate')).toBeUndefined();
  });
});
