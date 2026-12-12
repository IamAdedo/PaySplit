import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { DashboardSummary } from '../dashboard.types';
import { SummaryCards } from './SummaryCards';

const summary: DashboardSummary = {
  firstName: 'Sola',
  kycStatus: 'verified',
  salaryAccount: {
    accountName: 'SOLA ADEYEMI',
    maskedAccountNumber: '****6789',
    status: 'active',
    balance: 12_500_000,
  },
  splitAllocation: { amount: 5_000_000, activeRules: 2, percentOfSalary: 40 },
  wallets: { total: 2_500_000, activeCount: 2, withTargetCount: 1 },
  nextSplitRun: { date: '2026-12-25', fundStatus: 'available' },
  partition: {
    baselineSalary: 10_000_000,
    toWallets: 3_000_000,
    toBeneficiaries: 2_000_000,
    remaining: 5_000_000,
    remainingPercent: 50,
  },
};

describe('SummaryCards', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('maps the summary into the four cards', () => {
    const onViewAccount = vi.fn();
    render(<SummaryCards summary={summary} isLoading={false} onViewAccount={onViewAccount} />);

    expect(screen.getByText('₦125,000')).toBeInTheDocument();
    expect(screen.getByText('****6789 SOLA ADEYEMI')).toBeInTheDocument();
    expect(screen.getByText('2 Splits running')).toBeInTheDocument();
    expect(screen.getByText('40% of Salary')).toBeInTheDocument();
    expect(screen.getByText('₦25,000')).toBeInTheDocument();
    expect(screen.getByText('2 Active wallets')).toBeInTheDocument();
    expect(screen.getByText('1 Target wallet')).toBeInTheDocument();
    expect(screen.getByText('Dec 25, 2026')).toBeInTheDocument();
    expect(screen.getByText('available')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'View Account Details' }));
    expect(onViewAccount).toHaveBeenCalledTimes(1);
  });

  it('hides and shows the balance, remembering the choice', () => {
    render(<SummaryCards summary={summary} isLoading={false} onViewAccount={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Hide balance' }));
    expect(screen.getByText('₦ • • • • • •')).toBeInTheDocument();
    expect(window.localStorage.getItem('paysplit_hide_balance')).toBe('1');

    fireEvent.click(screen.getByRole('button', { name: 'Show balance' }));
    expect(screen.getByText('₦125,000')).toBeInTheDocument();
    expect(window.localStorage.getItem('paysplit_hide_balance')).toBe('0');
  });

  it('shows the reference empty state when there is no salary account', () => {
    render(
      <SummaryCards
        summary={{ ...summary, salaryAccount: null }}
        isLoading={false}
        onViewAccount={vi.fn()}
      />,
    );

    expect(screen.getByText('No salary account yet')).toBeInTheDocument();
  });
});
