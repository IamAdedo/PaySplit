import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { GoalProgressBar } from './GoalProgressBar';

describe('GoalProgressBar', () => {
  it('shows the formatted target and progress', () => {
    render(<GoalProgressBar percent={42} targetAmount={150_000_000} />);

    expect(screen.getByText('Target: ₦1,500,000')).toBeInTheDocument();
    expect(screen.getByText('42%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '42');
  });

  it('clamps progress outside 0-100', () => {
    const { rerender } = render(<GoalProgressBar percent={140} targetAmount={10_000} />);
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');

    rerender(<GoalProgressBar percent={-5} targetAmount={10_000} />);
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });
});
