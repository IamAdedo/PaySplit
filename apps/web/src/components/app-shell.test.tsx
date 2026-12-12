import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ThemeProvider } from '@/components/theme/theme-context';
import { tokenStorage } from '@/lib/api';

import { AppShell } from './app-shell';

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

function renderShell() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <AppShell active="dashboard">
          <p>Page content</p>
        </AppShell>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe('AppShell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    tokenStorage.set({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      tokenType: 'Bearer',
      expiresInSeconds: 900,
    });
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async (url: string) => {
      const target = String(url);
      if (target.endsWith('/me')) {
        return jsonResponse({
          data: {
            id: 'u1',
            email: 'sola@example.test',
            firstName: 'Sola',
            lastName: 'Adeyemi',
            phone: null,
            status: 'active',
            kycStatus: 'pending',
            legalName: null,
          },
        });
      }
      if (target.includes('/transactions')) {
        return jsonResponse({ data: { items: [], nextCursor: null } });
      }
      return jsonResponse({ data: [] });
    });
  });

  it('renders the reference navigation, user and page content', async () => {
    renderShell();

    expect(screen.getByText('Page content')).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'href',
      '/dashboard',
    );
    expect(within(nav).getByRole('link', { name: 'Transactions' })).toHaveAttribute(
      'href',
      '/transactions',
    );
    expect(within(nav).getByRole('link', { name: 'Destination' })).toHaveAttribute(
      'href',
      '/destinations',
    );
    expect(within(nav).getByRole('link', { name: 'Split Rules' })).toHaveAttribute(
      'href',
      '/split-rules',
    );
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Transactions' })).not.toHaveAttribute(
      'aria-current',
    );

    expect(await screen.findByText('Sola')).toBeInTheDocument();
  });

  it('toggles the theme from the header and persists the choice', async () => {
    renderShell();

    await userEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem('paysplit_theme')).toBe('dark');
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument();
  });
});
