import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QuickPrompts } from './QuickPrompts';

// Mock framer-motion
const MotionTag: any = (tag: string) => ({ children, ...rest }: any) => React.createElement(tag, rest, children);
vi.mock('framer-motion', () => ({
  motion: new Proxy({} as any, { get: (_t, prop: string) => MotionTag(prop) })
}));

describe('QuickPrompts', () => {
  it('renders default prompts and invokes onSelect', () => {
    const onSelect = vi.fn();
    render(<QuickPrompts onSelect={onSelect} skinType="сухая" />);

    // Prompt labels
    expect(screen.getByText('Ниацинамид — что это?')).toBeTruthy();
    expect(screen.getByText('Совместимость компонентов')).toBeTruthy();
    expect(screen.getByText('Для сухая кожи')).toBeTruthy();

    // Click first prompt
    fireEvent.click(screen.getByText('Ниацинамид — что это?'));
    expect(onSelect).toHaveBeenCalledWith('Ниацинамид — что это?');
  });
});
