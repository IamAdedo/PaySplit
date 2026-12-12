import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { TransactionsPage } from './TransactionsPage';

// A stable router object: a fresh one per render can retrigger token effects.
const nav = vi.hoisted(() => ({
  router: { replace: vi.fn(), push: vi.fn() },
  searchParams: new URLSearchParams(),
}));
const fetchMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => nav.router,
  useSearchParams: () => nav.searchParams,
}));

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

const SALARY = {
  id: 't1',
  type: 'salary_received',
  reference: 'SAL-1',
  amountKobo: 50_000_000,
  status: 'success',
  description: 'Salary received',
  destinationName: null,
  createdAt: '2026-01-10T09:00:00.000Z',
};

const WALLET = {
  id: 't2',
  type: 'wallet_allocation',
  reference: 'WAL-1',
  amountKobo: 20_000_000,
  status: 'success',
  description: 'Allocated to Trip Fund',
  destinationName: 'Trip Fund',
  createdAt: '2026-01-09T09:00:00.000Z',
};

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <TransactionsPage />
    </QueryClientProvider>,
  );
}

describe('TransactionsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    nav.searchParams = new URLSearchParams();
    window.localStorage.clear();
    window.scrollTo = vi.fn();
    tokenStorage.set({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      tokenType: 'Bearer',
      expiresInSeconds: 900,
    });
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async (url: string) => {
      const target = String(url);
      if (target.includes('/transactions')) {
        return jsonResponse({ data: { items: [SALARY, WALLET], nextCursor: null } });
      }
      return jsonResponse({ data: [] });
    });
  });

  it('lists the transaction feed', async () => {
    renderPage();

    expect(await screen.findByText('Transaction & Splits History')).toBeInTheDocument();
    expect((await screen.findAllByText('Salary received')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Allocated to Trip Fund').length).toBeGreaterThan(0);
  });

  it('filters to wallet transactions from the ?type= deep link', async () => {
    nav.searchParams = new URLSearchParams('type=wallet');
    renderPage();

    expect(await screen.findAllByText('Allocated to Trip Fund')).not.toHaveLength(0);
    await waitFor(() => expect(screen.queryByText('Salary received')).not.toBeInTheDocument());
  });

  it('puts the selected tab in the URL', async () => {
    renderPage();
    await screen.findAllByText('Salary received');

    await userEvent.click(screen.getByRole('tab', { name: 'Beneficiary' }));

    expect(nav.router.replace).toHaveBeenCalledWith('/transactions?type=beneficiary', {
      scroll: false,
    });
  });

  it('searches the loaded transactions', async () => {
    renderPage();
    await screen.findAllByText('Salary received');

    await userEvent.type(screen.getByRole('searchbox'), 'Trip');

    await waitFor(() => expect(screen.queryByText('Salary received')).not.toBeInTheDocument());
    expect(screen.getAllByText('Allocated to Trip Fund').length).toBeGreaterThan(0);
  });

  it('shows the empty state', async () => {
    fetchMock.mockImplementation(async () =>
      jsonResponse({ data: { items: [], nextCursor: null } }),
    );
    renderPage();

    expect(await screen.findByText('No transactions yet')).toBeInTheDocument();
  });
});
