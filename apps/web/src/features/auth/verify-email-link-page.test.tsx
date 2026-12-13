import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tokenStorage } from '@/lib/api';

import { VerifyEmailLinkPage } from './verify-email-link-page';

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

function renderPage(token = 'link-token') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <VerifyEmailLinkPage token={token} />
    </QueryClientProvider>,
  );
}

describe('VerifyEmailLinkPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('exchanges the link token, stores the setup token and continues', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ data: { setupToken: 'setup-link-1', expiresInSeconds: 900 } }),
    );
    renderPage('link-token');

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/set-password'));
    expect(tokenStorage.getSetupToken()).toBe('setup-link-1');

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/auth/verify-email-link');
    expect(JSON.parse(String(init.body))).toEqual({ token: 'link-token' });
  });

  it('shows an error with a way back for an invalid link', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ message: 'invalid verification token' }, 401));
    renderPage('expired');

    expect(await screen.findByText('invalid verification token')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start over' })).toBeInTheDocument();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});
