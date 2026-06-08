import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { OnboardingScreen } from './OnboardingScreen';

// Mocks
const completeOnboarding = vi.fn();
const updateProfile = vi.fn();
const addToast = vi.fn();

vi.mock('../store', () => ({
  useAppStore: vi.fn(() => ({
    completeOnboarding,
    updateProfile,
    addToast,
    profile: { language: 'ru', skinType: 'normal', pregnancy: false },
  })),
}));
vi.mock('../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k, }) }));

// motion/react mock
const MotionTag: any = (tag: string) => ({ children, ...rest }: any) => React.createElement(tag, rest, children);
vi.mock('motion/react', () => ({
  motion: new Proxy({} as any, { get: (_t, prop: string) => MotionTag(prop) }),
  AnimatePresence: ({ children }: any) => <>{children}</>,
}));

describe('OnboardingScreen', () => {
  beforeEach(() => {
    completeOnboarding.mockClear();
    updateProfile.mockClear();
    addToast.mockClear();
  });

  it('skips to last slide and enforces acceptance before finishing', () => {
    const { container } = render(<OnboardingScreen />);

    // Skip to last slide — the skip button has absolute positioning at top-right
    const skipBtn = container.querySelector('button.absolute.right-4');
    if (!skipBtn) throw new Error('Skip button not found');
    fireEvent.click(skipBtn);

    // Try to finish without checkboxes
    fireEvent.click(screen.getByText('onboarding.next'));
    expect(addToast).toHaveBeenCalledWith('onboarding.acceptTermsAlert', 'warning');

    // Check all 3 checkboxes
    const boxes = screen.getAllByRole('checkbox');
    boxes.forEach((box) => fireEvent.click(box));

    fireEvent.click(screen.getByText('onboarding.next'));
    expect(completeOnboarding).toHaveBeenCalled();
  });

  it('saves personalization on slide 2', () => {
    render(<OnboardingScreen />);

    // Go to slide 2 (index starts at 0): click next twice
    fireEvent.click(screen.getByText('onboarding.next'));
    fireEvent.click(screen.getByText('onboarding.next'));

    // Select skin type and goals
    const goalHydration = screen.getByText('onboarding.goalHydration');
    fireEvent.click(goalHydration);

    // Add allergens text
    const allergens = screen.getByPlaceholderText('onboarding.personalizationAllergenPlaceholder');
    fireEvent.change(allergens, { target: { value: 'nuts, milk' } });

    // Next triggers savePersonalization
    fireEvent.click(screen.getByText('onboarding.next'));

    expect(updateProfile).toHaveBeenCalled();
  });
});
