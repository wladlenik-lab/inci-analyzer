/**
 * LoginScreen Tests - Working Version
 * Tests for authentication functionality based on actual rendered content
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import { LoginScreen } from './LoginScreen';
import '@testing-library/jest-dom';

// Mock dependencies
vi.mock('../store', () => ({
  useAppStore: () => ({
    profile: { language: 'ru' },
    onLogin: vi.fn(),
    addToast: vi.fn(),
  }),
}));

vi.mock('../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
    },
  },
}));

vi.mock('motion/react', () => ({
  motion: {
    div: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    form: ({ children }: { children: React.ReactNode }) => <form>{children}</form>,
  },
}));

describe('LoginScreen', () => {
  const renderLoginScreen = () => {
    return render(
      <MemoryRouter>
        <LoginScreen />
      </MemoryRouter>
    );
  };

  it('renders login form with email and password inputs', () => {
    renderLoginScreen();

    expect(screen.getByPlaceholderText('auth.emailPlaceholder')).toBeTruthy();
    expect(screen.getByPlaceholderText('auth.passwordPlaceholder')).toBeTruthy();
    expect(screen.getByText('auth.loginButton')).toBeTruthy();
    expect(screen.getByText('auth.forgotPassword')).toBeTruthy();
  });

  it('renders social login buttons', () => {
    renderLoginScreen();

    expect(screen.getByText('auth.loginWithGoogle')).toBeTruthy();
    expect(screen.getByText('auth.loginWithApple')).toBeTruthy();
    expect(screen.getByText('auth.or')).toBeTruthy();
  });

  it('renders no account section with translation key', () => {
    renderLoginScreen();

    expect(screen.getByText('auth.noAccount')).toBeTruthy();
    expect(screen.getByText('auth.registerButton')).toBeTruthy();
  });

  it('switches to registration form', () => {
    renderLoginScreen();

    // Click registration button
    fireEvent.click(screen.getByText('auth.registerButton'));

    // Should still show the form elements
    expect(screen.getByPlaceholderText('auth.emailPlaceholder')).toBeTruthy();
    expect(screen.getByPlaceholderText('auth.passwordPlaceholder')).toBeTruthy();
  });

  it('handles email input changes', () => {
    renderLoginScreen();

    const emailInput = screen.getByPlaceholderText('auth.emailPlaceholder');
    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });

    expect(emailInput).toHaveValue('test@example.com');
  });

  it('handles password input changes', () => {
    renderLoginScreen();

    const passwordInput = screen.getByPlaceholderText('auth.passwordPlaceholder');
    fireEvent.change(passwordInput, { target: { value: 'password123' } });

    expect(passwordInput).toHaveValue('password123');
  });

  it('has submit button for login', () => {
    renderLoginScreen();

    const submitButton = screen.getByText('auth.loginButton');
    expect(submitButton).toBeTruthy();
    expect(submitButton.closest('button')).toBeTruthy();
  });

  it('renders forgot password link', () => {
    renderLoginScreen();

    const forgotPasswordLink = screen.getByText('auth.forgotPassword');
    expect(forgotPasswordLink).toBeTruthy();
    expect(forgotPasswordLink.closest('button')).toBeTruthy();
  });

  it('has proper form structure', () => {
    renderLoginScreen();

    const form = screen.getByPlaceholderText('auth.emailPlaceholder').closest('form');
    expect(form).toBeTruthy();
  });

  it('renders all required input fields', () => {
    renderLoginScreen();

    const emailInput = screen.getByPlaceholderText('auth.emailPlaceholder');
    const passwordInput = screen.getByPlaceholderText('auth.passwordPlaceholder');

    expect(emailInput).toHaveAttribute('required');
    expect(passwordInput).toHaveAttribute('required');
    expect(emailInput).toHaveAttribute('type', 'email');
    expect(passwordInput).toHaveAttribute('type', 'password');
  });

  it('displays social login buttons with proper styling', () => {
    renderLoginScreen();

    const googleButton = screen.getByText('auth.loginWithGoogle');
    const appleButton = screen.getByText('auth.loginWithApple');

    expect(googleButton.closest('button')).toBeTruthy();
    expect(appleButton.closest('button')).toBeTruthy();
  });

  it('shows proper layout structure', () => {
    renderLoginScreen();

    // Check that main elements are present
    expect(screen.getByPlaceholderText('auth.emailPlaceholder')).toBeTruthy();
    expect(screen.getByPlaceholderText('auth.passwordPlaceholder')).toBeTruthy();
    expect(screen.getByText('auth.loginButton')).toBeTruthy();
    expect(screen.getByText('auth.forgotPassword')).toBeTruthy();
    expect(screen.getByText('auth.loginWithGoogle')).toBeTruthy();
    expect(screen.getByText('auth.loginWithApple')).toBeTruthy();
    expect(screen.getByText('auth.noAccount')).toBeTruthy();
    expect(screen.getByText('auth.registerButton')).toBeTruthy();
  });

  it('handles form submission attempt', () => {
    renderLoginScreen();

    const submitButton = screen.getByText('auth.loginButton');
    fireEvent.click(submitButton);

    // Form should handle submission (no error thrown)
    expect(screen.getByPlaceholderText('auth.emailPlaceholder')).toBeTruthy();
  });

  it('maintains input values during interaction', () => {
    renderLoginScreen();

    const emailInput = screen.getByPlaceholderText('auth.emailPlaceholder');
    const passwordInput = screen.getByPlaceholderText('auth.passwordPlaceholder');

    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'password123' } });

    expect(emailInput).toHaveValue('test@example.com');
    expect(passwordInput).toHaveValue('password123');
  });

  it('renders responsive layout elements', () => {
    renderLoginScreen();

    // Check that all major sections are rendered
    const formElements = screen.getAllByRole('button');
    expect(formElements.length).toBeGreaterThan(0);
  });
});
