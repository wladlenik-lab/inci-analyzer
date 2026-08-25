import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { SpiritIcon } from './SpiritIcon';

// Mock framer-motion with tag-aware motion proxy
const MotionTag: any =
  (tag: string) =>
  ({ children, ...rest }: any) =>
    React.createElement(tag, rest, children);
vi.mock('framer-motion', () => ({
  motion: new Proxy({} as any, { get: (_t, prop: string) => MotionTag(prop) }),
}));

describe('SpiritIcon', () => {
  it('renders idle state svg', () => {
    const { container } = render(<SpiritIcon state="idle" />);
    expect(container.querySelector('svg')).toBeTruthy();
    expect(container.querySelector('path')).toBeTruthy();
  });

  it('renders active state with glow ring circle', () => {
    const { container } = render(<SpiritIcon state="active" />);
    // Outer ring renders as a circle element
    expect(container.querySelector('circle')).toBeTruthy();
  });

  it('renders typing state with animations', () => {
    const { container } = render(<SpiritIcon state="typing" className="test-class" />);
    expect(container.querySelector('svg')).toBeTruthy();
    // For typing state, ring is visible too
    expect(container.querySelector('circle')).toBeTruthy();
  });
});
