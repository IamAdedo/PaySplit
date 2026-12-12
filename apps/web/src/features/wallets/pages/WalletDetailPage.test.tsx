import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { WalletDetailPage } from './WalletDetailPage';

const mockRouter = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
const mockParams = vi.hoisted(() => ({ id: 'w1' }));
const fetchMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  useParams: () => mockParams,
}));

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

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <WalletDetailPage />
    </QueryClientProvider>,
  );
}

describe('WalletDetailPage', () => {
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
      if (target.includes('/wallets/w1')) return jsonResponse({ data: WALLET });
      if (target.includes('/wallets')) return jsonResponse({ data: [WALLET] });
      return jsonResponse({ data: [] });
    });
  });

  it('renders the wallet stats, linked rule and history', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Trip Fund' })).toBeInTheDocument();
    expect(screen.getByText('Available Balance')).toBeInTheDocument();
    expect(screen.getAllByText('₦450,000').length).toBeGreaterThan(0);
    expect(screen.getByText('No split rule yet')).toBeInTheDocument();
    expect(await screen.findByText('No transactions yet')).toBeInTheDocument();
  });

  it('shows a not-found state for a missing wallet', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      const target = String(url);
      if (target.includes('/transactions')) {
        return jsonResponse({ data: { items: [], nextCursor: null } });
      }
      if (target.includes('/split-rules')) return jsonResponse({ data: [] });
      return jsonResponse({ message: 'wallet not found' }, 404);
    });
    renderPage();

    expect(await screen.findByText('Wallet not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Destinations' })).toHaveAttribute(
      'href',
      '/wallet',
    );
  });
});
