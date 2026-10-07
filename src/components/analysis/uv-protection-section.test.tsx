/**
 * UVProtectionSection — блок «Защита от солнца» на экране разбора.
 *
 * Зачем тест: `analysis.uvProtection` считается всегда, но карточка, которая
 * его показывала, была удалена, и солнцезащитное средство выглядело как обычный
 * крем. Регрессия держит три вещи: показывать блок, когда фильтры есть; молчать
 * когда их нет; называть params в сводке, а не печатать сырой ключ.
 */
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { UVProtectionSection } from './UVProtectionSection';
import type { UVFilterAnalysis } from '../../types';
import '@testing-library/jest-dom';

// t() возвращает ключ и приклеивает params — иначе проверка «Oxybenzone назван
// вслух» была бы непроверяемой, а проверка подстановки покрытия пустой.
vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}|${JSON.stringify(params)}` : key,
    tt: (key: string) => key,
  }),
}));
vi.mock('../../store', () => ({
  useAppStore: Object.assign(() => ({ profile: { language: 'ru' } }), {
    getState: () => ({ profile: { language: 'ru' } }),
  }),
}));

const broadSpectrum: UVFilterAnalysis = {
  hasUVFilters: true,
  filters: [
    {
      name: 'Uvinul A Plus',
      generation: 3,
      type: 'chemical',
      uvb: false,
      uva: true,
      stable: true,
      reefSafe: true,
      endocrineRisk: false,
    },
    {
      name: 'Zinc Oxide',
      generation: 3,
      type: 'mineral',
      uvb: true,
      uva: true,
      stable: true,
      reefSafe: true,
      endocrineRisk: false,
    },
  ],
  coverage: 'broad_spectrum',
  stability: 'stable',
  hasMineral: true,
  hasChemical: true,
  badFilters: [],
  summary: 'uv.summary',
};

describe('UVProtectionSection', () => {
  it('показывает каждый распознанный фильтр и сводку с подставленными params', () => {
    render(<UVProtectionSection uv={broadSpectrum} />);

    expect(screen.getByTestId('narrative-uv')).toBeTruthy();
    expect(screen.getByTestId('uv-filter-Uvinul A Plus')).toBeTruthy();
    expect(screen.getByTestId('uv-filter-Zinc Oxide')).toBeTruthy();

    const summary = screen.getByTestId('uv-summary').textContent ?? '';
    expect(summary).toContain('uv.summary');
    expect(summary).toContain('"count":2');
    expect(summary).toContain('uv.coverage.broad_spectrum');
    expect(summary).toContain('uv.stability.stable');
  });

  it('не показывает минеральный фильтр органическим', () => {
    render(<UVProtectionSection uv={broadSpectrum} />);
    const mineral = screen.getByTestId('uv-filter-Zinc Oxide').textContent ?? '';
    expect(mineral).toContain('uv.type.mineral');
    expect(mineral).not.toContain('uv.type.chemical');
    // Минеральный перекрывает UVA и UVB — чип «оба», а не один.
    expect(mineral).toContain('uv.covers.both');
  });

  it('молчит, когда фильтров нет', () => {
    const none: UVFilterAnalysis = {
      ...broadSpectrum,
      hasUVFilters: false,
      filters: [],
      coverage: 'none',
      badFilters: [],
    };
    const { container } = render(<UVProtectionSection uv={none} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('напоминает, что силу защиты по составу не измеряют', () => {
    render(<UVProtectionSection uv={broadSpectrum} />);
    expect(screen.getByText('uv.caveat')).toBeTruthy();
  });

  it('называет ограниченные фильтры вслух', () => {
    render(<UVProtectionSection uv={{ ...broadSpectrum, badFilters: ['Oxybenzone'] }} />);
    const note = screen.getByText(/uv.badFiltersNote/).textContent ?? '';
    expect(note).toContain('Oxybenzone');
  });
});
