import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { KycPage } from './kyc-page';

// A stable router object: a fresh one per render would retrigger the page's token effect.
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
      <KycPage />
    </QueryClientProvider>,
  );
}

const SETTINGS = {
  data: {
    profile: {
      id: 'u1',
      email: 'sola@example.test',
      phone: null,
      legalName: null,
      kycStatus: 'unverified',
    },
    expectedSalaryDay: null,
    notifications: {},
    salaryAccount: null,
  },
};

describe('KycPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    window.localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('sends signed-out visitors to login', () => {
    renderPage();
    expect(mockRouter.replace).toHaveBeenCalledWith('/login');
  });

  it('saves the phone number, then moves to identity verification', async () => {
    tokenStorage.set({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      tokenType: 'Bearer',
      expiresInSeconds: 900,
    });
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/settings') && init?.method === 'PATCH') {
        return jsonResponse({
          data: { phone: '+2348031234567', expectedSalaryDay: null, notifications: {} },
        });
      }
      return jsonResponse(SETTINGS);
    });

    renderPage();

    expect(await screen.findByLabelText('Mobile Phone Number')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Mobile Phone Number'), {
      target: { value: '08031234567' },
    });
    fireEvent.submit(screen.getByRole('button', { name: 'Continue' }).closest('form')!);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/settings'),
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ phone: '+2348031234567' }),
        }),
      ),
    );
    expect(await screen.findByRole('button', { name: 'Verify BVN' })).toBeInTheDocument();
  });
});
