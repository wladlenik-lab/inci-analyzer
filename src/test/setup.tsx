/**
 * Unified Test Setup
 * Global mocks for store, router, motion, clipboard, APIs
 */
import { vi, beforeAll, afterAll } from 'vitest';

// Mock react-router-dom
vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/', search: '', hash: '', state: null, key: 'default' }),
  useParams: () => ({}),
  MemoryRouter: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Router: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Routes: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Route: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Navigate: () => null,
  Link: ({ children, ...props }: any) => <a {...props}>{children}</a>,
}));

// Mock store
vi.mock('../store', () => ({
  useAppStore: () => ({
    profile: { language: 'ru', showUnknownIngredients: true },
    currentAnalysis: null,
    subscriptionTier: 'free',
    toasts: [],
    addToast: vi.fn(),
    removeToast: vi.fn(),
    setSubscriptionTier: vi.fn(),
    saveAnalysis: vi.fn(),
    addToCosmeticBag: vi.fn(),
    selectCategory: vi.fn(),
    selectSubcategory: vi.fn(),
    clearCurrentAnalysis: vi.fn(),
  }),
}));

// Mock i18n
vi.mock('../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

// Mock motion/react
vi.mock('motion/react', () => ({
  motion: {
    div: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    path: (props: any) => <path {...props} />,
    circle: (props: any) => <circle {...props} />,
    rect: (props: any) => <rect {...props} />,
    g: ({ children }: { children: React.ReactNode }) => <g>{children}</g>,
    svg: ({ children }: { children: React.ReactNode }) => <svg>{children}</svg>,
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Mock browser APIs
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

Object.defineProperty(navigator, 'clipboard', {
  writable: true,
  value: {
    writeText: vi.fn().mockResolvedValue(undefined),
    readText: vi.fn().mockResolvedValue(''),
  },
});

Object.defineProperty(navigator, 'share', {
  writable: true,
  value: vi.fn().mockResolvedValue(undefined),
});

// Mock crypto.randomUUID
Object.defineProperty(global, 'crypto', {
  value: {
    randomUUID: () => 'test-uuid-' + Math.random().toString(36).substr(2, 9),
  },
});

// Mock fetch
global.fetch = vi.fn();

// Mock Image for lazy loading
global.Image = class Image {
  onload: ((this: GlobalEventHandlers, ev: Event) => any) | null = null;
  onerror: ((this: GlobalEventHandlers, ev: Event) => any) | null = null;
  src: string = '';
  constructor() {}
} as any;

// Mock ResizeObserver
global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
} as any;

// Mock IntersectionObserver
global.IntersectionObserver = class IntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
} as any;

// Mock localStorage/sessionStorage
const localStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
  length: 0,
  key: vi.fn(),
};
Object.defineProperty(window, 'localStorage', { value: localStorageMock });
Object.defineProperty(window, 'sessionStorage', { value: localStorageMock });

// Mock console.error for ErrorBoundary tests
const originalError = console.error;
beforeAll(() => {
  console.error = vi.fn();
});

afterAll(() => {
  console.error = originalError;
});

export {};
