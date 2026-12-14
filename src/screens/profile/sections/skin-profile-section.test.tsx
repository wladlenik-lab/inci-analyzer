import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { SkinProfileSection } from './SkinProfileSection';
import type { UserProfile } from '../../../types';
import '@testing-library/jest-dom';

const t = (key: string) => {
  if (key === 'profile.skinTypes') return { normal: 'Normal' } as unknown as string;
  if (key === 'profile.sensitivities') return { low: 'Low' } as unknown as string;
  return key;
};

const baseProfile = {
  skinType: 'normal',
  sensitivity: 'low',
  concerns: [],
  allergies: [],
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'system',
} as unknown as UserProfile;

describe('SkinProfileSection allergies editor', () => {
  it('adds a trimmed allergy through updateProfile', () => {
    const updateProfile = vi.fn();
    render(
      <SkinProfileSection
        profile={baseProfile}
        updateProfile={updateProfile}
        t={t}
        onAddProblems={vi.fn()}
      />,
    );
    const input = screen.getByLabelText('profile.allergiesAdd');
    fireEvent.change(input, { target: { value: '  Fragrance  ' } });
    fireEvent.click(screen.getByText('common.add'));
    expect(updateProfile).toHaveBeenCalledWith({ allergies: ['Fragrance'] });
  });

  it('does not duplicate an existing allergy case-insensitively', () => {
    const updateProfile = vi.fn();
    render(
      <SkinProfileSection
        profile={{ ...baseProfile, allergies: ['Fragrance'] }}
        updateProfile={updateProfile}
        t={t}
        onAddProblems={vi.fn()}
      />,
    );
    const input = screen.getByLabelText('profile.allergiesAdd');
    fireEvent.change(input, { target: { value: 'fragrance' } });
    fireEvent.click(screen.getByText('common.add'));
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it('removes an allergy chip', () => {
    const updateProfile = vi.fn();
    render(
      <SkinProfileSection
        profile={{ ...baseProfile, allergies: ['Fragrance'] }}
        updateProfile={updateProfile}
        t={t}
        onAddProblems={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByLabelText('common.delete'));
    expect(updateProfile).toHaveBeenCalledWith({ allergies: [] });
  });
});
