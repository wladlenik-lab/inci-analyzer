import { describe, it, expect } from 'vitest';
import { resolveSafetyTier } from './safetyTier';

describe('resolveSafetyTier (Ступень 3 — честный safety-бейдж)', () => {
  it('не-экспертные записи → unknown (регуляторный статус не выдаём за безопасность)', () => {
    expect(resolveSafetyTier({ rating: 'good', evidenceTier: 'registry_only' })).toBe('unknown');
    expect(resolveSafetyTier({ rating: 'good', evidenceTier: 'class_inferred' })).toBe('unknown');
    // Без evidenceTier (undefined) — тоже не эксперт.
    expect(resolveSafetyTier({ rating: 'good' })).toBe('unknown');
  });

  it('эксперт без флагов → по реестровому rating', () => {
    expect(resolveSafetyTier({ rating: 'good', evidenceTier: 'expert' })).toBe('safe');
    expect(resolveSafetyTier({ rating: 'warning', evidenceTier: 'expert' })).toBe('caution');
    expect(resolveSafetyTier({ rating: 'bad', evidenceTier: 'expert' })).toBe('danger');
  });

  it('курируемые safety-флаги важнее реестрового rating', () => {
    // COSING-«good» актив, но канцероген → danger, а не зелёный «Безопасен».
    expect(
      resolveSafetyTier({ rating: 'good', evidenceTier: 'expert', carcinogenFlag: true }),
    ).toBe('danger');
    // Эндокринный дизраптор → caution.
    expect(
      resolveSafetyTier({ rating: 'good', evidenceTier: 'expert', endocrineDisruptor: true }),
    ).toBe('caution');
  });

  it('канцероген приоритетнее эндокринного дизраптора', () => {
    expect(
      resolveSafetyTier({
        rating: 'good',
        evidenceTier: 'expert',
        carcinogenFlag: true,
        endocrineDisruptor: true,
      }),
    ).toBe('danger');
  });

  it('эксперт с neutral/unknown rating → unknown', () => {
    expect(resolveSafetyTier({ rating: 'neutral', evidenceTier: 'expert' })).toBe('unknown');
    expect(resolveSafetyTier({ rating: 'unknown', evidenceTier: 'expert' })).toBe('unknown');
  });

  it('пустой вход → unknown', () => {
    expect(resolveSafetyTier(null)).toBe('unknown');
    expect(resolveSafetyTier(undefined)).toBe('unknown');
  });

  it('DAT-01: запрет Annex II → danger независимо от rating и evidenceTier', () => {
    // Гидрохинон приезжал из COSING как good/registry_only и получал
    // 'unknown' — 1553 запрещённых вещества не давали 'danger' вовсе.
    expect(
      resolveSafetyTier({ rating: 'good', evidenceTier: 'registry_only', prohibitedFlag: true }),
    ).toBe('danger');
    expect(resolveSafetyTier({ rating: 'warning', prohibitedFlag: true })).toBe('danger');
    expect(
      resolveSafetyTier({ rating: 'good', evidenceTier: 'expert', prohibitedFlag: true }),
    ).toBe('danger');
    // Без запрета поведение не меняется.
    expect(
      resolveSafetyTier({ rating: 'good', evidenceTier: 'expert', prohibitedFlag: false }),
    ).toBe('safe');
  });
});
