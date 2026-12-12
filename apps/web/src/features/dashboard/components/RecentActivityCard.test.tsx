import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RecentActivityCard } from './RecentActivityCard';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

const tx = (id: number, type: string, description: string) => ({
  id: `t${id}`,
  type,
  reference: `REF-${id}`,
  amountKobo: id * 100_00,
  status: 'success',
  description,
  destinationName: description,
  createdAt: '2026-12-01T10:00:00.000Z',
});

function renderCard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <RecentActivityCard accessToken="access-1" />
    </QueryClientProvider>,
  );
}

describe('RecentActivityCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: {
          items: [
            tx(1, 'wallet_allocation', 'Trip Fund top-up'),
            tx(2, 'beneficiary_transfer', 'Rent transfer'),
            tx(3, 'wallet_allocation', 'Emergency fund'),
            tx(4, 'salary_received', 'Salary from Acme'),
            tx(5, 'wallet_allocation', 'School fees'),
            tx(6, 'wallet_allocation', 'Hidden sixth row'),
          ],
          nextCursor: null,
        },
      }),
    );
  });

  it('shows the five most recent entries with a link to the ledger', async () => {
    renderCard();

    expect((await screen.findAllByText('Trip Fund top-up')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('School fees').length).toBeGreaterThan(0);
    expect(screen.queryAllByText('Hidden sixth row')).toHaveLength(0);
    expect(screen.getByText(/Showing 5 of 6 activity entries/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /View Full Ledger/ })).toHaveAttribute(
      'href',
      '/transactions',
    );
  });

  it('filters by tab and shows the search empty state', async () => {
    renderCard();
    await screen.findAllByText('Trip Fund top-up');

    fireEvent.click(screen.getByRole('tab', { name: 'Beneficiaries' }));
    // The list keeps the previous page while the filtered feed reloads.
    await waitFor(() => expect(screen.queryAllByText('Trip Fund top-up')).toHaveLength(0));
    expect(screen.getAllByText('Rent transfer').length).toBeGreaterThan(0);

    fireEvent.change(screen.getByPlaceholderText('Search'), {
      target: { value: 'no such thing' },
    });
    // Search is debounced before it reaches the query.
    expect(await screen.findByText('No matching activity')).toBeInTheDocument();
    expect(screen.getByText('Try a different search.')).toBeInTheDocument();
  });
});
