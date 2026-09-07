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
});
