import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { SplitRuleView } from './split-rule.types';
import { SplitRulesTable } from './SplitRulesTable';

const RULE: SplitRuleView = {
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

const PAUSED: SplitRuleView = {
  ...RULE,
  id: 'r2',
  name: 'Trip Fund',
  status: 'paused',
  method: 'percentage',
  value: 20,
  destinationType: 'wallet',
  destinationName: 'Trip Fund',
  destinationLabel: 'Trip Fund (wallet)',
};

function renderTable(overrides: Partial<Parameters<typeof SplitRulesTable>[0]> = {}) {
  const props = {
    rules: [RULE],
    isLoading: false,
    isError: false,
    onRetry: vi.fn(),
    emptyTitle: 'No split rules yet',
    emptyDescription: 'Add a rule to send part of every salary to a wallet.',
    busyIds: new Set<string>(),
    onToggleStatus: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    ...overrides,
  };
  render(<SplitRulesTable {...props} />);
  return props;
}

describe('SplitRulesTable', () => {
  it('renders a rule row with its destination and method', () => {
    renderTable();

    expect(screen.getAllByText('Rent').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Landlord (GTBank)').length).toBeGreaterThan(0);
    expect(screen.getAllByText('₦50,000').length).toBeGreaterThan(0);
  });

  it('shows a Paused badge and a resume action for paused rules', () => {
    renderTable({ rules: [PAUSED] });

    expect(screen.getAllByText('Paused').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Resume Trip Fund' }).length).toBeGreaterThan(0);
  });

  it('passes the rule to the pause, edit and delete handlers', async () => {
    const props = renderTable();

    await userEvent.click(screen.getAllByRole('button', { name: 'Pause Rent' })[0]!);
    await userEvent.click(screen.getAllByRole('button', { name: 'Edit Rent' })[0]!);
    await userEvent.click(screen.getAllByRole('button', { name: 'Delete Rent' })[0]!);

    expect(props.onToggleStatus).toHaveBeenCalledWith(RULE);
    expect(props.onEdit).toHaveBeenCalledWith(RULE);
    expect(props.onDelete).toHaveBeenCalledWith(RULE);
  });

  it('shows the empty state', () => {
    renderTable({ rules: [] });

    expect(screen.getByText('No split rules yet')).toBeInTheDocument();
    expect(
      screen.getByText('Add a rule to send part of every salary to a wallet.'),
    ).toBeInTheDocument();
  });

  it('shows an error state with a retry', async () => {
    const props = renderTable({ rules: [], isError: true });

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(props.onRetry).toHaveBeenCalled();
  });
});
