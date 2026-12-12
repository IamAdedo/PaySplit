import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { NotificationsMenu } from './NotificationsMenu';

// A stable router object: a fresh one per render can retrigger token effects.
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

const TRANSACTIONS = [
  {
    id: 't1',
    type: 'salary_credit',
    reference: 'ref-1',
    amountKobo: 85_000_000,
    status: 'successful',
    description: 'Salary credit',
    destinationName: null,
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 't2',
    type: 'wallet_allocation',
    reference: 'ref-2',
    amountKobo: 5_000_000,
    status: 'successful',
    description: 'Trip Fund allocation',
    destinationName: 'Trip Fund',
    createdAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
  },
];

function renderMenu() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <NotificationsMenu />
    </QueryClientProvider>,
  );
}

describe('NotificationsMenu', () => {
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
  });

  it('derives the feed from recent transactions and opens one', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { items: TRANSACTIONS, nextCursor: null } }));
    renderMenu();

    await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 2 unread' }));

    expect(await screen.findByText('Salary credit')).toBeInTheDocument();
    await userEvent.click(screen.getByText('Salary credit'));

    expect(mockRouter.push).toHaveBeenCalledWith('/transactions');
  });

  it('marks everything as read locally', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { items: TRANSACTIONS, nextCursor: null } }));
    renderMenu();

    await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 2 unread' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument(),
    );
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).not.toBeInTheDocument();
  });

  it('shows the empty state when there is no activity', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { items: [], nextCursor: null } }));
    renderMenu();

    await userEvent.click(await screen.findByRole('button', { name: 'Notifications' }));

    expect(await screen.findByText("You're all caught up.")).toBeInTheDocument();
  });
});
