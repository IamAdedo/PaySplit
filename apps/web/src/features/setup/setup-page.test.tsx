import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { SetupPage } from './setup-page';

// A stable router object: a fresh one per render can retrigger token effects.
const mockRouter = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
const fetchMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
}));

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
      <SetupPage />
    </QueryClientProvider>,
  );
}

describe('SetupPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(async (url: string) => {
      const target = String(url);
      if (target.endsWith('/settings')) {
        return jsonResponse({
          data: {
            profile: {
              id: 'u1',
              email: 'sola@example.test',
              phone: null,
              legalName: null,
              kycStatus: 'verified',
            },
            expectedSalaryDay: 25,
            notifications: {},
            salaryAccount: null,
          },
        });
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
            kycStatus: 'verified',
            legalName: null,
          },
        });
      }
      if (target.endsWith('/salary-account')) {
        return jsonResponse(
          {
            data: {
              id: 'sa1',
              accountName: 'SOLA ADEYEMI',
              accountNumber: '0123456789',
              bankName: 'Wema Bank',
              status: 'active',
            },
          },
          200,
        );
      }
      return jsonResponse({ data: [] });
    });
  });

  it('sends signed-out visitors to login', () => {
    renderPage();
    expect(mockRouter.replace).toHaveBeenCalledWith('/login');
  });

  it('renders the wizard and the salary account section for a signed-in user', async () => {
    tokenStorage.set({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      tokenType: 'Bearer',
      expiresInSeconds: 900,
    });
    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Configure your Salary Partitions' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Salary account' })).toBeInTheDocument();
    expect(await screen.findByText(/SOLA ADEYEMI/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View details' })).toBeInTheDocument();
  });
});
