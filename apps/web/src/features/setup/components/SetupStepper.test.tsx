import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SetupStepper } from './SetupStepper';

describe('SetupStepper', () => {
  it('renders every setup step and marks the active one', () => {
    render(<SetupStepper activeIndex={1} canSelect={() => false} onSelect={vi.fn()} />);

    expect(screen.getByText('Income')).toBeInTheDocument();
    expect(screen.getByText('Wallets')).toBeInTheDocument();
    expect(screen.getByText('Recipients')).toBeInTheDocument();
    expect(screen.getByText('Rules')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Wallets/ })).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('button', { name: /Income/ })).not.toHaveAttribute('aria-current');
  });

  it('only lets the user select steps the wizard allows', () => {
    const onSelect = vi.fn();
    render(<SetupStepper activeIndex={2} canSelect={(index) => index < 2} onSelect={onSelect} />);

    fireEvent.click(screen.getByRole('button', { name: /Income/ }));
    expect(onSelect).toHaveBeenCalledWith(0);

    const rules = screen.getByRole('button', { name: /Rules/ });
    expect(rules).toBeDisabled();
    fireEvent.click(rules);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});
