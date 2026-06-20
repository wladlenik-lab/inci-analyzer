import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { askSpiritAssistant } from '../services';
import { ProgressScreen } from './ProgressScreen';

// Mocks
vi.mock('../store', () => ({
  useAppStore: vi.fn(() => ({
    profile: { language: 'ru', skinType: 'сухая' },
    cosmeticBag: [],
    isAuthenticated: true,
    addToast: vi.fn(),
  })),
}));
vi.mock('../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../services', () => ({
  askSpiritAssistant: vi.fn(async (
    _q: string,
    _p: any,
    _h: any,
    _cb?: any,
    _sn?: any,
    _ra?: any,
    onChunk?: (t: string) => void,
  ) => {
    onChunk?.('\u041e\u0442\u0432\u0435\u0442');
    return { answer: '\u041e\u0442\u0432\u0435\u0442', cached: false, source: 'fallback' };
  }),
}));

// Mock child components that have their own complex dependencies
vi.mock('../components/spirit/ProgressDiary', () => ({
  ProgressDiary: () => <div data-testid="progress-diary">ProgressDiary</div>,
}));
vi.mock('../components/auth/GuestPrompt', () => ({
  GuestPrompt: () => null,
}));

// Motion
const MotionTag: any = (tag: string) => ({ children, ...rest }: any) => React.createElement(tag, rest, children);
vi.mock('framer-motion', () => ({
  motion: new Proxy({} as any, { get: (_t, prop: string) => MotionTag(prop) }),
  AnimatePresence: ({ children }: any) => <>{children}</>,
}));

const mockedAskSpiritAssistant = vi.mocked(askSpiritAssistant);

describe('ProgressScreen', () => {
  beforeEach(() => {
    mockedAskSpiritAssistant.mockClear();
    // scrollTo is used by ProgressScreen viewport ref but not available in jsdom
    if (!HTMLDivElement.prototype.scrollTo) {
      HTMLDivElement.prototype.scrollTo = vi.fn() as any;
    }
  });

  it('renders landing with tabs and opens diary tab', () => {
    render(
      <MemoryRouter>
        <ProgressScreen />
      </MemoryRouter>
    );
    // Tabs present
    expect(screen.getByText('expert.diaryTab')).toBeTruthy();
    // Switch to diary
    fireEvent.click(screen.getByText('expert.diaryTab'));
    // ProgressDiary mock renders
    expect(screen.getByTestId('progress-diary')).toBeTruthy();
  });

  it('opens chat and sends a question via button', async () => {
    render(
      <MemoryRouter>
        <ProgressScreen />
      </MemoryRouter>
    );

    // Open chat
    fireEvent.click(screen.getByText('expert.openChat'));

    // Use quick prompt to trigger sendQuestion (it calls setTimeout(sendQuestion, 100))
    const quickPrompt = screen.getByText(/Ниацинамид/);
    fireEvent.click(quickPrompt);

    await waitFor(() => {
      expect(mockedAskSpiritAssistant).toHaveBeenCalled();
    });
  });

  it('sends question with correct arguments', async () => {
    render(
      <MemoryRouter>
        <ProgressScreen />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByText('expert.openChat'));

    // Use quick prompt to trigger sendQuestion
    const quickPrompt = screen.getByText(/Ниацинамид/);
    fireEvent.click(quickPrompt);

    await waitFor(() => expect(mockedAskSpiritAssistant).toHaveBeenCalledTimes(1));

    // Verify the first argument (question) passed to askSpiritAssistant
    expect(mockedAskSpiritAssistant).toHaveBeenCalled();
    const callArgs = mockedAskSpiritAssistant.mock.calls[0];
    expect(callArgs[0]).toBe('\u041d\u0438\u0430\u0446\u0438\u043d\u0430\u043c\u0438\u0434 \u2014 \u0447\u0442\u043e \u044d\u0442\u043e?');
    expect(callArgs[1]).toEqual(expect.any(Object));  // profile
    expect(Array.isArray(callArgs[2])).toBe(true);     // history
    expect(typeof callArgs[callArgs.length - 1]).toBe('function'); // onChunk callback
  });
});
