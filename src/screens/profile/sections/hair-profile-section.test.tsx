import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { HairProfileSection } from './HairProfileSection';
import type { UserProfile } from '../../../types';
import '@testing-library/jest-dom';

const t = (key: string) =>
  key === 'curlTypes'
    ? ({
        '2a': '2A — лёгкие волны',
        '2b': '2B — волны',
        '2c': '2C — выраженные волны',
      } as unknown as string)
    : key;
const baseProfile = {
  skinType: 'normal',
  sensitivity: 'low',
  concerns: [],
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'system',
} as unknown as UserProfile;

describe('HairProfileSection progressive disclosure', () => {
  it('is collapsed when no hair data exists', () => {
    render(<HairProfileSection profile={baseProfile} updateProfile={vi.fn()} t={t} />);
    expect(screen.getByTestId('hair-profile-details')).not.toHaveAttribute('open');
  });

  it('opens automatically when hair data is already filled', () => {
    render(
      <HairProfileSection
        profile={{ ...baseProfile, hairType: 'straight' }}
        updateProfile={vi.fn()}
        t={t}
      />,
    );
    expect(screen.getByTestId('hair-profile-details')).toHaveAttribute('open');
  });

  it('opens when the current context is hair care', () => {
    render(<HairProfileSection profile={baseProfile} updateProfile={vi.fn()} t={t} defaultOpen />);
    expect(screen.getByTestId('hair-profile-details')).toHaveAttribute('open');
  });
});

describe('HairProfileSection — curl select (UI-02)', () => {
  beforeAll(() => {
    // Radix Select требует pointer-capture API, которых нет в jsdom.
    Element.prototype.hasPointerCapture = vi.fn(() => false);
    Element.prototype.setPointerCapture = vi.fn();
    Element.prototype.releasePointerCapture = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('селект завитков открывается без краша; «Авто» сбрасывает значение', async () => {
    const user = userEvent.setup();
    const updateProfile = vi.fn();
    render(
      <HairProfileSection
        profile={{ ...baseProfile, hairType: 'wavy', curlType: '2b' }}
        updateProfile={updateProfile}
        t={t}
      />,
    );

    // Триггер(curl) показывает текущее значение из CURL_TYPE_LABELS.
    const trigger = screen.getByText('2B — волны').closest('[role="combobox"]')!;
    expect(trigger).toBeTruthy();
    // Прежний value={undefined} у Select.Item ронял Radix при открытии.
    await user.click(trigger);

    const auto = await screen.findByText('profile.autoCurl');
    await user.click(auto);
    expect(updateProfile).toHaveBeenCalledWith({ curlType: undefined });
  });

  it('выбор завитка сохраняет канонический lowercase-ключ', async () => {
    const user = userEvent.setup();
    const updateProfile = vi.fn();
    render(
      <HairProfileSection
        profile={{ ...baseProfile, hairType: 'wavy' }}
        updateProfile={updateProfile}
        t={t}
      />,
    );

    const trigger = screen.getByText('profile.auto').closest('[role="combobox"]')!;
    await user.click(trigger);
    await user.click(await screen.findByText('2C — выраженные волны'));
    expect(updateProfile).toHaveBeenCalledWith({ curlType: '2c' });
  });
});
