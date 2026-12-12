import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { WalletsTab } from './WalletsTab';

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

const WALLET = {
  id: 'w1',
  name: 'Trip Fund',
  category: 'travel',
  targetKobo: 150_000_000,
  description: null,
  balanceKobo: 45_000_000,
  targetProgressBps: 3000,
  createdAt: '2026-01-02T00:00:00.000Z',
};

function renderTab() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <WalletsTab />
    </QueryClientProvider>,
  );
}

describe('WalletsTab', () => {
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
    fetchMock.mockImplementation(async (url: string) => {
      const target = String(url);
      if (target.includes('/transactions')) {
        return jsonResponse({ data: { items: [], nextCursor: null } });
      }
      if (target.includes('/split-rules')) return jsonResponse({ data: [] });
      if (target.includes('/wallets')) return jsonResponse({ data: [] });
      return jsonResponse({ data: [] });
    });
  });

  it('shows the empty wallet and activity states', async () => {
    renderTab();

    expect(await screen.findByText('No wallets yet')).toBeInTheDocument();
    expect(await screen.findByText('No wallet activity yet')).toBeInTheDocument();
  });

  it('lists wallets and opens the create modal', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      const target = String(url);
      if (target.includes('/transactions')) {
        return jsonResponse({ data: { items: [], nextCursor: null } });
      }
      if (target.includes('/split-rules')) return jsonResponse({ data: [] });
      if (target.includes('/wallets')) return jsonResponse({ data: [WALLET] });
      return jsonResponse({ data: [] });
    });
    renderTab();

    expect(await screen.findByRole('heading', { name: 'Trip Fund' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Create Wallet/ }));
    expect(await screen.findByRole('dialog', { name: 'Create New Wallet' })).toBeInTheDocument();
  });
});
