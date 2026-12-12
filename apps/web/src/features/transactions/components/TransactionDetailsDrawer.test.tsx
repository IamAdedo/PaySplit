import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import type { TransactionView } from '../transaction.types';
import { TransactionDetailsDrawer } from './TransactionDetailsDrawer';

const mockRouter = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
const fetchMock = vi.fn();

vi.mock('next/navigation', () => ({ useRouter: () => mockRouter }));

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

const TRANSACTION: TransactionView = {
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

function renderDrawer(transaction: TransactionView = TRANSACTION) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <TransactionDetailsDrawer transaction={transaction} onClose={vi.fn()} />
    </QueryClientProvider>,
  );
}

describe('TransactionDetailsDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    tokenStorage.set({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      tokenType: 'Bearer',
      expiresInSeconds: 900,
    });
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async () => jsonResponse({ data: TRANSACTION }));
  });

  it('shows the amount, status and receipt rows', async () => {
    renderDrawer();

    expect(screen.getByRole('dialog', { name: 'Transaction Details' })).toBeInTheDocument();
    expect(screen.getByText('₦500,000')).toBeInTheDocument();
    expect(screen.getByText('Total Received Amount')).toBeInTheDocument();
    expect(await screen.findByText('Ref: SAL-1')).toBeInTheDocument();
  });

  it('prints the receipt in a new window', async () => {
    const printWindow = {
      document: { write: vi.fn(), close: vi.fn() },
      focus: vi.fn(),
      print: vi.fn(),
    };
    const open = vi.spyOn(window, 'open').mockReturnValue(printWindow as unknown as Window);
    renderDrawer();

    await userEvent.click(screen.getByRole('button', { name: /Export/ }));

    expect(open).toHaveBeenCalled();
    expect(printWindow.document.write).toHaveBeenCalledWith(
      expect.stringContaining('PaySplit receipt SAL-1'),
    );
    expect(printWindow.print).toHaveBeenCalled();
  });

  it('warns when the popup is blocked', async () => {
    vi.spyOn(window, 'open').mockReturnValue(null);
    renderDrawer();

    await userEvent.click(screen.getByRole('button', { name: /Export/ }));

    expect(screen.getByText('Allow pop-ups to export the receipt.')).toBeInTheDocument();
  });
});
