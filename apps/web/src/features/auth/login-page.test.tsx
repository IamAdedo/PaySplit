import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { LoginPage } from './login-page';

const mockRouter = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const mockParams = vi.hoisted(() => ({ from: null as string | null }));
const fetchMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  useSearchParams: () => ({ get: (key: string) => (key === 'from' ? mockParams.from : null) }),
}));

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

function sessionResponse() {
  return {
    data: {
      user: {
        id: 'u1',
        email: 'sola@example.test',
        firstName: 'Sola',
        lastName: 'Adeyemi',
        phone: null,
        status: 'active',
        kycStatus: 'unverified',
        legalName: null,
      },
      tokens: {
        accessToken: 'access-1',
        refreshToken: 'refresh-1',
        tokenType: 'Bearer',
        expiresInSeconds: 900,
      },
    },
  };
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <LoginPage />
    </QueryClientProvider>,
  );
}

function signIn() {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'sola@example.test' } });
  fireEvent.change(screen.getByLabelText('Password'), {
    target: { value: 'correct-horse-battery' },
  });
  fireEvent.submit(screen.getByRole('button', { name: 'Confirm' }).closest('form')!);
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    mockParams.from = null;
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(jsonResponse(sessionResponse()));
  });

  it('signs in, stores the session and opens the dashboard', async () => {
    renderPage();
    signIn();

    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/dashboard'));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/auth/login');
    expect(JSON.parse(String(init.body))).toEqual({
      email: 'sola@example.test',
      password: 'correct-horse-battery',
      remember: false,
    });
    expect(tokenStorage.get()?.accessToken).toBe('access-1');
  });

  it('returns to a same-app page passed as ?from=', async () => {
    mockParams.from = '/wallet';
    renderPage();
    signIn();
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/wallet'));
  });

  it('never redirects off-site for a crafted ?from=', async () => {
    mockParams.from = '//evil.example';
    renderPage();
    signIn();
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/dashboard'));
  });
});
