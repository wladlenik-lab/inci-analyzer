import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MobileContainer } from './MobileContainer';

describe('MobileContainer', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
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
  });

  it('renders children', () => {
    render(
      <MobileContainer>
        <div data-testid="child">Content</div>
      </MobileContainer>,
    );
    expect(screen.getByTestId('child')).toBeTruthy();
  });

  it('applies default classes', () => {
    const { container } = render(
      <MobileContainer>
        <div>Content</div>
      </MobileContainer>,
    );
    const div = container.querySelector('div');
    expect(div?.classList.contains('bg-background')).toBe(true);
    expect(div?.classList.contains('flex')).toBe(true);
    expect(div?.getAttribute('data-container-size')).toBe('compact');
  });

  it('applies wide and dashboard desktop width classes cleanly', () => {
    const { container, rerender } = render(
      <MobileContainer size="wide">
        <div>Wide</div>
      </MobileContainer>,
    );
    expect(container.querySelector('div')?.className).toContain('lg:max-w-6xl');

    rerender(
      <MobileContainer size="dashboard">
        <div>Admin</div>
      </MobileContainer>,
    );
    expect(container.querySelector('div')?.className).toContain('lg:max-w-7xl');
  });
});
