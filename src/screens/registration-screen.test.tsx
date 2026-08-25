import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RegistrationScreen } from './RegistrationScreen';

const addToast = vi.fn();
const onLogin = vi.fn();
const navigate = vi.fn();

vi.mock('../store', () => ({
  useAppStore: vi.fn(() => ({ profile: { language: 'ru' }, addToast, onLogin })),
}));
vi.mock('../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-router', async (orig) => {
  const actual: any = await orig();
  return { ...actual, useNavigate: () => navigate };
});

const signUp = vi.fn();
vi.mock('../lib/supabase', () => ({
  supabase: { auth: { signUp: (...args: any[]) => signUp(...args) } },
}));

describe('RegistrationScreen', () => {
  beforeEach(() => {
    addToast.mockClear();
    onLogin.mockClear();
    navigate.mockClear();
    signUp.mockReset();
  });

  const type = (sel: string, value: string) => {
    fireEvent.change(screen.getByPlaceholderText(sel), { target: { value } });
  };

  it('validates and registers successfully', async () => {
    signUp.mockResolvedValue({
      data: { session: { access_token: 't', user: { id: 'u' } } },
      error: null,
    });

    render(<RegistrationScreen />);

    type('auth.emailPlaceholder', 'USER@EXAMPLE.COM ');
    type('auth.passwordPlaceholder', 'Aa1!aaaa');
    type('auth.confirmPasswordPlaceholder', 'Aa1!aaaa');

    fireEvent.submit(screen.getByText('auth.registerButton').closest('button')!);

    await waitFor(() => expect(signUp).toHaveBeenCalled());
    expect(onLogin).toHaveBeenCalled();
    expect(addToast).toHaveBeenCalledWith('auth.registerSuccess', 'success');
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('shows mismatch error', async () => {
    render(<RegistrationScreen />);

    type('auth.emailPlaceholder', 'test@example.com');
    type('auth.passwordPlaceholder', 'Aa1!aaaa');
    type('auth.confirmPasswordPlaceholder', 'Aa1!aaab');

    fireEvent.submit(screen.getByText('auth.registerButton').closest('button')!);

    expect(addToast).toHaveBeenCalledWith('auth.passwordMismatch', 'error');
  });
});
