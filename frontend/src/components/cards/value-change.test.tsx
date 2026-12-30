import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { HideValuesProvider } from '@/components/hide-values-provider';

import { ValueChange } from './value-change';

const FALL = { cents: -40000, percent: -4 };

function renderFall(kind?: 'result') {
  render(
    <HideValuesProvider>
      <ValueChange change={FALL} {...(kind ? { kind } : {})} />
    </HideValuesProvider>,
  );
}

afterEach(() => {
  window.localStorage.clear();
});

describe('ValueChange', () => {
  it('should_keep_the_normal_color_when_the_net_worth_falls', () => {
    // Arrange & Act
    renderFall();
    // Assert
    expect(screen.getByText(/\(−4%\)/)).not.toHaveClass('text-destructive');
  });

  it('should_turn_red_when_the_fall_is_an_investment_return', () => {
    // Arrange & Act
    renderFall('result');
    // Assert
    expect(screen.getByText(/\(−4%\)/)).toHaveClass('text-destructive');
  });

  it('should_keep_the_normal_color_when_values_are_hidden', () => {
    // Arrange
    window.localStorage.setItem('valora.hide-values', 'true');
    // Act
    renderFall('result');
    // Assert
    expect(screen.getByText(/\(−4%\)/)).not.toHaveClass('text-destructive');
  });
});
