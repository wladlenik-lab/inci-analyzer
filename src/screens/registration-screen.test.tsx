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
const resend = vi.fn();
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      signUp: (...args: any[]) => signUp(...args),
      resend: (...args: any[]) => resend(...args),
    },
  },
}));

describe('RegistrationScreen', () => {
  beforeEach(() => {
    addToast.mockClear();
    onLogin.mockClear();
    navigate.mockClear();
    signUp.mockReset();
    resend.mockReset();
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

    fireEvent.submit(screen.getByText('auth.registerButton').closest('button')!);

    await waitFor(() => expect(signUp).toHaveBeenCalled());
    expect(onLogin).toHaveBeenCalled();
    expect(addToast).toHaveBeenCalledWith('auth.registerSuccess', 'success');
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('пароль вводят один раз, а проверить его можно «глазком»', () => {
    render(<RegistrationScreen />);

    const field = screen.getByLabelText('auth.password') as HTMLInputElement;
    expect(document.querySelectorAll('input')).toHaveLength(2);
    expect(field.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'auth.showPassword' }));
    expect(field.type).toBe('text');
  });

  it('слабый пароль не отправляется', () => {
    render(<RegistrationScreen />);

    type('auth.emailPlaceholder', 'test@example.com');
    type('auth.passwordPlaceholder', 'aaaaaaaa');

    const submit = screen.getByText('auth.registerButton').closest('button')!;
    expect(submit).toBeDisabled();
    fireEvent.submit(submit);
    expect(signUp).not.toHaveBeenCalled();
  });

  it('подтверждение email — НЕ ошибка: показываем карточку «проверьте почту»', async () => {
    // Проект с включённым mailer подтверждением возвращает session === null.
    // Прежний код считал это провалом и показывал «Ошибка регистрации».
    signUp.mockResolvedValue({ data: { session: null, user: { id: 'u' } }, error: null });

    render(<RegistrationScreen />);
    type('auth.emailPlaceholder', 'new@example.com');
    type('auth.passwordPlaceholder', 'Aa1!aaaa');
    fireEvent.submit(screen.getByText('auth.registerButton').closest('button')!);

    await waitFor(() => expect(screen.getByText('auth.confirmSentTitle')).toBeTruthy());
    expect(addToast).not.toHaveBeenCalledWith('auth.registerError', 'error');
    expect(onLogin).not.toHaveBeenCalled();
  });

  it('лимит отправки писем показывается текстом, а не молчанием', async () => {
    signUp.mockResolvedValue({
      data: { session: null, user: null },
      error: {
        code: 429,
        error_code: 'over_email_send_rate_limit',
        message: 'email rate limit exceeded',
      },
    });

    render(<RegistrationScreen />);
    type('auth.emailPlaceholder', 'new@example.com');
    type('auth.passwordPlaceholder', 'Aa1!aaaa');
    fireEvent.submit(screen.getByText('auth.registerButton').closest('button')!);

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('auth.errRateLimited'),
    );
    expect(addToast).not.toHaveBeenCalled();
  });

  it('занятая почта предлагает войти, а не «попробовать ещё раз»', async () => {
    signUp.mockResolvedValue({
      data: { session: null, user: null },
      error: { message: 'User already registered' },
    });

    render(<RegistrationScreen />);
    type('auth.emailPlaceholder', 'taken@example.com');
    type('auth.passwordPlaceholder', 'Aa1!aaaa');
    fireEvent.submit(screen.getByText('auth.registerButton').closest('button')!);

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(screen.getByRole('alert').textContent).toContain('auth.errEmailTaken');
    // Кнопка «войти» именно внутри ошибки: внизу формы тоже есть ссылка на вход.
    fireEvent.click(screen.getByRole('alert').querySelector('button')!);
    expect(navigate).toHaveBeenCalledWith('/login');
  });

  it('FE-04: повторная отправка с { error } показывает ошибку, а не зелёный успех', async () => {
    signUp.mockResolvedValue({ data: { session: null, user: { id: 'u' } }, error: null });
    resend.mockResolvedValue({
      data: null,
      error: { code: 429, error_code: 'over_email_send_rate_limit', message: 'rate limit' },
    });

    render(<RegistrationScreen />);
    type('auth.emailPlaceholder', 'new@example.com');
    type('auth.passwordPlaceholder', 'Aa1!aaaa');
    fireEvent.submit(screen.getByText('auth.registerButton').closest('button')!);

    await waitFor(() => expect(screen.getByText('auth.confirmResend')).toBeTruthy());
    fireEvent.click(screen.getByText('auth.confirmResend'));

    await waitFor(() => expect(resend).toHaveBeenCalled());
    await waitFor(() => expect(addToast).toHaveBeenCalledWith('auth.errRateLimited', 'error'));
    expect(addToast).not.toHaveBeenCalledWith(
      expect.stringContaining('auth.confirmSentHint'),
      'success',
    );
  });

  it('FE-04: успешная повторная отправка показывает успех', async () => {
    signUp.mockResolvedValue({ data: { session: null, user: { id: 'u' } }, error: null });
    resend.mockResolvedValue({ data: {}, error: null });

    render(<RegistrationScreen />);
    type('auth.emailPlaceholder', 'new@example.com');
    type('auth.passwordPlaceholder', 'Aa1!aaaa');
    fireEvent.submit(screen.getByText('auth.registerButton').closest('button')!);

    await waitFor(() => expect(screen.getByText('auth.confirmResend')).toBeTruthy());
    fireEvent.click(screen.getByText('auth.confirmResend'));

    await waitFor(() => expect(addToast).toHaveBeenCalledWith('auth.confirmSentHint', 'success'));
  });
});
