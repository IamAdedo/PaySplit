import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { DashboardSummary } from '../dashboard.types';
import { SalaryPartitionCard } from './SalaryPartitionCard';

const summary: DashboardSummary = {
  firstName: 'Sola',
  kycStatus: 'pending',
  salaryAccount: null,
  splitAllocation: { amount: 0, activeRules: 0, percentOfSalary: null },
  wallets: { total: 0, activeCount: 0, withTargetCount: 0 },
  nextSplitRun: { date: null, fundStatus: 'unavailable' },
  partition: {
    baselineSalary: 10_000_000,
    toWallets: 3_000_000,
    toBeneficiaries: 2_000_000,
    remaining: 5_000_000,
    remainingPercent: 50,
  },
};

describe('SalaryPartitionCard', () => {
  it('renders the remaining salary and the wallet/beneficiary split', () => {
    render(<SalaryPartitionCard summary={summary} isLoading={false} />);

    expect(screen.getByText('Salary Remaining')).toBeInTheDocument();
    expect(screen.getByText('₦50,000')).toBeInTheDocument();
    expect(screen.getByText('50% Left')).toBeInTheDocument();
    expect(screen.getByText('₦30,000')).toBeInTheDocument();
    expect(screen.getByText('₦20,000')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /See rules/ })).toHaveAttribute('href', '/plan');
    expect(screen.getByRole('link', { name: /Wallets/ })).toHaveAttribute('href', '/wallet');
    expect(screen.getByRole('link', { name: /Beneficiaries/ })).toHaveAttribute(
      'href',
      '/destinations',
    );
  });

  it('shows the loading skeleton instead of the donut', () => {
    render(<SalaryPartitionCard summary={undefined} isLoading />);

    expect(screen.queryByText('Salary Remaining')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Salary Partition' })).toBeInTheDocument();
  });
});
