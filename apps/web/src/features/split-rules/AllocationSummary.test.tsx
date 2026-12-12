import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { AllocationSummary } from './AllocationSummary';
import {
  toSplitRulesSummary,
  type SplitRuleView,
  type SplitRulesSummary,
} from './split-rule.types';

const BASE_RULE: SplitRuleView = {
  id: 'r1',
  name: 'Rent',
  priority: 1,
  status: 'active',
  method: 'fixed',
  value: 5_000_000,
  destinationType: 'beneficiary',
  destinationId: 'b1',
  destinationName: 'Landlord',
  destinationLabel: 'Landlord (GTBank)',
  destinationPaused: false,
  createdAt: '2026-01-10T09:00:00.000Z',
  linkedRule: { id: 'r1', name: 'Rent', method: 'fixed', value: 5_000_000, status: 'active' },
};

const SUMMARY: SplitRulesSummary = {
  baselineSalary: 100_000_000,
  totalAllocated: 20_000_000,
  allocatedPercent: 20,
  remainder: 80_000_000,
  remainderPercent: 80,
  overAllocated: false,
  activeRules: 1,
  toWallets: 0,
  toBeneficiaries: 1,
  segments: [
    {
      ruleId: 'r1',
      name: 'Rent',
      destinationName: 'Landlord',
      destinationType: 'beneficiary',
      color: null,
      amount: 20_000_000,
      percent: 20,
    },
  ],
};

describe('AllocationSummary', () => {
  it('shows the salary baseline, allocation and remainder', () => {
    render(
      <AllocationSummary summary={SUMMARY} isLoading={false} isError={false} onRetry={vi.fn()} />,
    );

    expect(screen.getByText('Monthly Salary Baseline')).toBeInTheDocument();
    expect(screen.getByText('₦1,000,000')).toBeInTheDocument();
    expect(screen.getByText('₦200,000')).toBeInTheDocument();
    expect(screen.getByText('₦800,000')).toBeInTheDocument();
    expect(screen.getByText('20% of Salary')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /20% of salary allocated/ })).toBeInTheDocument();
    expect(screen.getByText('Landlord')).toBeInTheDocument();
    expect(screen.getByText('Spend Balance')).toBeInTheDocument();
  });

  it('warns when the rules add up to more than the salary', () => {
    render(
      <AllocationSummary
        summary={{ ...SUMMARY, overAllocated: true, remainder: 0 }}
        isLoading={false}
        isError={false}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/more than your monthly salary/);
  });

  it('shows "Not set" without a salary baseline', () => {
    render(
      <AllocationSummary
        summary={{ ...SUMMARY, baselineSalary: 0 }}
        isLoading={false}
        isError={false}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByText('Not set')).toBeInTheDocument();
  });

  it('offers a retry when the summary fails to load', async () => {
    const onRetry = vi.fn();
    render(<AllocationSummary summary={undefined} isLoading={false} isError onRetry={onRetry} />);

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe('toSplitRulesSummary', () => {
  it('prices percentage rules against the plan salary and fixed rules in kobo', () => {
    const summary = toSplitRulesSummary(
      [
        BASE_RULE,
        {
          ...BASE_RULE,
          id: 'r2',
          name: 'Trip',
          status: 'active',
          method: 'percentage',
          value: 20,
          destinationType: 'wallet',
          destinationName: 'Trip Fund',
          destinationLabel: 'Trip Fund (wallet)',
        },
      ],
      100_000_000,
    );

    expect(summary.totalAllocated).toBe(25_000_000);
    expect(summary.remainder).toBe(75_000_000);
    expect(summary.allocatedPercent).toBe(25);
    expect(summary.toWallets).toBe(1);
    expect(summary.toBeneficiaries).toBe(1);
    expect(summary.segments.map((segment) => segment.amount)).toEqual([5_000_000, 20_000_000]);
  });

  it('leaves paused rules out of the allocation', () => {
    const summary = toSplitRulesSummary(
      [BASE_RULE, { ...BASE_RULE, id: 'r2', name: 'Paused rule', status: 'paused' }],
      100_000_000,
    );

    expect(summary.segments).toHaveLength(1);
    expect(summary.activeRules).toBe(1);
  });

  it('flags over-allocation when the rules exceed the salary', () => {
    const summary = toSplitRulesSummary([{ ...BASE_RULE, value: 150_000_000 }], 100_000_000);

    expect(summary.overAllocated).toBe(true);
    expect(summary.remainder).toBe(0);
  });
});
