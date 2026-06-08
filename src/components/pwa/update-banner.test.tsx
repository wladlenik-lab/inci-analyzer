import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { UpdateBanner } from './UpdateBanner';

const onUpdate = vi.fn();
const onDismiss = vi.fn();

describe('UpdateBanner', () => {
  it('renders update banner with text', () => {
    render(<UpdateBanner onUpdate={onUpdate} onDismiss={onDismiss} />);
    expect(screen.getByText('Доступно обновление')).toBeTruthy();
    expect(screen.getByText('Установить новую версию приложения')).toBeTruthy();
  });

  it('calls onDismiss when dismiss button clicked', () => {
    render(<UpdateBanner onUpdate={onUpdate} onDismiss={onDismiss} />);
    const dismissBtn = screen.getByText('Позже');
    fireEvent.click(dismissBtn);
    expect(onDismiss).toHaveBeenCalled();
  });

  it('calls onUpdate when update button clicked', () => {
    render(<UpdateBanner onUpdate={onUpdate} onDismiss={onDismiss} />);
    const updateBtn = screen.getByText('Обновить');
    fireEvent.click(updateBtn);
    expect(onUpdate).toHaveBeenCalled();
  });
});
