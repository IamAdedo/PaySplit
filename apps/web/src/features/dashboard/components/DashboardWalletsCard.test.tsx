import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DashboardWalletsCard } from './DashboardWalletsCard';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

function renderCard(onCreateWallet = vi.fn()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <DashboardWalletsCard accessToken="access-1" onCreateWallet={onCreateWallet} />
    </QueryClientProvider>,
  );
  return onCreateWallet;
}

describe('DashboardWalletsCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('lists the wallets with their balances', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: [
          {
            id: 'w1',
            name: 'Trip Fund',
            category: 'travel',
            targetKobo: 10_000_000,
            description: null,
            balanceKobo: 1_500_000,
            targetProgressBps: 1500,
            createdAt: '2026-11-01T00:00:00.000Z',
          },
        ],
      }),
    );

    renderCard();

    expect(await screen.findByText('Trip Fund')).toBeInTheDocument();
    expect(screen.getByText('₦15,000')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Wallets/ })).toHaveAttribute('href', '/wallet');
  });

  it('shows the empty state and creates a wallet', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: [] }));

    const onCreateWallet = renderCard();

    expect(await screen.findByText('No wallet yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create Wallet' }));
    expect(onCreateWallet).toHaveBeenCalledTimes(1);
  });
});
