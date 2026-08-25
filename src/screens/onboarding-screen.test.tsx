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
vi.mock('../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

// motion/react mock
const MotionTag: any =
  (tag: string) =>
  ({ children, ...rest }: any) =>
    React.createElement(tag, rest, children);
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

  it('last slide requires all three explicit consents before finishing', () => {
    render(<OnboardingScreen />);

    // Skip to last slide
    fireEvent.click(screen.getByText('onboarding.skip'));

    // Без галочек «start» не завершает онбординг.
    fireEvent.click(screen.getByText('onboarding.start'));
    expect(completeOnboarding).not.toHaveBeenCalled();
    expect(addToast).toHaveBeenCalledWith('legal.acceptTermsAlert', 'warning');

    // Отмечаем все три согласия.
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes.length).toBe(3);
    boxes.forEach((box) => fireEvent.click(box));

    fireEvent.click(screen.getByText('onboarding.start'));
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
