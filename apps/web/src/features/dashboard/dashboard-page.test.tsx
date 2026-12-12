import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DashboardPage } from './dashboard-page';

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

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <DashboardPage />
    </QueryClientProvider>,
  );
}

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async (url: string) => {
      const target = String(url);
      if (target.includes('/transactions')) {
        return jsonResponse({ data: { items: [], nextCursor: null } });
      }
      if (target.endsWith('/salary-account')) {
        return jsonResponse({ message: 'Salary account not found' }, 404);
      }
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
      if (target.endsWith('/settings')) {
        return jsonResponse({
          data: {
            profile: {
              id: 'u1',
              email: 'sola@example.test',
              phone: null,
              legalName: null,
              kycStatus: 'pending',
            },
            expectedSalaryDay: null,
            notifications: {},
            salaryAccount: null,
          },
        });
      }
      return jsonResponse({ data: [] });
    });
  });

  it('sends signed-out visitors to login', () => {
    renderPage();
    expect(mockRouter.replace).toHaveBeenCalledWith('/login');
  });

  it('renders the dashboard and opens the setup checklist', async () => {
    window.localStorage.setItem(
      'paysplit.tokens',
      JSON.stringify({
        accessToken: 'access-1',
        refreshToken: 'refresh-1',
        tokenType: 'Bearer',
        expiresInSeconds: 900,
      }),
    );
    renderPage();

    expect(await screen.findByRole('heading', { name: /, Sola!/ })).toBeInTheDocument();
    expect((await screen.findAllByText('Complete Onboarding')).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Complete Onboarding/ }));
    expect(
      await screen.findByRole('heading', { name: 'Complete your account setup' }),
    ).toBeInTheDocument();

    const setupStep = screen.getByText('Setup Checklist').closest('li');
    fireEvent.click(within(setupStep as HTMLElement).getByRole('button', { name: 'Start' }));

    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/setup'));
  });

  it('sends Create Wallet to the wallet page', async () => {
    window.localStorage.setItem(
      'paysplit.tokens',
      JSON.stringify({
        accessToken: 'access-1',
        refreshToken: 'refresh-1',
        tokenType: 'Bearer',
        expiresInSeconds: 900,
      }),
    );
    renderPage();

    await screen.findByRole('heading', { name: /, Sola!/ });
    fireEvent.click(screen.getAllByRole('button', { name: 'Create Wallet' })[0]!);

    expect(mockRouter.push).toHaveBeenCalledWith('/wallet');
  });
});
