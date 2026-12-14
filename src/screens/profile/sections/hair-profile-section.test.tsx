import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { HairProfileSection } from './HairProfileSection';
import type { UserProfile } from '../../../types';
import '@testing-library/jest-dom';

const t = (key: string) => key;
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
