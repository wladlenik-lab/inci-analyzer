import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QuickPrompts } from './QuickPrompts';

// Mock framer-motion
const MotionTag: any =
  (tag: string) =>
  ({ children, ...rest }: any) =>
    React.createElement(tag, rest, children);
vi.mock('framer-motion', () => ({
  motion: new Proxy({} as any, { get: (_t, prop: string) => MotionTag(prop) }),
}));
vi.mock('../../store', () => ({
  useAppStore: vi.fn(() => ({ profile: { language: 'ru' } })),
}));
vi.mock('../../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

describe('QuickPrompts', () => {
  it('chat variant renders all capability cards and invokes onSelect with the full example', () => {
    const onSelect = vi.fn();
    render(<QuickPrompts onSelect={onSelect} skinType="dry" />);

    // Категории видны целиком, без обрезаний
    expect(screen.getByText('expert.capParseTitle')).toBeTruthy();
    expect(screen.getByText('expert.capCombineTitle')).toBeTruthy();
    expect(screen.getByText('expert.capSafetyTitle')).toBeTruthy();
    expect(screen.getByText('expert.capRoutineTitle')).toBeTruthy();
    expect(screen.getByText('expert.capBagTitle')).toBeTruthy();
    expect(screen.getByText('expert.capTimingTitle')).toBeTruthy();

    // Тап по карточке отправляет полный пример вопроса
    fireEvent.click(screen.getByText(/capParseExample/));
    expect(onSelect).toHaveBeenCalledWith('expert.capParseExample');
  });

  it('landing variant shows the compact set of 4 cards', () => {
    const onSelect = vi.fn();
    render(<QuickPrompts onSelect={onSelect} variant="landing" />);

    expect(screen.getByText('expert.capParseTitle')).toBeTruthy();
    expect(screen.getByText('expert.capRoutineTitle')).toBeTruthy();
    expect(screen.queryByText('expert.capBagTitle')).toBeNull();
    expect(screen.queryByText('expert.capTimingTitle')).toBeNull();
  });
});
