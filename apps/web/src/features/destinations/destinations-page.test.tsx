import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { DestinationsPage } from './destinations-page';

// A stable router object: a fresh one per render can retrigger token effects.
const mockRouter = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
const mockPathname = vi.hoisted(() => ({ current: '/destinations' }));
const fetchMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => mockPathname.current,
}));

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

function renderPage(initialTab?: 'wallets' | 'beneficiaries') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <DestinationsPage initialTab={initialTab} />
    </QueryClientProvider>,
  );
}

describe('DestinationsPage', () => {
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
      return jsonResponse({ data: [] });
    });
  });

  it('renders the wallets tab by default and switches to beneficiaries', async () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Destinations' })).toBeInTheDocument();
    expect(await screen.findByText('No wallets yet')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Wallets' })).toHaveAttribute('aria-selected', 'true');

    await userEvent.click(screen.getByRole('tab', { name: 'Beneficiary' }));

    expect(await screen.findByText('No beneficiaries yet')).toBeInTheDocument();
    expect(mockRouter.replace).toHaveBeenCalledWith('/destinations?tab=beneficiaries');
  });

  it('opens on the beneficiaries tab when the URL says so', async () => {
    renderPage('beneficiaries');
    expect(await screen.findByText('No beneficiaries yet')).toBeInTheDocument();
  });

  it('routes to the beneficiaries page from the wallet page', async () => {
    mockPathname.current = '/wallet';
    renderPage();
    await screen.findByText('No wallets yet');

    await userEvent.click(screen.getByRole('tab', { name: 'Beneficiary' }));

    expect(mockRouter.push).toHaveBeenCalledWith('/beneficiaries');
  });
});
