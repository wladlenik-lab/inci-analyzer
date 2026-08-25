import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { TypingIndicator } from './TypingIndicator';

// Mock framer-motion simple
const MotionTag: any =
  (tag: string) =>
  ({ children, ...rest }: any) =>
    React.createElement(tag, rest, children);
vi.mock('framer-motion', () => ({
  motion: new Proxy({} as any, { get: (_t, prop: string) => MotionTag(prop) }),
}));

describe('TypingIndicator', () => {
  it('renders three dots', () => {
    const { container } = render(<TypingIndicator />);
    const dots = container.querySelectorAll('div .rounded-full.bg-primary');
    expect(dots.length).toBe(3);
  });
});
