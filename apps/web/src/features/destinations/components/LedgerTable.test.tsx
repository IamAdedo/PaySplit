import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { LedgerEntry } from '../types/ledger-entry';

import { LedgerTable } from './LedgerTable';

const ENTRIES: LedgerEntry[] = [
  {
    id: 't1',
    reference: 'PS-ALLOC-1',
    title: 'Trip Fund Wallet',
    category: 'Travel',
    status: 'success',
    amount: 5_000_000,
    direction: 'in',
    raw: {},
  },
  {
    id: 't2',
    reference: 'PS-MOVE-1',
    title: 'Trip Fund Wallet',
    status: 'pending',
    amount: 1_500_000,
    direction: 'out',
    raw: {},
  },
];

describe('LedgerTable', () => {
  it('lists entries with signed amounts', () => {
    render(<LedgerTable entries={ENTRIES} isLoading={false} emptyTitle="No wallet activity yet" />);

    expect(screen.getAllByText('Trip Fund Wallet').length).toBeGreaterThan(0);
    expect(screen.getAllByText('PS-ALLOC-1').length).toBeGreaterThan(0);
    expect(screen.getAllByText('₦50,000').length).toBeGreaterThan(0);
    expect(screen.getAllByText('-₦15,000').length).toBeGreaterThan(0);
  });

  it('shows the empty state', () => {
    render(
      <LedgerTable
        entries={[]}
        isLoading={false}
        emptyTitle="No transactions yet"
        emptyDescription="Money split into this wallet shows here."
      />,
    );

    expect(screen.getByText('No transactions yet')).toBeInTheDocument();
    expect(screen.getByText('Money split into this wallet shows here.')).toBeInTheDocument();
  });

  it('shows the error state instead of stale rows', () => {
    render(
      <LedgerTable
        entries={ENTRIES}
        isLoading={false}
        error={new Error('offline')}
        emptyTitle="No transactions yet"
      />,
    );

    expect(screen.getByText("We couldn't load this history")).toBeInTheDocument();
  });

  it('opens the transaction details from a row', async () => {
    render(<LedgerTable entries={ENTRIES} isLoading={false} emptyTitle="No wallet activity yet" />);

    await userEvent.click(screen.getAllByText('PS-ALLOC-1')[0]!);
    expect(screen.getByRole('dialog', { name: 'Transaction Details' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Print receipt' })).toBeInTheDocument();
  });
});
