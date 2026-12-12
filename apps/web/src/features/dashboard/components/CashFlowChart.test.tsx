import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CashFlowChart } from './CashFlowChart';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

const now = new Date();
const iso = now.toISOString();

function renderChart() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <CashFlowChart accessToken="access-1" />
    </QueryClientProvider>,
  );
}

describe('CashFlowChart', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          items: [
            {
              id: 't1',
              type: 'wallet_allocation',
              reference: 'REF-1',
              amountKobo: 5_000_000,
              status: 'success',
              description: 'Trip Fund',
              destinationName: 'Trip Fund',
              createdAt: iso,
            },
            {
              id: 't2',
              type: 'beneficiary_transfer',
              reference: 'REF-2',
              amountKobo: 2_000_000,
              status: 'success',
              description: 'Rent',
              destinationName: 'Rent',
              createdAt: iso,
            },
          ],
          nextCursor: null,
        },
      }),
    );
  });

  it('derives the cash flow and the month-over-month total from transactions', async () => {
    renderChart();

    expect(
      await screen.findByRole('heading', { name: /Salary Allocation & Split Cash Flow/ }),
    ).toBeInTheDocument();
    expect(await screen.findByText('₦70,000')).toBeInTheDocument();
    expect(screen.getByText('Wallets')).toBeInTheDocument();
    expect(screen.getByText('Beneficiaries')).toBeInTheDocument();
    expect(await screen.findByText('+₦50,000')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Cash flow by/ })).toBeInTheDocument();
  });

  it('refetches with a date range when another preset is picked', async () => {
    renderChart();
    await screen.findByRole('img', { name: /Cash flow by/ });

    fireEvent.click(screen.getByRole('button', { expanded: false }));
    fireEvent.click(screen.getByRole('option', { name: 'Last 30 days' }));

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([url]) =>
          /from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}/.test(String(url)),
        ),
      ).toBe(true),
    );
  });
});
