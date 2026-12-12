import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { TransactionView } from '../transaction.types';
import { TransactionsTable } from './TransactionsTable';

const SALARY: TransactionView = {
  id: 't1',
  reference: 'SAL-1',
  kind: 'salary',
  type: 'salary_received',
  title: 'Salary received',
  destinationName: 'Salary account',
  destinationType: 'Salary account',
  category: 'Salary',
  occurredAt: '2026-01-10T09:00:00.000Z',
  status: 'success',
  amount: 50_000_000,
  direction: 'in',
  raw: {
    id: 't1',
    type: 'salary_received',
    reference: 'SAL-1',
    amountKobo: 50_000_000,
    status: 'success',
    description: 'Salary received',
    destinationName: null,
    createdAt: '2026-01-10T09:00:00.000Z',
  },
};

const WALLET: TransactionView = {
  ...SALARY,
  id: 't2',
  reference: 'WAL-1',
  kind: 'wallet',
  type: 'wallet_allocation',
  title: 'Allocated to Trip Fund',
  destinationName: 'Trip Fund',
  destinationType: 'Wallet',
  category: 'Wallet allocation',
  amount: 20_000_000,
  direction: 'out',
};

describe('TransactionsTable', () => {
  it('renders the transaction rows', () => {
    render(
      <TransactionsTable transactions={[SALARY, WALLET]} isLoading={false} onOpen={vi.fn()} />,
    );

    expect(screen.getAllByText('Salary received').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Allocated to Trip Fund').length).toBeGreaterThan(0);
    expect(screen.getAllByText('SAL-1').length).toBeGreaterThan(0);
    expect(screen.getAllByText('₦500,000').length).toBeGreaterThan(0);
    expect(screen.getAllByText('-₦200,000').length).toBeGreaterThan(0);
  });

  it('opens a transaction when its row is clicked', async () => {
    const onOpen = vi.fn();
    render(<TransactionsTable transactions={[WALLET]} isLoading={false} onOpen={onOpen} />);

    await userEvent.click(screen.getAllByText('Allocated to Trip Fund')[0]!);
    expect(onOpen).toHaveBeenCalledWith(WALLET);
  });

  it('shows the empty state', () => {
    render(
      <TransactionsTable
        transactions={[]}
        isLoading={false}
        onOpen={vi.fn()}
        emptyTitle="No transactions yet"
        emptyDescription="Salary credits will appear here."
      />,
    );

    expect(screen.getByText('No transactions yet')).toBeInTheDocument();
    expect(screen.getByText('Salary credits will appear here.')).toBeInTheDocument();
  });

  it('shows an error state with a retry', async () => {
    const onRetry = vi.fn();
    render(
      <TransactionsTable
        transactions={[]}
        isLoading={false}
        isError
        onRetry={onRetry}
        onOpen={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });
});
