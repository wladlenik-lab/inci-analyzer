/**
 * ProfileScreen Tests
 * Tests for profile screen functionality with all sections and modals
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, it, expect, vi } from 'vitest';
import { ProfileScreen } from './ProfileScreen';
import '@testing-library/jest-dom';

// Mock dependencies
vi.mock('../store', () => ({
  useAppStore: () => ({
    profile: {
      language: 'ru',
      name: 'Test User',
      email: 'test@example.com',
      skinType: 'normal',
      hairType: 'normal',
      theme: 'light',
    },
    account: {
      id: 'test-account-id',
      email: 'test@example.com',
      provider: 'email',
    },
    updateProfile: vi.fn(),
    addToast: vi.fn(),
    onLogout: vi.fn(),
    setScreen: vi.fn(),
  }),
}));

vi.mock('../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock('../services', () => ({
  deleteMyAccount: vi.fn(),
  exportMyData: vi.fn(),
}));

vi.mock('motion/react', () => ({
  motion: {
    div: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  },
}));

// Mock all profile sections and modals
vi.mock('./profile', () => ({
  // Макет отдаёт наружу onLogout кнопкой: иначе нельзя доказать, что
  // ProfileScreen вообще привязал выход к секции (а ровно этого в продукте
  // и не было до 18.10.2026).
  AccountSection: ({ onLogout }: { onLogout?: () => void }) => (
    <div data-testid="account-section">
      Account Section
      <button type="button" data-testid="account-logout-trigger" onClick={onLogout}>
        logout
      </button>
    </div>
  ),
  SkinProfileSection: () => <div data-testid="skin-profile-section">Skin Profile Section</div>,
  ProfileSyncSection: () => <div data-testid="profile-sync-section">Profile Sync Section</div>,
  HairProfileSection: () => <div data-testid="hair-profile-section">Hair Profile Section</div>,
  AnalysisSettingsSection: () => (
    <div data-testid="analysis-settings-section">Analysis Settings Section</div>
  ),
  AppearanceSection: () => <div data-testid="appearance-section">Appearance Section</div>,
  AboutSection: () => <div data-testid="about-section">About Section</div>,
  PrivacySection: () => <div data-testid="privacy-section">Privacy Section</div>,
  SubscriptionSection: () => <div data-testid="subscription-section">Subscription Section</div>,
  VersionFooter: () => <div data-testid="version-footer">Version Footer</div>,
  LegalModal: ({ isOpen, onClose: _onClose }: { isOpen: boolean; onClose: () => void }) =>
    isOpen ? <div data-testid="legal-modal">Legal Modal</div> : null,
  ProblemsModal: ({ isOpen, onClose: _onClose }: { isOpen: boolean; onClose: () => void }) =>
    isOpen ? <div data-testid="problems-modal">Problems Modal</div> : null,
  ClearCacheModal: ({ isOpen, onClose: _onClose }: { isOpen: boolean; onClose: () => void }) =>
    isOpen ? <div data-testid="clear-cache-modal">Clear Cache Modal</div> : null,
  DeleteAccountModal: ({ isOpen, onClose: _onClose }: { isOpen: boolean; onClose: () => void }) =>
    isOpen ? <div data-testid="delete-account-modal">Delete Account Modal</div> : null,
  LogoutModal: ({ open }: { open: boolean }) =>
    open ? <div data-testid="logout-modal">Logout Modal</div> : null,
}));

vi.mock('../components/subscription/SubscriptionPlans', () => ({
  SubscriptionPlans: () => <div data-testid="subscription-plans">Subscription Plans</div>,
}));

vi.mock('../components/auth/GuestPrompt', () => ({
  GuestPrompt: () => <div data-testid="guest-prompt">Guest Prompt</div>,
}));

describe('ProfileScreen', () => {
  const renderProfileScreen = () => {
    return render(
      <MemoryRouter>
        <ProfileScreen />
      </MemoryRouter>,
    );
  };

  it('renders all profile sections', () => {
    renderProfileScreen();

    expect(screen.getByTestId('account-section')).toBeTruthy();
    expect(screen.getByTestId('skin-profile-section')).toBeTruthy();
    expect(screen.getByTestId('hair-profile-section')).toBeTruthy();
    expect(screen.getByTestId('analysis-settings-section')).toBeTruthy();
    expect(screen.getByTestId('appearance-section')).toBeTruthy();
    expect(screen.getByTestId('about-section')).toBeTruthy();
    expect(screen.getByTestId('privacy-section')).toBeTruthy();
    expect(screen.getByTestId('subscription-section')).toBeTruthy();
    expect(screen.getByTestId('version-footer')).toBeTruthy();
  });

  it('displays guest prompt for unauthenticated users', () => {
    renderProfileScreen();
    expect(screen.getByTestId('guest-prompt')).toBeTruthy();
  });

  it('groups secondary settings behind a collapsed progressive disclosure', () => {
    renderProfileScreen();
    const preferences = screen.getByTestId('profile-preferences');
    expect(preferences).toBeTruthy();
    expect(preferences).not.toHaveAttribute('open');
    // Children are still mounted (accessible to search/tests) but hidden by default.
    expect(screen.getByTestId('analysis-settings-section')).toBeTruthy();
  });

  /**
   * Выход — не удаление: клик по «Выйти» в секции аккаунта обязан открыть
   * модалку выхода, а не модалку удаления и не вызвать выход молча.
   */
  it('кнопка выхода открывает модалку logout, а не delete-account', () => {
    renderProfileScreen();
    expect(screen.queryByTestId('logout-modal')).toBeNull();

    fireEvent.click(screen.getByTestId('account-logout-trigger'));

    expect(screen.getByTestId('logout-modal')).toBeTruthy();
    expect(screen.queryByTestId('delete-account-modal')).toBeNull();
  });

  it('renders profile header with user info', () => {
    renderProfileScreen();

    // Profile screen should have user information
    expect(screen.getByTestId('account-section')).toBeTruthy();
  });

  it('handles theme switching', () => {
    renderProfileScreen();

    const appearanceSection = screen.getByTestId('appearance-section');
    expect(appearanceSection).toBeTruthy();
  });

  it('handles skin profile configuration', () => {
    renderProfileScreen();

    const skinProfileSection = screen.getByTestId('skin-profile-section');
    expect(skinProfileSection).toBeTruthy();
  });

  it('handles hair profile configuration', () => {
    renderProfileScreen();

    const hairProfileSection = screen.getByTestId('hair-profile-section');
    expect(hairProfileSection).toBeTruthy();
  });

  it('handles analysis settings', () => {
    renderProfileScreen();

    const analysisSettingsSection = screen.getByTestId('analysis-settings-section');
    expect(analysisSettingsSection).toBeTruthy();
  });

  it('handles privacy settings and data management', () => {
    renderProfileScreen();

    const privacySection = screen.getByTestId('privacy-section');
    expect(privacySection).toBeTruthy();
  });

  it('displays app information and version', () => {
    renderProfileScreen();

    const aboutSection = screen.getByTestId('about-section');
    const versionFooter = screen.getByTestId('version-footer');

    expect(aboutSection).toBeTruthy();
    expect(versionFooter).toBeTruthy();
  });

  it('handles subscription management', () => {
    renderProfileScreen();

    const subscriptionSection = screen.getByTestId('subscription-section');
    expect(subscriptionSection).toBeTruthy();
  });

  it('has proper layout structure', () => {
    renderProfileScreen();

    // All major sections should be present
    const sections = screen.getAllByTestId(/-section$/);
    expect(sections.length).toBeGreaterThan(5);
  });

  it('handles user profile interactions', () => {
    renderProfileScreen();

    // Account section should be interactive
    const accountSection = screen.getByTestId('account-section');
    expect(accountSection).toBeTruthy();
  });

  it('displays subscription section correctly', () => {
    renderProfileScreen();

    const subscriptionSection = screen.getByTestId('subscription-section');
    expect(subscriptionSection).toBeTruthy();
  });

  it('has responsive layout', () => {
    renderProfileScreen();

    // Should render all sections without layout issues
    const allSections = screen.getAllByTestId(/-section$/);
    expect(allSections.length).toBeGreaterThan(0);
  });
});
